import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import Fastify from 'fastify';
process.env.DATABASE_URL||='postgresql://fake:fake@localhost:5432/fake';
process.env.JWT_SECRET||='vector-test-only-jwt-1234567890';
const {fingerprint,vectorLiteral,indexedSemanticAnswer,clearVectorCache}=await import('../src/module/tenant/ai/vector-cache.js');
const V=(i=0)=>Array.from({length:1536},(_,j)=>i===j?1:0);
test('persistent vectors require valid fixed dimension and content fingerprint',()=>{
 const s={type:'task',recordId:'id',chunk:1,title:'Title',text:'text'};
 assert.equal(fingerprint(s),fingerprint({...s}));
 assert.notEqual(fingerprint(s),fingerprint({...s,text:'new'}));
 assert.notEqual(fingerprint(s),fingerprint({...s,recordId:'other'}));
 assert.throws(()=>vectorLiteral([1,0]));
 assert.throws(()=>vectorLiteral(Array(1536).fill(0)));
 assert.throws(()=>vectorLiteral([Infinity,...V().slice(1)]));
 assert.equal(JSON.parse(vectorLiteral(V())).length,1536);
});
test('persistent retrieval denies missing consent, flag or role before quota/provider',async()=>{
 const {createRagRoutes}=await import('../src/module/tenant/ai/rag.routes.js');
 const flags=['PROJECTHUB_AI_EXTERNAL','PROJECTHUB_RAG_EXTERNAL','PROJECTHUB_RAG_EMBEDDINGS','PROJECTHUB_RAG_VECTOR_CACHE','OPENAI_API_KEY','PROJECTHUB_RAG_EMBEDDING_MODEL'];
 const before=Object.fromEntries(flags.map(k=>[k,process.env[k]]));
 const app=Fastify();const projectId=randomUUID(),companyId=randomUUID(),actorId=randomUUID();let allowed=true,quota=0,indexed=0;
 app.decorate('authenticate',async req=>{req.user={companyId,id:actorId}});
 app.register(createRagRoutes({db:{},access:async()=>({canUseExternal:allowed,project:{id:projectId,companyId},scope:'project'}),quota:async()=>{quota++},indexed:async()=>{indexed++}}));
 try{
  Object.assign(process.env,{PROJECTHUB_AI_EXTERNAL:'true',PROJECTHUB_RAG_EXTERNAL:'true',PROJECTHUB_RAG_EMBEDDINGS:'true',PROJECTHUB_RAG_VECTOR_CACHE:'false',OPENAI_API_KEY:'not-real',PROJECTHUB_RAG_EMBEDDING_MODEL:'text-embedding-3-small'});
  const url='/'+projectId+'/assistant',payload={question:'Sprint status',useExternal:true,useSemantic:true,usePersistent:true};
  assert.equal((await app.inject({method:'POST',url,payload})).statusCode,403);
  process.env.PROJECTHUB_RAG_VECTOR_CACHE='true';
  assert.equal((await app.inject({method:'POST',url,payload:{...payload,useSemantic:false}})).statusCode,403);
  allowed=false;assert.equal((await app.inject({method:'POST',url,payload})).statusCode,403);assert.equal(quota,0);assert.equal(indexed,0);
 }finally{await app.close();for(const k of flags)if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k]}
});
const enabled=process.env.PROJECTHUB_VECTOR_DB_TEST==='true';
test('real pgvector cache: actor/project isolation, fresh-source/citation intersection, expiry and clear', {skip:!enabled},async()=>{
 const url=new URL(process.env.DATABASE_URL);
 assert.equal(process.env.NODE_ENV,'test');assert.equal(url.pathname,'/projecthub_vector_ci');assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
 const {prisma:db}=await import('../src/config/prisma.js');
 const tenants=[],users=[],projects=[];
 async function fixture(k){
  const suffix=randomUUID();
  const c=await db.company.create({data:{name:'Vector '+k,slug:'vector-'+suffix,email:suffix+'@example.invalid',phone:'0000000000',status:'ACTIVE'}});tenants.push(c.id);
  const user=await db.user.create({data:{companyId:c.id,name:k,email:'u-'+suffix+'@example.invalid',status:'ACTIVE'}});users.push(user.id);
  const p=await db.project.create({data:{companyId:c.id,ownerId:user.id,createdById:user.id,code:'V-'+suffix,name:k,priority:1,stage:'EXECUTION'}});projects.push(p.id);
  return {companyId:c.id,projectId:p.id,actorId:user.id};
 }
 try{
  const a=await fixture('A'),b=await fixture('B'),second=await db.user.create({data:{companyId:a.companyId,name:'Second',email:randomUUID()+'@example.invalid',status:'ACTIVE'}});users.push(second.id);
  const c={...a,actorId:second.id},records=[{type:'task',id:randomUUID(),title:'sprint proof',text:'Engineering delivery proof'}],calls=[];
  const embed=async input=>{calls.push(input.length);return input.map(()=>V())};
  const opts={db,scope:a,apiKey:'test',embed};
  const one=await indexedSemanticAnswer('sprint proof',records,opts);
  assert.equal(one.persistentVector,true);assert.equal(one.citations[0].recordId,records[0].id);assert.deepEqual(calls,[2]);
  const two=await indexedSemanticAnswer('sprint proof',records,opts);assert.equal(two.grounded,true);assert.deepEqual(calls,[2,1]);
  const replaced=records.map(r=>({...r,text:'Updated delivery evidence'}));
  const three=await indexedSemanticAnswer('sprint proof',replaced,opts);assert.equal(three.citations[0].excerpt,'Updated delivery evidence');assert.deepEqual(calls,[2,1,2]);
  const denied=await indexedSemanticAnswer('sprint proof',[],opts);assert.equal(denied.grounded,false);assert.deepEqual(calls,[2,1,2]);
  await indexedSemanticAnswer('sprint proof',records,{...opts,scope:b});await indexedSemanticAnswer('sprint proof',records,{...opts,scope:c});assert.deepEqual(calls,[2,1,2,2,2]);
  await db.$executeRaw`UPDATE projecthub_vector.evidence_embeddings SET expires_at=now()-interval '1 second' WHERE company_id=${a.companyId}::uuid AND actor_id=${a.actorId}::uuid`;
  await indexedSemanticAnswer('sprint proof',records,opts);assert.equal(calls.at(-1),2);
  await clearVectorCache(db,a);await indexedSemanticAnswer('sprint proof',records,opts);assert.equal(calls.at(-1),2);
  await indexedSemanticAnswer('sprint proof',records,{...opts,scope:c});assert.equal(calls.at(-1),1);
  await assert.rejects(()=>indexedSemanticAnswer('sprint proof',records,{...opts,scope:{...a,actorId:b.actorId}}));
 }finally{
  await db.project.deleteMany({where:{id:{in:projects}}});await db.user.deleteMany({where:{id:{in:users}}});await db.company.deleteMany({where:{id:{in:tenants}}});await db.$disconnect()
 }
});
