import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Prisma} from '@prisma/client';
process.env.DATABASE_URL||='postgresql://fake:fake@localhost:5432/fake';
process.env.JWT_SECRET||='paged-corpus-test-only-secret';
const {collectCorpusPages,pageSources,PAGE_RECORDS,MAX_RECORD_CHARS}=await import('../src/module/tenant/ai/corpus-pages.js');
const {pagedCorpusStatus,indexPagedCorpusBatch,searchPagedCorpus,validatePagedCitations}=await import('../src/module/tenant/ai/paged-corpus.engine.js');
const {corpusBudget}=await import('../src/module/tenant/ai/copilot.routes.js');
const {vectorLiteral}=await import('../src/module/tenant/ai/vector-cache.js');
const V=(n=0)=>Array.from({length:1536},(_,i)=>i===n?1:0);
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const task=i=>({id:id(i),title:'Synthetic '+i,description:'Project evidence '+i,status:'TODO',priority:'MEDIUM',storyPoints:1});
const access=(scope)=>({project:{id:scope.projectId,companyId:scope.companyId,name:'Test',code:'T',stage:'EXECUTION',status:'ACTIVE'},scope:'project',canReadTasks:true,taskWhere:{companyId:scope.companyId,projectId:scope.projectId,deletedAt:null}});
const scope={companyId:id(90001),projectId:id(90002),actorId:id(90003)};
async function flatten(iterator){const out=[];for await(const page of iterator)out.push(...page);return out}
test('complete keyset traversal exceeds old limit without dropping records; metrics aggregate every page',async()=>{
 const all=Array.from({length:1100},(_,i)=>task(i+1));let reads=0;
 const a=access(scope);
 const db={projectLearningResource:{findMany:async()=>[]},task:{findMany:async({where,take,orderBy})=>{reads++;assert.deepEqual(where.AND[0],a.taskWhere);assert.equal(take,PAGE_RECORDS);assert.deepEqual(orderBy,{id:'asc'});return all.filter(x=>!where.AND[1]||x.id>where.AND[1].id.gt).slice(0,take)}}};
 const sources=await flatten(collectCorpusPages(db,a));
 assert.equal(sources.length,1102);assert.equal(new Set(sources.map(s=>s.digest)).size,1102);assert.ok(reads>30);
 assert.match(sources.find(s=>s.type==='metrics').text,/0 of 1100/);assert.equal(sources.filter(s=>s.type==='task').at(-1).recordId,id(1100));
 const long=pageSources([{type:'task',id:id(1),title:'Long',text:'x'.repeat(20000)}]);assert.ok(long.length>32);
 assert.throws(()=>pageSources([{type:'task',id:id(1),title:'Too long',text:'x'.repeat(MAX_RECORD_CHARS+1)}]),e=>e.statusCode===413);
});
test('published pointer mismatch fails closed; forbidden modules never queried',async()=>{
 const a={...access(scope),canReadTasks:false,canReadDocs:true};
 const db={projectDocument:{findMany:async()=>[{id:id(1),title:'Published',publishedVersionId:id(3)}]},documentVersion:{findMany:async({where})=>{assert.equal(where.companyId,scope.companyId);assert.equal(where.document.projectId,scope.projectId);return [{id:id(3),documentId:id(2),versionNumber:1,compiledContent:'Wrong document'}]}}};
 await assert.rejects(()=>flatten(collectCorpusPages(db,a)),e=>e.statusCode===409);
});
test('separate reviewed budget never silently permits unlimited provider calls',()=>{
 assert.deepEqual(corpusBudget({}),{metricPrefix:'rag-corpus',userLimit:25,tenantLimit:100});
 assert.equal(corpusBudget({PROJECTHUB_RAG_CORPUS_USER_DAILY_BATCHES:'1000',PROJECTHUB_RAG_CORPUS_TENANT_DAILY_BATCHES:'2000'}).userLimit,1000);
 for(const v of ['0','Infinity','-1','2049','1.5'])assert.throws(()=>corpusBudget({PROJECTHUB_RAG_CORPUS_USER_DAILY_BATCHES:v}));
 assert.throws(()=>corpusBudget({PROJECTHUB_RAG_CORPUS_USER_DAILY_BATCHES:'200'}));
});
test('actual PostgreSQL: >1024 paged authorized corpus, global search, stale citation and cross-actor isolation',{skip:process.env.PROJECTHUB_VECTOR_DB_TEST!=='true',timeout:180000},async()=>{
 const url=new URL(process.env.DATABASE_URL);assert.equal(process.env.NODE_ENV,'test');assert.equal(url.pathname,'/projecthub_vector_ci');assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
 const {prisma:db}=await import('../src/config/prisma.js');
 const companies=[],users=[],projects=[];
 async function fixture(){
  const suffix=randomUUID(),c=await db.company.create({data:{name:'Paged corpus',slug:'page-'+suffix,email:suffix+'@example.invalid',phone:'0000000000',status:'ACTIVE'}});companies.push(c.id);
  const u=await db.user.create({data:{companyId:c.id,name:'Synthetic',email:'u-'+suffix+'@example.invalid',status:'ACTIVE'}});users.push(u.id);
  const p=await db.project.create({data:{companyId:c.id,ownerId:u.id,createdById:u.id,code:'P-'+suffix,name:'Synthetic',priority:1,stage:'EXECUTION'}});projects.push(p.id);
  return {companyId:c.id,projectId:p.id,actorId:u.id};
 }
 try{
  const a=await fixture(),b=await fixture(),rows=Array.from({length:1050},(_,i)=>({...task(i+1),id:randomUUID(),companyId:a.companyId,projectId:a.projectId,createdById:a.actorId}));
  await db.task.createMany({data:rows});
  let allowed=true;const p=access(a),context={scope:a,pages:async function*(client){if(!allowed)throw Object.assign(Error('revoked'),{statusCode:404});yield* collectCorpusPages(client,p)}};
  const target=rows.slice().sort((x,y)=>x.id.localeCompare(y.id)).at(-1);
  const outsider={scope:b,pages:client=>collectCorpusPages(client,access(b))};
  // Seed all but the final 64 authorized passages to exercise a large existing corpus without a provider.
  const sources=await flatten(context.pages(db));
  assert.equal(sources.length,1052);assert.equal(sources.filter(s=>s.type==='task').at(-1).recordId,target.id);
  const remaining=new Set(sources.slice(-64).map(s=>s.digest));
  const seed=sources.filter(s=>!remaining.has(s.digest));
  for(let i=0;i<seed.length;i+=64){
   const rows=seed.slice(i,i+64).map(s=>Prisma.sql`(${a.companyId}::uuid,${a.projectId}::uuid,${a.actorId}::uuid,'text-embedding-3-small',${s.digest},${vectorLiteral(V(1))}::public.vector,now()+interval '24 hours')`);
   await db.$executeRaw(Prisma.sql`INSERT INTO projecthub_vector.evidence_embeddings(company_id,project_id,actor_id,model,digest,embedding,expires_at) VALUES ${Prisma.join(rows)}`);
  }
  const refresh=async()=>context,inputs=[];
  const embed=async texts=>{inputs.push(texts.length);return texts.map(t=>t==='Unrelated query' || t.startsWith(target.title+'\n')?V():V(1))};
  assert.equal((await pagedCorpusStatus(db,context)).indexed,988);
  await assert.rejects(()=>searchPagedCorpus(db,context,'Unrelated query',{embed,refresh}),e=>e.statusCode===409);
  const complete=await indexPagedCorpusBatch(db,context,{embed,refresh});assert.equal(complete.total,1052);assert.equal(complete.complete,true);assert.deepEqual(inputs,[64]);
  assert.equal((await pagedCorpusStatus(db,outsider)).indexed,0);
  const result=await searchPagedCorpus(db,context,'Unrelated query',{embed,refresh});
  assert.equal(result.corpusVector,true);assert.equal(result.indexedPassages,1052);assert.ok(result.citations.some(c=>c.recordId===target.id));
  await validatePagedCitations(db,context,result);
  await db.task.update({where:{id:target.id},data:{description:'Updated evidence'}});
  await assert.rejects(()=>validatePagedCitations(db,context,result),e=>e.statusCode===409);
  await assert.rejects(()=>searchPagedCorpus(db,context,'Unrelated query',{embed,refresh}),e=>e.statusCode===409);
  allowed=false;await assert.rejects(()=>pagedCorpusStatus(db,context),e=>e.statusCode===404);
 }finally{await db.project.deleteMany({where:{id:{in:projects}}});await db.user.deleteMany({where:{id:{in:users}}});await db.company.deleteMany({where:{id:{in:companies}}});await db.$disconnect()}
});
