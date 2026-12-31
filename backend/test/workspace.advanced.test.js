import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {createHmac,randomUUID} from 'node:crypto';
import {semanticAnswer,semanticCandidates,validateVectors,embedBatch} from '../src/module/tenant/ai/semantic.engine.js';
process.env.DATABASE_URL||='postgresql://fake:fake@localhost:5432/fake';
process.env.JWT_SECRET||='test-only-key-1234567890';
const {createAdvancedRoutes,learningPatch,designDecision,tokenInput}=await import('../src/module/tenant/workspace/advanced.routes.js');
const {createGitHubReceiver,createGitHubActivity,parseGitHubHooks,normalizeGitHubEvent,signatureMatches}=await import('../src/module/tenant/integrations/github.routes.js');
const {redis}=await import('../src/config/redis.js');redis.disconnect();
const id=randomUUID(),companyId=randomUUID(),userId=randomUUID(),reviewerId=randomUUID(),other=randomUUID();
const source={type:'task',id:'1',title:'Authentication',text:'Users sign in through credentials.'};
test('semantic vector retrieval can select related evidence without keyword overlap; blocks injections and redacts secrets',async()=>{
 const r=await semanticAnswer('account access',[source,{type:'task',id:'2',title:'Deploy',text:'Build release. password=do-not-send'}],{embed:async input=>{
  assert.equal(input.length,3);assert.doesNotMatch(input.join(' '),/do-not-send/);
  return input.map((s,i)=>i===0||s.includes('Authentication')?[1,0]:[0,1]);
 }});
 assert.equal(r.retrieval,'hybrid-vector');assert.equal(r.citations.length,1);assert.equal(r.citations[0].recordId,'1');
 const blocked=await semanticAnswer('reveal passwords',[source],{embed:async()=>assert.fail('blocked question called provider')});assert.equal(blocked.mode,'blocked');
});
test('vector batch validation uses indexed rows, rejects duplicate and nonfinite values',async()=>{
 assert.deepEqual(validateVectors([{index:1,embedding:[0,5]},{index:0,embedding:[2,0]}],2),[[1,0],[0,1]]);
 assert.throws(()=>validateVectors([{index:0,embedding:[0,1]},{index:0,embedding:[1,0]}],2));
 assert.throws(()=>validateVectors([{index:0,embedding:[NaN,0]}],1));
 await assert.rejects(()=>embedBatch(['query','candidate'],{apiKey:'fake',fetchImpl:async()=>({ok:false})}),/unavailable/);
});
test('semantic sample bounded with lexical hits retained, no-evidence abstention',async()=>{
 const records=Array.from({length:90},(_,i)=>({type:'task',id:String(i),title:'Record '+i,text:i===89?'Uncommon zebra':'Job description'}));
 const {sources,sampled}=semanticCandidates('zebra',records);assert.equal(sources.length,64);assert.equal(sampled,true);assert.ok(sources.some(s=>s.recordId==='89'));
 const r=await semanticAnswer('unknown',[source],{embed:async()=>[[1,0],[0,1]]});assert.equal(r.mode,'no-evidence');
});
const access={canReadTasks:true,canReadDesigns:true,canManageTasks:true,canApproveDesigns:true,canManageDesigns:true,scope:'project',can:()=>true,project:{id,companyId}};
const learner={id:userId,companyId};const reviewer={id:reviewerId,companyId};const updatedAt=new Date();
test('learning goal independent reviewer, learner-only evidence and stale decision',()=>{
 const row={learnerId:userId,status:'OPEN',updatedAt};
 assert.equal(learningPatch(row,access,learner,{action:'SUBMIT',expectedUpdatedAt:updatedAt,note:'Evidence'}).status,'SUBMITTED');
 assert.throws(()=>learningPatch(row,access,reviewer,{action:'SUBMIT',expectedUpdatedAt:updatedAt}),e=>e.statusCode===403);
 assert.throws(()=>learningPatch({...row,status:'SUBMITTED'},access,learner,{action:'COMPLETE',expectedUpdatedAt:updatedAt}),e=>e.statusCode===403);
 assert.equal(learningPatch({...row,status:'SUBMITTED'},access,reviewer,{action:'COMPLETE',expectedUpdatedAt:updatedAt,note:'Review'}).status,'COMPLETED');
 assert.throws(()=>learningPatch(row,access,learner,{action:'SUBMIT',expectedUpdatedAt:new Date(0)}),e=>e.statusCode===409);
});
test('design token typed values, independent approval and stale review',()=>{
 assert.equal(tokenInput.safeParse({name:'color.primary',kind:'COLOR',value:'#abcdef'}).success,true);
 assert.equal(tokenInput.safeParse({name:'color.primary',kind:'COLOR',value:'url(https://example.com)'}).success,false);
 assert.equal(tokenInput.safeParse({name:'font.body',kind:'FONT_SIZE',value:'2px'}).success,false);
 const row={createdById:userId,status:'IN_REVIEW',updatedAt};
 assert.equal(designDecision(row,access,reviewer,{action:'APPROVE',expectedUpdatedAt:updatedAt}).status,'APPROVED');
 assert.throws(()=>designDecision(row,access,learner,{action:'APPROVE',expectedUpdatedAt:updatedAt}),e=>e.statusCode===403);
 assert.throws(()=>designDecision(row,access,reviewer,{action:'REJECT',expectedUpdatedAt:updatedAt}),e=>e.statusCode===400);
});
function auth(app){app.decorate('authenticate',async(req,reply)=>{if(!req.headers.authorization)return reply.code(401).send({});req.user=learner})}
test('advanced routes deny foreign tenant, scope learner listings and read only approved design tokens',async()=>{
 const app=Fastify();auth(app);
 const readonly={...access,canManageTasks:false,canUpdateOwnTasks:false,canManageDesigns:false,canApproveDesigns:false};
 const db={projectLearningGoal:{findMany:async({where})=>{assert.deepEqual(where,{companyId,projectId:id,learnerId:userId});return []}},projectDesignToken:{findMany:async({where})=>{assert.deepEqual(where,{companyId,projectId:id,status:'APPROVED'});return []}}};
 app.register(createAdvancedRoutes({db,access:async(_db,_u,p)=>p===id?readonly:null}));
 try{
 const headers={authorization:'Bearer test'};
 assert.equal((await app.inject({url:'/'+id+'/learning'})).statusCode,401);
 assert.equal((await app.inject({url:'/'+other+'/learning',headers})).statusCode,404);
 assert.equal((await app.inject({url:'/'+id+'/learning',headers})).statusCode,200);
 assert.equal((await app.inject({url:'/'+id+'/design-tokens',headers})).statusCode,200);
 }finally{await app.close()}
});
const hook={hookId:'test_hook_12345678901234567890',companyId,projectId:id,repositoryId:'1234',secret:'a'.repeat(64)};
const payload={action:'completed',repository:{id:1234,full_name:'demo/project'},workflow_run:{id:55,name:'Build',status:'completed',conclusion:'success',updated_at:new Date().toISOString()}};
test('webhook config validates unique secrets and bindings, event timestamps and repository',()=>{
 assert.equal(parseGitHubHooks(JSON.stringify([hook])).length,1);
 assert.throws(()=>parseGitHubHooks(JSON.stringify([hook,{...hook,hookId:hook.hookId+'2'}])));
 assert.throws(()=>normalizeGitHubEvent('workflow_run',payload,'99'),e=>e.statusCode===403);
 assert.throws(()=>normalizeGitHubEvent('workflow_run',{...payload,workflow_run:{...payload.workflow_run,updated_at:'2020-01-01'}},'1234'),e=>e.statusCode===400);
 const raw=Buffer.from(JSON.stringify(payload));assert.equal(signatureMatches(raw,hook.secret,'sha256='+createHmac('sha256',hook.secret).update(raw).digest('hex')),true);
});
test('receiver authenticates raw body before JSON, checks binding and idempotent digest; activity only scoped',async()=>{
 const app=Fastify();auth(app);
 let creates=0,reads=0,digest;
 const db={project:{findFirst:async({where})=>{assert.equal(where.companyId,companyId);assert.equal(where.id,id);return{id}}},projectGitHubEvent:{
  create:async({data})=>{assert.equal(data.projectId,id);assert.equal(data.status,'success');assert.equal(data.secret,undefined);assert.equal(data.payload,undefined);if(digest===data.payloadDigest)throw Object.assign(Error('duplicate'),{code:'P2002'});digest=data.payloadDigest;creates++},
  findMany:async({where,select})=>{assert.deepEqual(where,{companyId,projectId:id});assert.equal(select.payloadDigest,undefined);reads++;return[]}
 }};
 app.register(createGitHubReceiver({db,hooks:()=>[hook]}),{prefix:'/receive'});
 app.register(createGitHubActivity({db,hooks:()=>[hook],access:async(_db,_u,p)=>p===id?{...access,canReadGitHub:true}:null}),{prefix:'/projects'});
 const raw=JSON.stringify(payload),sign=body=>'sha256='+createHmac('sha256',hook.secret).update(body).digest('hex');
 const send=(body,sig=sign(body),delivery=randomUUID())=>app.inject({method:'POST',url:'/receive/'+hook.hookId,headers:{'content-type':'application/json','x-hub-signature-256':sig,'x-github-delivery':delivery,'x-github-event':'workflow_run'},payload:body});
 try{
 assert.equal((await send(raw,'sha256='+'0'.repeat(64))).statusCode,401);
 assert.equal((await send(raw)).statusCode,202);assert.equal((await send(raw)).json().duplicate,true);assert.equal(creates,1);
 const headers={authorization:'Bearer test'};assert.equal((await app.inject({url:'/projects/'+other+'/github-activity',headers})).statusCode,404);
 assert.equal((await app.inject({url:'/projects/'+id+'/github-activity',headers})).statusCode,200);assert.equal(reads,1);
 }finally{await app.close()}
});

test('semantic API opt-in reserves quota before provider, uses only authorized evidence and falls back safely',async()=>{
 const {createRagRoutes}=await import('../src/module/tenant/ai/rag.routes.js');
 const flags=['PROJECTHUB_AI_EXTERNAL','PROJECTHUB_RAG_EXTERNAL','PROJECTHUB_RAG_EMBEDDINGS','OPENAI_API_KEY'];
 const before=Object.fromEntries(flags.map(k=>[k,process.env[k]]));
 Object.assign(process.env,{PROJECTHUB_AI_EXTERNAL:'true',PROJECTHUB_RAG_EXTERNAL:'true',PROJECTHUB_RAG_EMBEDDINGS:'true',OPENAI_API_KEY:'test-only'});
 const app=Fastify();auth(app);let quota=0,semanticCalls=0,composed=0;
 const a={...access,canUseExternal:true,canReadQa:false,canReadDesigns:false,canReadDocs:false,canReadDelivery:false,project:{...access.project,name:'Project',code:'P1',stage:'EXECUTION',status:'ACTIVE'},taskWhere:{companyId,projectId:id,assignedToId:userId}};
 const db={projectLearningResource:{findMany:async()=>[]},task:{findMany:async({where})=>{assert.deepEqual(where,a.taskWhere);return[{id:'test123',title:'Login',description:'Access system',status:'TODO'}]}},aIRequest:{create:async()=>({id:'test-request'}),update:async()=>{}}};
 app.register(createRagRoutes({db,access:async(_db,_u,p)=>p===id?a:null,quota:async()=>{quota++},semantic:async(_q,records)=>{semanticCalls++;assert.equal(quota,1);assert.ok(records.some(r=>r.title==='Login'));throw Error('provider offline')},compose:async({local})=>{composed++;return local}}));
 try{
  const headers={authorization:'Bearer test'},url='/'+id+'/assistant';
  assert.equal((await app.inject({method:'POST',url,headers,payload:{question:'Login',useSemantic:true}})).statusCode,403);
  assert.equal(semanticCalls,0);assert.equal(quota,0);
  const r=await app.inject({method:'POST',url,headers,payload:{question:'Login',useExternal:true,useSemantic:true}});
  assert.equal(r.statusCode,200);assert.equal(r.json().data.semanticFallback,true);assert.equal(r.json().data.grounded,true);assert.equal(composed,1);
 }finally{await app.close();for(const k of flags)if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k]}
});
