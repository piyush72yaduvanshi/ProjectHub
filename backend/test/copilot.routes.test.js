import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
process.env.DATABASE_URL ||= 'postgresql://fake:fake@localhost:5432/fake';
process.env.JWT_SECRET ||= 'test-only-key-1234567890';
const {createCopilotRoutes}=await import('../src/module/tenant/ai/copilot.routes.js');
const {redis}=await import('../src/config/redis.js');redis.disconnect();
const id='11111111-1111-4111-8111-111111111111';
const user={id:'22222222-2222-4222-8222-222222222222',companyId:'33333333-3333-4333-8333-333333333333',roles:[]};
function fixture({quota=true,externalFail=false}={}){
 const requests=[],queries=[],updated=[];
 const project={id,companyId:user.companyId,ownerId:user.id,name:'Demo',code:'PH-1',description:'App',stage:'EXECUTION',status:'ACTIVE'};
 const db={
  project:{findFirst:async({where})=>{queries.push(where);return where.id===id&&where.companyId===user.companyId&&(!where.ownerId||where.ownerId===user.id)?project:null}},
  task:{findMany:async({where})=>{assert.equal(where.companyId,user.companyId);return []}},
  defect:{findMany:async({where})=>{assert.equal(where.companyId,user.companyId);return []}},
  aIRequest:{create:async({data})=>{requests.push(data);return{id:'request-1'}},update:async({data})=>{updated.push(data)},findMany:async({where})=>{assert.equal(where.userId,user.id);assert.equal(where.companyId,user.companyId);return[]}},
  aIRateLimit:{upsert:async()=>{},updateMany:async()=>({count:quota?1:0})},
  $transaction:async f=>f(db)
 };
 const app=Fastify();
 app.decorate('authenticate',async(req,reply)=>{if(req.headers.authorization!=='Bearer demo')return reply.code(401).send({success:false});req.user={...user,...(req.headers['x-other-tenant']?{companyId:'other-tenant'}:{})}});
 app.register(createCopilotRoutes({db,permission:()=>async()=>{},access:async(_db,u,p)=>u.companyId===user.companyId&&p===id?{owner:true,admin:false,canReadTasks:true,canReadQa:true}:null,...(externalFail?{generate:async()=>{throw new Error('provider failure')}}:{})}),{prefix:'/api/v1/tenant/ai'});
 return {app,requests,updated,queries};
}
const path='/api/v1/tenant/ai/projects/'+id+'/draft';
const req=(app,payload={action:'qa'},headers={authorization:'Bearer demo'})=>app.inject({method:'POST',url:path,headers,payload});
test('unauthenticated and cross-tenant requests cannot reserve or create an AI request',async()=>{const f=fixture();try{assert.equal((await req(f.app,{action:'qa'},{})).statusCode,401);assert.equal((await req(f.app,{action:'qa'},{authorization:'Bearer demo','x-other-tenant':'true'})).statusCode,404);assert.equal(f.requests.length,0)}finally{await f.app.close()}});
test('strict input validation and quota rejection',async()=>{const f=fixture({quota:false});try{assert.equal((await req(f.app,{action:'publish'})).statusCode,400);assert.equal((await req(f.app,{action:'qa',companyId:'other'})).statusCode,400);assert.equal((await req(f.app)).statusCode,429);assert.equal(f.requests.length,0)}finally{await f.app.close()}});
test('authorized draft records metadata only and returns review-required output',async()=>{const f=fixture();try{const res=await req(f.app,{action:'documentation',notes:'private data'});assert.equal(res.statusCode,200);assert.equal(res.json().data.requiresReview,true);assert.equal(f.requests[0].companyId,user.companyId);assert.equal(f.requests[0].inputData,undefined);assert.equal(f.updated[0].outputData,undefined);assert.equal(f.updated[0].status,'COMPLETED');assert.equal(f.queries[0].ownerId,user.id)}finally{await f.app.close()}});
test('failed draft records failed state and sanitized error',async()=>{const f=fixture({externalFail:true});try{const res=await req(f.app);assert.equal(res.statusCode,502);assert.equal(f.updated[0].status,'FAILED');assert.equal(res.json().code,'AI_FAILED');assert.doesNotMatch(JSON.stringify(res.json()),/provider failure/)}finally{await f.app.close()}});
