import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Prisma} from '@prisma/client';
import Fastify from 'fastify';
process.env.DATABASE_URL||='postgresql://fake:fake@localhost:5432/fake';
process.env.JWT_SECRET||='corpus-test-only-jwt-1234567890';
const {makeCorpus,corpusStatus,indexCorpusBatch,searchCorpus,validateCurrentCitations}=await import('../src/module/tenant/ai/corpus.engine.js');
const {vectorLiteral}=await import('../src/module/tenant/ai/vector-cache.js');
const {purgeExpired}=await import('../scripts/vector-retention.mjs');
const V=(n=0)=>Array.from({length:1536},(_,i)=>i===n?1:0);
const record=(i)=>({type:'task',id:randomUUID(),title:'Synthetic task '+i,text:'Synthetic project record '+i});
test('corpus limits fail closed, and stale citations are rejected',()=>{
 const a=record(1);
 for(const payload of [{records:[a],sampled:true},{records:[{...a,text:'x'.repeat(16001)}],sampled:false},{records:Array.from({length:1001},(_,i)=>record(i)),sampled:false}])assert.throws(()=>makeCorpus(payload),e=>e.statusCode===413);
 const sources=makeCorpus({records:[a],sampled:false}),s=sources[0];
 const cited={citations:[{ref:'S1',type:s.type,recordId:s.recordId,chunk:s.chunk,title:s.title,excerpt:s.text}]};
 assert.doesNotThrow(()=>validateCurrentCitations(cited,sources,sources));
 assert.throws(()=>validateCurrentCitations(cited,sources,[]),e=>e.statusCode===409);
 assert.throws(()=>validateCurrentCitations({...cited,citations:[{...cited.citations[0],excerpt:'forged'}]},sources,sources),e=>e.statusCode===409);
});
test('retention is bounded and exposes budget exhaustion',async()=>{
 let n=0;const db={$queryRaw:async()=>[{removed:++n===1?10:3}]};
 assert.deepEqual(await purgeExpired(db,{batchSize:10,maxBatches:2}),{deleted:13,budgetExhausted:false});
 assert.deepEqual(await purgeExpired({$queryRaw:async()=>[{removed:10}]},{batchSize:10,maxBatches:1}),{deleted:10,budgetExhausted:true});
 await assert.rejects(()=>purgeExpired(db,{batchSize:1001}));
});
test('corpus flag, consent, project permission checked before provider and quota',async()=>{
 const {createRagRoutes}=await import('../src/module/tenant/ai/rag.routes.js');
 const names=['PROJECTHUB_AI_EXTERNAL','PROJECTHUB_RAG_EXTERNAL','PROJECTHUB_RAG_EMBEDDINGS','PROJECTHUB_RAG_VECTOR_CACHE','PROJECTHUB_RAG_CORPUS','OPENAI_API_KEY'];
 const saved=Object.fromEntries(names.map(k=>[k,process.env[k]]));
 const app=Fastify();let allowed=false,quota=0,index=0;
 const companyId=randomUUID(),actorId=randomUUID(),projectId=randomUUID();
 app.decorate('authenticate',async req=>{req.user={companyId,id:actorId}});
 app.register(createRagRoutes({db:{},access:async()=>({project:{id:projectId,companyId},canUseExternal:allowed,scope:'project'}),quota:async()=>{quota++},corpus:{index:async()=>{index++}}}));
 try{
  for(const key of names)process.env[key]=key==='OPENAI_API_KEY'?'synthetic-not-used':'true';
  const path='/'+projectId+'/assistant';
  assert.equal((await app.inject({method:'POST',url:path+'/corpus/index',payload:{consent:false}})).statusCode,400);
  assert.equal((await app.inject({method:'POST',url:path+'/corpus/index',payload:{consent:true}})).statusCode,404);
  allowed=true;process.env.PROJECTHUB_RAG_CORPUS='false';
  assert.equal((await app.inject({method:'POST',url:path+'/corpus/index',payload:{consent:true}})).statusCode,404);
  assert.equal((await app.inject({method:'POST',url:path,payload:{question:'Synthetic query',useExternal:true,useSemantic:true,usePersistent:true,useCorpus:true}})).statusCode,403);
  assert.equal(quota,0);assert.equal(index,0);
 }finally{await app.close();for(const k of names)if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k]}
});
test('actual pgvector HNSW, complete corpus beyond 64, race checks and physical retention', {skip:process.env.PROJECTHUB_VECTOR_DB_TEST!=='true'},async()=>{
 const url=new URL(process.env.DATABASE_URL);
 assert.equal(process.env.NODE_ENV,'test');assert.equal(url.pathname,'/projecthub_vector_ci');assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
 const {prisma:db}=await import('../src/config/prisma.js');
 const companies=[],users=[],projects=[];
 async function fixture(){
  const suffix=randomUUID(),c=await db.company.create({data:{name:'Corpus fixture',slug:'corpus-'+suffix,email:suffix+'@example.invalid',phone:'0000000000',status:'ACTIVE'}});companies.push(c.id);
  const u=await db.user.create({data:{companyId:c.id,name:'Synthetic',email:'u-'+suffix+'@example.invalid',status:'ACTIVE'}});users.push(u.id);
  const p=await db.project.create({data:{companyId:c.id,ownerId:u.id,createdById:u.id,code:'C-'+suffix,name:'Synthetic',priority:1,stage:'EXECUTION'}});projects.push(p.id);
  return {companyId:c.id,projectId:p.id,actorId:u.id};
 }
 try{
  const a=await fixture(),b=await fixture();
  const records=Array.from({length:96},(_,i)=>record(i)),sources=makeCorpus({records,sampled:false});
  const target=sources[95],calls=[];let current=sources;
  const refresh=async()=>({scope:a,sources:current});
  const embed=async inputs=>{calls.push(inputs.length);return inputs.map(x=>x==='No lexical match' || x===target.title+'\n'+target.text?V():V(1))};
  assert.equal((await indexCorpusBatch(db,a,sources,{embed,refresh})).indexed,64);
  await assert.rejects(()=>searchCorpus(db,a,'No lexical match',sources,{embed,refresh}),e=>e.statusCode===409);
  assert.equal((await indexCorpusBatch(db,a,sources,{embed,refresh})).complete,true);
  assert.deepEqual(calls,[64,32]);assert.equal((await corpusStatus(db,b,sources)).indexed,0);
  // Confirm the real HNSW index can execute an ordered, scoped query in the disposable database.
  const q=vectorLiteral(V());
  const plan=await db.$transaction(async tx=>{
   await tx.$executeRaw`SET LOCAL enable_seqscan = off`;await tx.$executeRaw`SET LOCAL enable_bitmapscan = off`;await tx.$executeRaw`SET LOCAL enable_sort = off`;
   return tx.$queryRaw(Prisma.sql`EXPLAIN (ANALYZE,FORMAT JSON) SELECT digest FROM projecthub_vector.evidence_embeddings WHERE company_id=${a.companyId}::uuid AND project_id=${a.projectId}::uuid AND actor_id=${a.actorId}::uuid ORDER BY embedding <=> ${q}::public.vector LIMIT 8`);
  });
  assert.match(JSON.stringify(plan),/evidence_embeddings_hnsw_idx/);
  const result=await searchCorpus(db,a,'No lexical match',sources,{embed,refresh});
  assert.equal(result.corpusVector,true);assert.equal(result.indexedPassages,96);assert.ok(result.citations.some(c=>c.recordId===target.recordId));
  current=sources.filter(s=>s.digest!==target.digest);
  assert.throws(()=>validateCurrentCitations(result,sources,current),e=>e.statusCode===409);
  const removed=await searchCorpus(db,a,'No lexical match',sources,{embed,refresh});assert.ok(!removed.citations.some(c=>c.recordId===target.recordId));
  await db.$executeRaw`UPDATE projecthub_vector.evidence_embeddings SET expires_at=now()-interval '1 second' WHERE company_id=${a.companyId}::uuid`;
  assert.equal((await corpusStatus(db,a,sources)).indexed,0);
  const purged=await purgeExpired(db,{batchSize:100,maxBatches:3});assert.ok(purged.deleted>=96);
  assert.equal(Number((await db.$queryRaw`SELECT count(*) AS count FROM projecthub_vector.evidence_embeddings WHERE company_id=${a.companyId}::uuid`)[0].count),0);
 }finally{await db.project.deleteMany({where:{id:{in:projects}}});await db.user.deleteMany({where:{id:{in:users}}});await db.company.deleteMany({where:{id:{in:companies}}});await db.$disconnect()}
});
