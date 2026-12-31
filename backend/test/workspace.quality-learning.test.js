import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {randomUUID} from 'node:crypto';
process.env.DATABASE_URL||='postgresql://fake:fake@localhost:5432/fake';
process.env.JWT_SECRET||='test-only-key-1234567890';
const {createQualityLearningRoutes,automationInput,normalizeAutomation}=await import('../src/module/tenant/workspace/quality-learning.routes.js');
const {redis}=await import('../src/config/redis.js');redis.disconnect();
const companyId=randomUUID(),projectId=randomUUID(),environmentId=randomUUID(),userId=randomUUID(),foreign=randomUUID(),now=new Date('2026-12-31T10:00:00Z');
const payload={requestId:randomUUID(),environmentId,suite:'Regression',commitSha:'a'.repeat(40),startedAt:'2026-12-31T09:55:00Z',finishedAt:now.toISOString(),passed:10,failed:2,skipped:1,coveredLines:80,totalLines:100};
test('automation summary derives result, normalizes optional coverage, validates counts and timestamps',()=>{
 const p=normalizeAutomation(automationInput.parse(payload),now);
 assert.equal(p.result,'FAILED');assert.equal(p.payloadDigest.length,64);
 assert.equal(normalizeAutomation(automationInput.parse({...payload,failed:0}),now).result,'PASSED');
 assert.equal(normalizeAutomation(automationInput.parse({...payload,failed:0,passed:0}),now).result,'SKIPPED');
 const noCoverage={...payload,coveredLines:undefined,totalLines:undefined};
 assert.equal(normalizeAutomation(automationInput.parse(noCoverage),now).payloadDigest,normalizeAutomation(automationInput.parse({...noCoverage,coveredLines:null,totalLines:null}),now).payloadDigest);
 for(const p of [{coveredLines:101},{coveredLines:undefined},{totalLines:0},{passed:-1},{passed:1.2},{failed:0,passed:0,skipped:0},{commitSha:'abc'},{result:'PASSED'},{startedAt:'2026-12-31T10:01:00Z'}])assert.equal(automationInput.safeParse({...payload,...p}).success,false,JSON.stringify(p));
 assert.throws(()=>normalizeAutomation(automationInput.parse({...payload,startedAt:'2026-01-01T10:00:00Z',finishedAt:'2026-01-01T10:00:00Z'}),now),e=>e.statusCode===400);
});
test('report import is scoped, permission checked in transaction, idempotent and audit atomic',async()=>{
 const app=Fastify();let saved=null,created=0,audited=0,retired=false;
 const a={project:{id:projectId,companyId},scope:'FULL',canReadQa:true,canManageQa:true,canReadTasks:true,canManageTasks:true,can:()=>true};
 app.decorate('authenticate',async(req,reply)=>{if(!req.headers.authorization)return reply.code(401).send({});req.user={id:userId,companyId}});
 const scoped=where=>{assert.equal(where.companyId,companyId);assert.equal(where.projectId,projectId)};
 const db={projectAutomationReport:{
  findUnique:async({where})=>{scoped(where.companyId_projectId_requestId);return saved},
  create:async({data})=>{scoped(data);created++;saved={...data,id:randomUUID(),environment:{name:'QA'}};return Object.fromEntries(Object.entries(saved).filter(([key])=>!['payloadDigest','createdById'].includes(key)))}
 },projectQaEnvironment:{findFirst:async({where})=>{scoped(where);return !retired&&where.id===environmentId?{id:environmentId}:null}},
 auditLog:{create:async()=>{audited++;return{}}}};
 db.$transaction=async fn=>fn(db);
 let canManage=true;
 app.register(createQualityLearningRoutes({db,access:async(_db,_u,id)=>id===projectId?{...a,canManageQa:canManage}:null,now:()=>now}));
 const send=(p=payload,id=projectId,authorization='Bearer test')=>app.inject({method:'POST',url:'/'+id+'/qa-automation',headers:{authorization},payload:p});
 try{
  assert.equal((await send(payload,foreign)).statusCode,404);
  canManage=false;assert.equal((await send()).statusCode,403);canManage=true;
  assert.equal((await send({...payload,environmentId:foreign})).statusCode,404);
  const first=await send();assert.equal(first.statusCode,201,first.body);assert.equal(first.json().data.report.result,'FAILED');
  retired=true;const replay=await send();assert.equal(replay.statusCode,200);assert.equal(replay.json().data.replayed,true);
  assert.equal((await send({...payload,passed:11})).statusCode,409);
  assert.equal(created,1);assert.equal(audited,1);
 }finally{await app.close()}
});
test('learning library scopes published content and denies non-mentor writes',async()=>{
 const app=Fastify();let reads=0;
 app.decorate('authenticate',async(req)=>{req.user={id:userId,companyId}});
 const a={project:{id:projectId,companyId},scope:'FULL',canReadTasks:true,canManageTasks:false,canUpdateOwnTasks:true,can:()=>false};
 const db={projectLearningResource:{
  findMany:async({where,select})=>{assert.deepEqual(where,{companyId,projectId,archived:false});assert.equal(select.content,false);reads++;return[]},
  findFirst:async({where})=>{assert.equal(where.companyId,companyId);assert.equal(where.projectId,projectId);assert.deepEqual(where.OR,[{archived:false},{goals:{some:{learnerId:userId}}}]);return null}
 }};
 db.$transaction=async fn=>fn(db);
 app.register(createQualityLearningRoutes({db,access:async(_db,_u,id)=>id===projectId?a:null}));
 try{
  assert.equal((await app.inject({url:'/'+foreign+'/learning-resources'})).statusCode,404);
  assert.equal((await app.inject({url:'/'+projectId+'/learning-resources'})).statusCode,200);assert.equal(reads,1);
  assert.equal((await app.inject({method:'POST',url:'/'+projectId+'/learning-resources',payload:{title:'Course',kind:'GUIDE',content:'A guide'}})).statusCode,403);
  assert.equal((await app.inject({url:'/'+projectId+'/learning-resources/'+randomUUID()})).statusCode,404);
 }finally{await app.close()}
});
test('bounded and paged RAG use identical authorized project sources and exclude archived resources',async()=>{
 const {collectEvidence}=await import('../src/module/tenant/ai/rag.routes.js');
 const {collectCorpusPages}=await import('../src/module/tenant/ai/corpus-pages.js');
 const a={project:{id:projectId,companyId,name:'Test project',code:'P1',stage:'EXECUTION',status:'ACTIVE'},scope:'project',canReadTasks:true,taskWhere:{companyId,projectId,assignedToId:userId},canReadQa:true};
 const r={id:randomUUID(),...payload,result:'FAILED',environment:{name:'Staging',kind:'STAGING'}};
 const l={id:randomUUID(),title:'Guide',kind:'GUIDE',content:'Study authorized project practices'};
 let reportQueries=0,learningQueries=0;
 const db={task:{findMany:async()=>[]},defect:{findMany:async()=>[]},
  projectAutomationReport:{findMany:async({where})=>{assert.deepEqual(where.AND?.[0]||where,{companyId,projectId});reportQueries++;return[r]}},
  projectLearningResource:{findMany:async({where})=>{assert.deepEqual(where.AND?.[0]||where,{companyId,projectId,archived:false});learningQueries++;return[l]}}
 };
 const {records}=await collectEvidence(db,a);assert.match(records.find(r=>r.type==='automation-report').text,/not independently verified/);assert.ok(records.some(r=>r.type==='learning-resource'));
 const sources=[];for await(const page of collectCorpusPages(db,a))sources.push(...page);
 assert.ok(sources.some(r=>r.type==='automation-report'));assert.ok(sources.some(r=>r.type==='learning-resource'));
 assert.equal(reportQueries,2);assert.equal(learningQueries,2);
 const limited={...a,canReadTasks:false,canReadQa:false,scope:'overview'};
 assert.equal((await collectEvidence(db,limited)).records.length,1);
 for await(const p of collectCorpusPages(db,limited))assert.ok(p.every(x=>x.type==='project'));
 assert.equal(reportQueries,2);assert.equal(learningQueries,2);
});
