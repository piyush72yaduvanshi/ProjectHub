import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHmac} from 'node:crypto';
import Fastify from 'fastify';
process.env.DATABASE_URL||='postgresql://fake:fake@localhost:5432/fake';
process.env.JWT_SECRET||='test-only-jwt-secret-1234567890';
const {redis}=await import('../src/config/redis.js');redis.disconnect();
const {createQaRunnerReceiver,parseQaRunnerHooks,verifyRunnerSignature}=await import('../src/module/tenant/integrations/qa-runner.routes.js');
const {forecastCalendar,workPatternInput}=await import('../src/module/tenant/workspace/calendar-capacity.js');
const {batchStatementInput,matchStatementBatch}=await import('../src/module/tenant/finance/finance.routes.js');
const hook={hookId:randomBytes(24).toString('base64url'),secret:randomBytes(32).toString('hex'),companyId:randomUUID(),projectId:randomUUID(),actorId:randomUUID(),environmentId:randomUUID()};
const now=new Date('2027-01-02T10:00:00Z');
const summary={requestId:randomUUID(),environmentId:hook.environmentId,suite:'CI regression',commitSha:'a'.repeat(40),startedAt:'2027-01-02T09:00:00Z',finishedAt:now.toISOString(),passed:10,failed:1,skipped:0};
const signature=(body,timestamp)=>'sha256='+createHmac('sha256',Buffer.from(hook.secret,'hex')).update(timestamp+'.').update(body).digest('hex');
test('signed QA configuration rejects duplicates and timestamp/signature tampering',()=>{
 assert.deepEqual(parseQaRunnerHooks(JSON.stringify([hook])),[hook]);
 for(const x of [[hook,hook],[{...hook,actorId:'bad'}],[{...hook,secret:'abc'}],[{...hook,extra:'not permitted'}]])assert.throws(()=>parseQaRunnerHooks(JSON.stringify(x)));
 const b=Buffer.from(JSON.stringify(summary)),ts=String(+now/1000),sig=signature(b,ts);
 assert.equal(verifyRunnerSignature(b,hook.secret,ts,sig,+now),true);
 assert.equal(verifyRunnerSignature(b,hook.secret,ts,sig,+now+301000),false);
 assert.equal(verifyRunnerSignature(Buffer.from('tampered'),hook.secret,ts,sig,+now),false);
});
test('signed QA ingestion authenticates, is scope-bound, immutable, replays safely and rechecks actor permission',async()=>{
 let saved,logs=0,active=true,allowed=true;
 const db={user:{findFirst:async({where})=>{assert.equal(where.companyId,hook.companyId);assert.equal(where.id,hook.actorId);return active?{id:hook.actorId,companyId:hook.companyId}:null}},
 projectAutomationReport:{findUnique:async({where})=>{assert.equal(where.companyId_projectId_requestId.projectId,hook.projectId);return saved||null},create:async({data})=>{saved={id:randomUUID(),...data};return saved}},
 projectQaEnvironment:{findFirst:async({where})=>{assert.deepEqual(where,{companyId:hook.companyId,projectId:hook.projectId,id:hook.environmentId,retired:false});return {id:hook.environmentId}}},
 auditLog:{create:async()=>{logs++}}};db.$transaction=fn=>fn(db);
 const app=Fastify();await app.register(createQaRunnerReceiver({db,hooks:()=>[hook],now:()=>now,access:async()=>({project:{id:hook.projectId,companyId:hook.companyId},canReadQa:true,canManageQa:allowed})}));
 const send=(body=summary,ts=String(+now/1000),sig)=>{const data=JSON.stringify(body);return app.inject({method:'POST',url:'/'+hook.hookId,headers:{'content-type':'application/json','x-projecthub-timestamp':ts,'x-projecthub-signature':sig??signature(data,ts)},payload:data})};
 try{
  assert.equal((await send(summary,undefined,'sha256='+'0'.repeat(64))).statusCode,401);
  assert.equal((await send(summary,String(+now/1000-301))).statusCode,401);
  assert.equal((await send({...summary,environmentId:randomUUID()})).statusCode,403);
  allowed=false;assert.equal((await send()).statusCode,403);allowed=true;
  assert.equal((await send()).statusCode,201);assert.equal(saved.source,'SIGNED_RUNNER');assert.equal(saved.result,'FAILED');assert.equal(logs,1);
  assert.equal((await send()).statusCode,200);assert.equal((await send({...summary,failed:2})).statusCode,409);
  active=false;assert.equal((await send()).statusCode,403);assert.equal(logs,1);
 }finally{await app.close()}
});
test('calendar forecast unions overlapping busy time, ignores invitations, clips weekend and uses offset',()=>{
 const a=randomUUID(),b=randomUUID();
 const pattern=workPatternInput.parse({weekdays:[1,2,3,4,5],startMinute:9*60,endMinute:17*60,utcOffsetMinutes:330});
 const event=(startAt,endAt,ownerId,participants=[])=>({startAt,endAt,ownerId,participants});
 const rows=forecastCalendar({startsAt:'2027-01-04T00:00:00Z',endsAt:'2027-01-05T00:00:00Z',pattern,memberIds:[a,b],events:[
  event('2027-01-04T03:00:00Z','2027-01-04T05:00:00Z',a,[{userId:b,status:'INVITED'}]),
  event('2027-01-04T04:00:00Z','2027-01-04T06:00:00Z',a,[{userId:b,status:'ACCEPTED'}]),
  event('2027-01-04T10:30:00Z','2027-01-04T13:30:00Z',a)
 ]});
 assert.deepEqual(rows,[{userId:a,workMinutes:480,busyMinutes:210,availableMinutes:270},{userId:b,workMinutes:480,busyMinutes:120,availableMinutes:360}]);
 assert.equal(workPatternInput.safeParse({...pattern,weekdays:[1,1]}).success,false);
 assert.throws(()=>forecastCalendar({startsAt:'2027-01-01',endsAt:'2028-01-01',pattern,memberIds:[a],events:[]}),{statusCode:400});
});
test('statement batch refuses ambiguous duplicates, invalid date and nondecimal amount; preview never writes, apply is exact and replay-safe',async()=>{
 const user={id:randomUUID(),companyId:randomUUID()},projectId=randomUUID(),id=randomUUID();
 const row={statementReference:'bank-settlement-1',ledgerReference:'payment-1',kind:'PAYMENT',currency:'INR',amount:'10.10',bookedDate:'2027-01-02'};
 const parse=rows=>batchStatementInput.parse({projectId,rows});
 assert.equal(batchStatementInput.safeParse({projectId,rows:[row,row]}).success,false);
 assert.equal(batchStatementInput.safeParse({projectId,rows:[{...row,bookedDate:'2027-02-30'}]}).success,false);
 assert.equal(batchStatementInput.safeParse({projectId,rows:[{...row,amount:10.1}]}).success,false);
 let entry={id,reference:row.ledgerReference,kind:'PAYMENT',currency:'INR',amount:'10.10',effectiveAt:new Date('2027-01-01T00:00:00Z'),reconciledAt:null,statementReference:null},writes=0,logs=0;
 const db={project:{findFirst:async({where})=>{assert.equal(where.companyId,user.companyId);return where.id===projectId?{id:projectId}:null}},
 projectLedgerEntry:{findMany:async({where})=>{assert.equal(where.companyId,user.companyId);if(where.OR)return [entry];return entry.statementReference?[entry]:[]},update:async({where,data})=>{assert.equal(where.projectId,projectId);assert.equal(where.reconciledAt,null);writes++;entry={...entry,...data};return entry}},auditLog:{create:async()=>{logs++}}};db.$transaction=fn=>fn(db);
 assert.equal((await matchStatementBatch(db,user,parse([row]))).rows[0].status,'MATCH');assert.equal(writes,0);
 await assert.rejects(matchStatementBatch(db,user,parse([{...row,amount:'10.11'}]),{apply:true}),{statusCode:409});assert.equal(writes,0);
 assert.equal((await matchStatementBatch(db,user,parse([row]),{apply:true})).applied,1);
 assert.equal((await matchStatementBatch(db,user,parse([row]),{apply:true})).applied,0);
 assert.equal(writes,1);assert.equal(logs,1);
 await assert.rejects(matchStatementBatch(db,user,{projectId:randomUUID(),rows:[row]},{apply:true}),{statusCode:404});
});

const {parseDesignHooks,createDesignReceiver,createDesignActivity}=await import('../src/module/tenant/integrations/design-feed.routes.js');
test('design bridge is signed, bound to a file, requires an active authorized actor and never approves a design',async()=>{
 const {environmentId,...base}=hook,design={...base,fileKey:'trusted_file'};
 assert.deepEqual(parseDesignHooks(JSON.stringify([design])),[design]);
 assert.throws(()=>parseDesignHooks(JSON.stringify([design,design])));
 let saved,logs=0,active=true,allowed=true;
 const db={user:{findFirst:async()=>active?{id:hook.actorId,companyId:hook.companyId}:null},projectDesignRevisionEvent:{findUnique:async()=>saved,create:async({data})=>{saved={id:randomUUID(),...data};return saved},findMany:async({where,select})=>{assert.deepEqual(where,{projectId:hook.projectId,companyId:hook.companyId});assert.equal(select.hookId,undefined);return saved?[{id:saved.id,revision:saved.revision,changedAt:saved.changedAt}]:[]}},auditLog:{create:async()=>logs++}};db.$transaction=fn=>fn(db);
 const access=async()=>({project:{id:hook.projectId,companyId:hook.companyId},canReadDesigns:allowed,canManageDesigns:allowed});
 const app=Fastify();app.decorate('authenticate',async req=>{req.user={id:hook.actorId,companyId:hook.companyId}});
 await app.register(createDesignReceiver({db,hooks:()=>[design],now:()=>+now,access}),{prefix:'/hooks'});
 await app.register(createDesignActivity({db,hooks:()=>[design],access}),{prefix:'/workspaces'});
 const event={requestId:randomUUID(),fileKey:design.fileKey,revision:'revision_1',changedAt:now.toISOString()};
 const send=(v=event,valid=true)=>{const data=JSON.stringify(v),ts=String(+now/1000);return app.inject({method:'POST',url:'/hooks/'+hook.hookId,headers:{'content-type':'application/json','x-projecthub-timestamp':ts,'x-projecthub-signature':valid?signature(data,ts):'sha256='+'0'.repeat(64)},payload:data})};
 try{
  assert.equal((await send(event,false)).statusCode,401);
  assert.equal((await send({...event,fileKey:'another_file'})).statusCode,403);
  assert.equal((await send({...event,approve:true})).statusCode,400);
  allowed=false;assert.equal((await send()).statusCode,403);allowed=true;
  assert.equal((await send()).statusCode,201);
  assert.equal((await send()).statusCode,200);
  assert.equal((await send({...event,revision:'changed'})).statusCode,409);
  assert.equal(logs,1);assert.equal(saved.fileKey,undefined);
  const view=await app.inject({url:'/workspaces/'+hook.projectId+'/design-activity'});assert.equal(view.statusCode,200);assert.equal(view.json().data.events[0].revision,event.revision);
  active=false;assert.equal((await send()).statusCode,403);
  allowed=false;assert.equal((await app.inject({url:'/workspaces/'+hook.projectId+'/design-activity'})).statusCode,404);
 }finally{await app.close()}
});
