import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import Fastify from 'fastify';
process.env.DATABASE_URL||='postgresql://fake:fake@localhost:5432/fake';
process.env.JWT_SECRET||='test-only-jwt-secret-1234567890';
const {capacitySummary,capacityInput,assertCapacityVersion,createCapacityRoutes}=await import('../src/module/tenant/workspace/capacity.routes.js');
const {customerProjectWhere,shareableFiles,meetingInput,validateMeeting,registerCustomerDeliveryRoutes,createClientDeliveryRoutes}=await import('../src/module/tenant/workspace/client-delivery.routes.js');
const id=randomUUID(),companyId=randomUUID(),member=randomUUID(),foreign=randomUUID(),clientId=randomUUID(),sprintId=randomUUID(),resourceId=randomUUID();
test('capacity totals distinguish explicitly zero, unplanned and missing estimates',()=>{
 const result=capacitySummary({members:[{id:member,name:'Member'},{id:foreign,name:'Other'}],plans:[{userId:member,availableMinutes:0,updatedAt:new Date()}],groups:[{assignedToId:member,_sum:{estimatedMinutes:120},_count:{_all:2,estimatedMinutes:1}},{assignedToId:null,_sum:{estimatedMinutes:60},_count:{_all:1,estimatedMinutes:1}}]});
 assert.equal(result.members[0].remainingMinutes,-120);assert.equal(result.members[0].overCapacity,true);assert.equal(result.members[0].unestimatedCount,1);assert.equal(result.members[1].availableMinutes,null);assert.equal(result.unallocated.estimatedMinutes,60);
});
test('capacity strict payload and version handling',()=>{
 assert.equal(capacityInput.safeParse({userId:member,availableMinutes:0,expectedUpdatedAt:null}).success,true);
 assert.equal(capacityInput.safeParse({userId:member,availableMinutes:-1,expectedUpdatedAt:null}).success,false);
 assert.equal(capacityInput.safeParse({userId:member,availableMinutes:1,expectedUpdatedAt:null,companyId}).success,false);
 const now=new Date();assertCapacityVersion(null,null);assertCapacityVersion({updatedAt:now},now);assert.throws(()=>assertCapacityVersion({updatedAt:now},null),e=>e.statusCode===409);
 assert.throws(()=>assertCapacityVersion(null,now),e=>e.statusCode===409);
});
test('customer meeting verifies future interval and HTTPS, resource authorization uses real ownership or attachment',()=>{
 const now=new Date(),base={title:'Project demo',agenda:'Progress review',startsAt:new Date(+now+3600000).toISOString(),endsAt:new Date(+now+7200000).toISOString()};
 assert.equal(meetingInput.safeParse({...base,joinUrl:'https://example.invalid/meeting'}).success,true);
 assert.equal(meetingInput.safeParse({...base,joinUrl:'javascript:alert(1)'}).success,false);
 assert.equal(meetingInput.safeParse({...base,joinUrl:'https://someone:password@example.invalid/'}).success,false);
 assert.throws(()=>validateMeeting({...base,startsAt:now,endsAt:now},now),e=>e.statusCode===400);
 validateMeeting(meetingInput.parse(base),now);
 const where=shareableFiles({project:{companyId,id},canReadDesigns:false},{id:member});assert.equal(where.companyId,companyId);assert.equal(where.OR.length,2);assert.equal(where.OR[1].taskAttachments.some.task.projectId,id);assert.equal(JSON.stringify(where).includes('metadata'),false);
 assert.deepEqual(customerProjectWhere({companyId,clientId},id),{id,companyId,clientId,deletedAt:null,status:{notIn:['ARCHIVED','CANCELLED']}});
});
test('capacity and client management fail closed before querying records',async()=>{
 const app=Fastify();app.decorate('authenticate',async req=>{req.user={id:member,companyId}});
 const access=async()=>({project:{id,companyId},canPlanCapacity:false,canShareCustomer:false});
 await app.register(createCapacityRoutes({db:{},access}));
 await app.register(createClientDeliveryRoutes({db:{},access}));
 try{
  assert.equal((await app.inject({url:'/'+id+'/sprints/'+sprintId+'/capacity'})).statusCode,404);
  assert.equal((await app.inject({url:'/'+id+'/client-delivery'})).statusCode,404);
 }finally{await app.close()}
});
test('customer file download matches session company/client/project and revocation, hides storage key',async()=>{
 let revoked=false,downloads=0;
 const file={id:randomUUID(),originalName:'demo.txt',mimeType:'text/plain',sizeBytes:4n};
 const db={project:{findFirst:async({where})=>where.id===id&&where.companyId===companyId&&where.clientId===clientId?{id}:null},
 projectClientResource:{
 findMany:async({where,select})=>{assert.equal(where.clientId,clientId);assert.equal(where.revokedAt,null);assert.equal(select.file.select.storageKey,undefined);return revoked?[]:[{id:resourceId,label:'Demo',file}]},
 findFirst:async({where})=>{assert.equal(where.revokedAt,null);assert.equal(where.project.clientId,clientId);return !revoked&&where.id===resourceId?{file:{storageKey:companyId+'/demo.txt',originalName:'demo.txt'}}:null}},
 projectClientMeeting:{findMany:async({where})=>{assert.equal(where.cancelledAt,null);return[]}}};
 const app=Fastify();registerCustomerDeliveryRoutes(app,{db,authenticate:async req=>{req.customer={companyId,clientId}},getObject:async key=>{assert.equal(key,companyId+'/demo.txt');downloads++;return Readable.from('demo')}});
 try{
  const list=await app.inject({url:'/projects/'+id+'/delivery'});assert.equal(list.statusCode,200);assert.equal(list.json().data.resources[0].file.sizeBytes,4);assert.equal(list.payload.includes('storageKey'),false);
  const url='/projects/'+id+'/delivery/resources/'+resourceId+'/download';
  let response=await app.inject({url});assert.equal(response.statusCode,200);assert.equal(response.payload,'demo');assert.equal(response.headers['cache-control'],'private, no-store');
  assert.equal((await app.inject({url:'/projects/'+foreign+'/delivery/resources/'+resourceId+'/download'})).statusCode,404);
  revoked=true;assert.equal((await app.inject({url})).statusCode,404);assert.equal(downloads,1);
 }finally{await app.close()}
});
test('portfolio flags only overlapping distinct projects and distinguishes missing plans',async()=>{
 const {portfolioInput,summarizePortfolio}=await import('../src/module/tenant/workspace/capacity.routes.js');
 const startsAt='2026-12-01T00:00:00Z',endsAt='2026-12-15T00:00:00Z',projectIds=[id,foreign];
 assert.ok(portfolioInput.safeParse({projectIds,startsAt,endsAt}).success);
 assert.equal(portfolioInput.safeParse({projectIds:[id,id],startsAt,endsAt}).success,false);
 assert.equal(portfolioInput.safeParse({projectIds,startsAt,endsAt:'2027-12-01T00:00:00Z'}).success,false);
 const sprint=(projectId,availableMinutes)=>({projectId,projectName:'Project',sprint:{id:randomUUID(),name:'Sprint',startsAt,endsAt},members:[{userId:member,name:'Member',availableMinutes,estimatedMinutes:100,taskCount:2,unestimatedCount:1,overCapacity:availableMinutes===0}]});
 const row=summarizePortfolio([sprint(id,0),sprint(foreign,null)])[0];assert.equal(row.overlappingProjects,true);assert.equal(row.missingPlans,1);assert.equal(row.estimatedMinutes,200);assert.equal(row.overAllocatedSprint,true);assert.equal(row.unestimatedCount,2);
 assert.equal(summarizePortfolio([sprint(id,60),sprint(id,60)])[0].overlappingProjects,false);
});
test('portfolio checks every project before loading any sprint facts',async()=>{
 const app=Fastify();app.decorate('authenticate',async req=>{req.user={id:member,companyId}});
 const db={$transaction:fn=>fn({projectSprint:{findMany:()=>{throw Error('Must not query facts')}}})};
 await app.register(createCapacityRoutes({db,access:async(_,__,projectId)=>projectId===id?{project:{id,companyId},canPlanCapacity:true,writable:true}:null}));
 try{const r=await app.inject({method:'POST',url:'/portfolio-capacity',payload:{projectIds:[id,foreign],startsAt:'2026-12-01T00:00:00Z',endsAt:'2026-12-15T00:00:00Z'}});assert.equal(r.statusCode,404)}finally{await app.close()}
});
