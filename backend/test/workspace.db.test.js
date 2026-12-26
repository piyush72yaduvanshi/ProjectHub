import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import Fastify from 'fastify';
const enabled=process.env.PROJECTHUB_DB_TEST==='true';
test('PostgreSQL integration: sprint lifecycle, task CAS, scope isolation and RAG', {skip:!enabled}, async()=>{
 assert.equal(process.env.NODE_ENV,'test','Run only on a disposable test database');
 const {prisma:db}=await import('../src/config/prisma.js');
 const {redis}=await import('../src/config/redis.js');redis.disconnect();
 const {createWorkspaceRoutes}=await import('../src/module/tenant/workspace/workspace.routes.js');
 const {createTaskRuleRoutes}=await import('../src/module/tenant/workspace/task-rules.js');
 const {createRagRoutes}=await import('../src/module/tenant/ai/rag.routes.js');
 const suffix=randomUUID();
 const companies=[],users=[];
 const createCompany=async k=>{
  const c=await db.company.create({data:{name:'Workspace integration '+k,slug:'workspace-'+k+'-'+suffix,email:k+'-'+suffix+'@example.invalid',phone:'0000000000',status:'ACTIVE'}});
  companies.push(c.id);
  const u=await db.user.create({data:{companyId:c.id,name:'Synthetic '+k,email:k+'-'+suffix+'@example.invalid',status:'ACTIVE'}});
  users.push(u.id);
  const role=await db.role.create({data:{companyId:c.id,name:'Admin',slug:'company-admin',isSystem:true}});
  await db.userRole.create({data:{companyId:c.id,userId:u.id,roleId:role.id}});
  return {id:u.id,companyId:c.id,scope:'TENANT'};
 };
 const app=Fastify();
 try{
  const owner=await createCompany('a'),other=await createCompany('b');
  const project=await db.project.create({data:{companyId:owner.companyId,name:'Synthetic project',code:'WORK-'+suffix,description:'Testing',ownerId:owner.id,createdById:owner.id,priority:1,stage:'EXECUTION'}});
  app.decorate('authenticate',async(req,reply)=>{const header=req.headers.authorization;if(!header)return reply.code(401).send({});req.user=header==='Bearer owner'?owner:other});
  app.register(createWorkspaceRoutes(),{prefix:'/api/v1/tenant/workspaces'});
  app.register(createTaskRuleRoutes(),{prefix:'/api/v1/tenant/workspaces'});
  app.register(createRagRoutes(),{prefix:'/api/v1/tenant/workspaces'});
  const path='/api/v1/tenant/workspaces/'+project.id;
  const send=(method,url,payload,who='owner')=>app.inject({method,url,headers:{authorization:'Bearer '+who},...(payload?{payload}:{})});
  const listing=await send('GET','/api/v1/tenant/workspaces/');assert.equal(listing.statusCode,200,listing.body);assert.equal(listing.json().data.projects[0].id,project.id);
  assert.equal((await send('GET',path,undefined,'other')).statusCode,404);
  assert.equal((await send('POST',path+'/assistant',{question:'secret project'},'other')).statusCode,404);
  const sprintRes=await send('POST',path+'/sprints',{name:'Sprint A',startsAt:'2026-12-25T00:00:00Z',endsAt:'2027-01-04T00:00:00Z'});
  assert.equal(sprintRes.statusCode,201,sprintRes.body);const sprint=sprintRes.json().data.sprint;
  const start=await send('PATCH',path+'/sprints/'+sprint.id,{status:'ACTIVE'});assert.equal(start.statusCode,200,start.body);
  const taskRes=await send('POST',path+'/tasks',{title:'Login regression',sprintId:sprint.id,storyPoints:5,assignedToId:owner.id,description:'Input validation test'});
  assert.equal(taskRes.statusCode,201,taskRes.body);const task=taskRes.json().data.task;
  assert.equal((await send('PATCH',path+'/tasks/'+task.id,{expectedUpdatedAt:task.updatedAt,status:'COMPLETED'})).statusCode,409);
  assert.equal((await send('PATCH',path+'/tasks/'+task.id,{expectedUpdatedAt:'2020-01-01T00:00:00Z',status:'IN_PROGRESS'})).statusCode,409);
  const moved=await send('PATCH',path+'/tasks/'+task.id,{expectedUpdatedAt:task.updatedAt,status:'IN_PROGRESS'});assert.equal(moved.statusCode,200,moved.body);
  const rule={status:'BLOCKED',notifyOwner:true,notifyAssignee:true,expectedVersion:null};
  assert.equal((await send('GET',path+'/task-rules',undefined,'other')).statusCode,404);
  assert.equal((await send('PUT',path+'/task-rules',rule,'other')).statusCode,404);
  const configured=await send('PUT',path+'/task-rules',rule);assert.equal(configured.statusCode,200,configured.body);
  assert.equal((await send('PUT',path+'/task-rules',rule)).statusCode,409);
  const movedTask=moved.json().data.task;
  const block=await send('PATCH',path+'/tasks/'+task.id,{expectedUpdatedAt:movedTask.updatedAt,status:'BLOCKED'});assert.equal(block.statusCode,200,block.body);
  const notificationWhere={companyId:owner.companyId,recipientId:owner.id,type:'AUTOMATION_ALERT',entityId:task.id};
  assert.equal(await db.notification.count({where:notificationWhere}),1,'owner == assignee deduplication');
  const note=await db.notification.findFirst({where:notificationWhere});
  assert.ok(!note.message.includes('Login regression'),'task title not persisted in notification');
  assert.equal(await db.notificationDelivery.count({where:{companyId:owner.companyId,notificationId:note.id,channel:'IN_APP',status:'SENT'}}),1);
  const blockedTask=block.json().data.task;
  assert.equal((await send('PATCH',path+'/tasks/'+task.id,{expectedUpdatedAt:movedTask.updatedAt,status:'TODO'})).statusCode,409);
  const unchanged=await send('PATCH',path+'/tasks/'+task.id,{expectedUpdatedAt:blockedTask.updatedAt,status:'BLOCKED'});assert.equal(unchanged.statusCode,200,unchanged.body);
  assert.equal(await db.notification.count({where:notificationWhere}),1);
  const resumed=await send('PATCH',path+'/tasks/'+task.id,{expectedUpdatedAt:unchanged.json().data.task.updatedAt,status:'IN_PROGRESS'});assert.equal(resumed.statusCode,200,resumed.body);
  const disabled=await send('PUT',path+'/task-rules',{...rule,notifyOwner:false,notifyAssignee:false,expectedVersion:1});assert.equal(disabled.statusCode,200,disabled.body);
  const reblocked=await send('PATCH',path+'/tasks/'+task.id,{expectedUpdatedAt:resumed.json().data.task.updatedAt,status:'BLOCKED'});assert.equal(reblocked.statusCode,200,reblocked.body);
  assert.equal(await db.notification.count({where:notificationWhere}),1,'disabled rule cannot send');
  assert.equal(await db.auditLog.count({where:{companyId:owner.companyId,action:'PROJECT_TASK_RULE_APPLIED'}}),1);
  const response=await send('POST',path+'/assistant',{question:'Login regression'});assert.equal(response.statusCode,200,response.body);assert.equal(response.json().data.grounded,true);assert.equal(response.json().data.citations[0].recordId,task.id);
  const complete=await send('PATCH',path+'/sprints/'+sprint.id,{status:'COMPLETED'});assert.equal(complete.statusCode,200,complete.body);assert.equal(complete.json().data.returnedToBacklog,1);
  const board=await send('GET',path);assert.equal(board.statusCode,200,board.body);assert.equal(board.json().data.tasks[0].sprintId,null);
  assert.ok(await db.auditLog.count({where:{companyId:owner.companyId,entityType:'ProjectSprint'}})>=2);
 }finally{
  await app.close();
  // Dedicated throwaway tenant; delete only fixture-scoped rows in dependency order.
  if(companies.length){
    const where={companyId:{in:companies}};
    await db.aIRequest.deleteMany({where});await db.aIRateLimit.deleteMany({where});
    await db.notificationDelivery.deleteMany({where});await db.notification.deleteMany({where});await db.auditLog.deleteMany({where});await db.taskHistory.deleteMany({where});await db.task.deleteMany({where});
    await db.projectSprint.deleteMany({where});await db.project.deleteMany({where});await db.userRole.deleteMany({where});
    await db.role.deleteMany({where});await db.user.deleteMany({where});await db.company.deleteMany({where:{id:{in:companies}}});
  }
  await db.$disconnect();
 }
});
