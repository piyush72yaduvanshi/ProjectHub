import {applyTaskRules} from './task-rules.js';
import { z } from 'zod';
import { blockedQuestion,extractAnswer } from '../ai/rag.engine.js';
import { reserveQuota } from '../ai/copilot.routes.js';
import { prisma } from '../../../config/prisma.js';
import { createTenantAuditLog } from '../shared/tenant.helpers.js';
import { successResponse,errorResponse } from '../../../utils/response.js';
import { loadPortalPolicy,portalProjectWhere,portalSummary,portalEvidence } from './portal.js';
import { getWorkspaceAccess,publicCapabilities,isUuid } from './access.js';
import {assertTaskDependencyTransition} from './delivery.js';
import { boardMetrics,canTransition,createTaskInput,updateTaskInput,sprintInput,sprintStatusInput,serializableTransaction } from './board.js';
const selectTask={id:true,title:true,description:true,status:true,priority:true,sprintId:true,storyPoints:true,estimatedMinutes:true,actualMinutes:true,assignedToId:true,dueDate:true,completedAt:true,updatedAt:true,assignedTo:{select:{id:true,name:true,companyId:true}}};
const deny=(reply,status,code,message)=>reply.code(status).send(errorResponse(code,message));
const problem=(status,message)=>Object.assign(new Error(message),{statusCode:status});
const safeTask=(task,companyId)=>{if(!task)return task;const {assignedTo,...fields}=task;return {...fields,assignedTo:assignedTo?.companyId===companyId?{id:assignedTo.id,name:assignedTo.name}:null,...(assignedTo&&assignedTo.companyId!==companyId?{assignedToId:null}:{})}};
const scope=a=>({companyId:a.project.companyId,projectId:a.project.id});
async function openSprint(tx,a,id){
  if(!id)return;
  const sprint=await tx.projectSprint.findFirst({where:{...scope(a),id,status:{in:['PLANNED','ACTIVE']}},select:{id:true}});
  if(!sprint)throw problem(400,'Choose an open sprint in this project');
}
async function assignee(tx,a,id){
 if(!id)return;
 const user=await tx.user.findFirst({where:{id,companyId:a.project.companyId,status:'ACTIVE',deletedAt:null,OR:[{id:a.project.ownerId},{projectMemberships:{some:{...scope(a),isActive:true,leftAt:null}}}]},select:{id:true}});
 if(!user)throw problem(400,'Assignee must be an active project member');
}
const log=(tx,a,user,action,entityType,entityId,newValues)=>createTenantAuditLog({companyId:a.project.companyId,actorUserId:user.id,action,entityType,entityId,newValues},tx);
export function createWorkspaceRoutes({db=prisma,access=getWorkspaceAccess}={}){
 return async function(fastify){
  const guard={preHandler:[fastify.authenticate]};
  const run=(fn,manage=false)=>async(req,reply)=>{
    try{
      const a=await access(db,req.user,req.params.projectId);
      if(!a)return deny(reply,404,'NOT_FOUND','Project workspace unavailable');
      if(manage&&!a.canManageTasks&&!(manage==='update'&&a.canUpdateOwnTasks))return deny(reply,403,'FORBIDDEN','Project edit access and task management permission required');
      return await fn(req,reply,a);
    }catch(e){
      if(e.code==='P2034'||e.code==='P2002')return deny(reply,409,'CONFLICT','Concurrent change detected. Refresh and retry.');
      if(e.statusCode&&e.statusCode<500)return deny(reply,e.statusCode,'INVALID_REQUEST',e.message);
      req.log.error({code:e.code},'Workspace request failed');
      return deny(reply,500,'WORKSPACE_ERROR','Workspace operation failed');
    }
  };
  const tx=(fn,options)=>serializableTransaction(db,fn,options);
  fastify.get('/',guard,async(req,reply)=>{
    const user=req.user, companyId=user?.companyId;
    if(!companyId||user.scope==='PLATFORM')return deny(reply,403,'FORBIDDEN','Tenant user required');
    const {after,search=''}=req.query||{};
    if((after&&!isUuid(after))||typeof search!=='string'||search.length>100)return deny(reply,400,'VALIDATION','Invalid project filters');
    try{
      const policy=await loadPortalPolicy(db,user);
      const visible=portalProjectWhere(policy);
      if(!visible)return deny(reply,403,'FORBIDDEN','Project read permission required');
      const projectWhere={...visible,AND:[...visible.AND,
       ...(search.trim()?[{OR:[{name:{contains:search.trim(),mode:'insensitive'}},{code:{contains:search.trim(),mode:'insensitive'}}]}]:[]),
       ...(after?[{id:{gt:after}}]:[])
      ]};
      const projects=await db.project.findMany({where:projectWhere,orderBy:{id:'asc'},take:51,select:{id:true,name:true,code:true,status:true,stage:true,targetEndDate:true}});
      return successResponse({projects:projects.slice(0,50),nextCursor:projects.length>50?projects[49].id:null,roles:policy.roles.map(r=>r.name),capabilities:{admin:policy.admin,permissions:[...policy.permissions]}});
    }catch(e){req.log.error({code:e.code},'Role workspace directory failed');return deny(reply,500,'WORKSPACE_ERROR','Workspace directory unavailable')}
  });
  fastify.get('/role-summary',guard,async(req,reply)=>{
    try{
      const policy=await loadPortalPolicy(db,req.user);
      if(!policy)return deny(reply,403,'FORBIDDEN','Tenant user required');
      return successResponse(await portalSummary(db,policy));
    }catch(e){req.log.error({code:e.code},'Role summary failed');return deny(reply,500,'WORKSPACE_ERROR','Role summary unavailable')}
  });
  fastify.post('/role-assistant',guard,async(req,reply)=>{
    const parsed=z.object({question:z.string().trim().min(3).max(1200)}).strict().safeParse(req.body);
    if(!parsed.success)return deny(reply,400,'INVALID_INPUT','Question required (3–1200 characters)');
    const policy=await loadPortalPolicy(db,req.user);
    if(!policy)return deny(reply,403,'FORBIDDEN','Tenant user required');
    const {question}=parsed.data;
    if(blockedQuestion(question))return successResponse(extractAnswer(question,[]));
    let request;
    try{
      await reserveQuota(db,policy.companyId,policy.userId);
      request=await db.aIRequest.create({data:{companyId:policy.companyId,userId:policy.userId,provider:'local',model:'lexical-rag-v1',action:'role_summary_chat',status:'PROCESSING',startedAt:new Date()}});
      const result=extractAnswer(question,portalEvidence(await portalSummary(db,policy)));
      if(result.mode==='no-evidence')result.answer='No relevant evidence in your authorized role metrics. Ask about a permitted module or its status.';
      await db.aIRequest.update({where:{id:request.id},data:{status:'COMPLETED',completedAt:new Date()}});
      return successResponse({...result,requestId:request.id});
    }catch(e){
      if(e.statusCode===429)return deny(reply,429,'AI_QUOTA','Daily AI quota reached');
      if(request)await db.aIRequest.update({where:{id:request.id},data:{status:'FAILED',completedAt:new Date(),errorMessage:'Role retrieval failed'}}).catch(()=>{});
      return deny(reply,503,'AI_UNAVAILABLE','Role assistant unavailable. Please retry.');
    }
  });
  fastify.get('/:projectId',guard,run(async(req,reply,a)=>{
    const [tasks,sprints,members]=await Promise.all([
     a.canReadTasks?db.task.findMany({where:a.taskWhere,select:selectTask,orderBy:[{updatedAt:'desc'},{id:'asc'}],take:501}):[],
     a.canReadTasks&&a.scope==='project'?db.projectSprint.findMany({where:scope(a),orderBy:{createdAt:'desc'},take:100}):[],
     a.canManageTasks?db.user.findMany({where:{companyId:a.project.companyId,status:'ACTIVE',deletedAt:null,OR:[{id:a.project.ownerId},{projectMemberships:{some:{...scope(a),isActive:true,leftAt:null}}}]},select:{id:true,name:true},orderBy:{name:'asc'},take:100}):[],
    ]);
    const visible=tasks.slice(0,500);
    const {ownerId,companyId,...project}=a.project;
    return successResponse({project,offlineContext:a.canManageTasks||a.canUpdateOwnTasks?{actorId:req.user.id,companyId:a.project.companyId}:null,capabilities:publicCapabilities(a),tasks:visible.map(t=>safeTask(t,a.project.companyId)),sprints,members,metrics:boardMetrics(visible),sampled:tasks.length>500});
  }));
  fastify.post('/:projectId/tasks',guard,run(async(req,reply,a)=>{
   const p=createTaskInput.safeParse(req.body);
   if(!p.success)return deny(reply,400,'VALIDATION','Invalid task fields');
   const task=await tx(async t=>{
     await openSprint(t,a,p.data.sprintId);await assignee(t,a,p.data.assignedToId);
     const task=await t.task.create({data:{...scope(a),...p.data,createdById:req.user.id},select:selectTask});
     await t.taskHistory.create({data:{companyId:a.project.companyId,taskId:task.id,actorId:req.user.id,field:'status',newValue:'TODO'}});
     await log(t,a,req.user,'WORKSPACE_TASK_CREATED','Task',task.id,{status:'TODO'});
     return task;
   });
   return reply.code(201).send(successResponse({task:safeTask(task,a.project.companyId)}));
  },true));
  fastify.patch('/:projectId/tasks/:taskId',guard,run(async(req,reply,a)=>{
    const p=updateTaskInput.safeParse(req.body);
    if(!p.success||!isUuid(req.params.taskId))return deny(reply,400,'VALIDATION','Invalid task update');
    const {expectedUpdatedAt,...change}=p.data;
    if(!a.canManageTasks&&Object.keys(change).some(key=>key!=='status'))return deny(reply,403,'FORBIDDEN','Assigned contributors can only change their own task status');
    const task=await tx(async t=>{
      const live=await access(t,req.user,req.params.projectId);
      if(!live||(!live.canManageTasks&&!live.canUpdateOwnTasks)||(!live.canManageTasks&&Object.keys(change).some(key=>key!=='status')))throw problem(403,'Project task edit permission required');
      a=live;
      const old=await t.task.findFirst({where:{...a.taskWhere,id:req.params.taskId},select:{id:true,title:true,description:true,status:true,sprintId:true,priority:true,storyPoints:true,estimatedMinutes:true,actualMinutes:true,assignedToId:true,dueDate:true,updatedAt:true}});
      if(!old)throw problem(404,'Task unavailable');
      if(old.updatedAt.getTime()!==expectedUpdatedAt.getTime())throw problem(409,'Task changed. Refresh and retry.');
      if(change.status&&!canTransition(old.status,change.status))throw problem(409,'Invalid status transition');
      await assertTaskDependencyTransition(t,scope(a),old.id,old.status,change.status);
      if(old.sprintId)await openSprint(t,a,old.sprintId);
      if(change.sprintId)await openSprint(t,a,change.sprintId);
      if(change.assignedToId)await assignee(t,a,change.assignedToId);
      const data={...change,...(change.status&&change.status!==old.status?{completedAt:change.status==='COMPLETED'?new Date():null}:{})};
      const updated=await t.task.updateMany({where:{...a.taskWhere,id:old.id,updatedAt:expectedUpdatedAt},data});
      if(updated.count!==1)throw problem(409,'Task changed. Refresh and retry.');
      for(const [field,val] of Object.entries(change))if(String(old[field]??'')!==String(val??''))await t.taskHistory.create({data:{companyId:a.project.companyId,taskId:old.id,actorId:req.user.id,field,oldValue:old[field]==null?null:String(old[field]),newValue:val==null?null:String(val)}});
      await log(t,a,req.user,'WORKSPACE_TASK_UPDATED','Task',old.id,change);
      const saved=await t.task.findFirst({where:{...a.taskWhere,id:old.id},select:selectTask});
      await applyTaskRules(t,a,req.user,old,saved);
      return saved;
    // Small-table predicate locks can roll back even disjoint task writes under
    // synchronous bursts. Retry only rolled-back P2034 transactions with capped
    // jitter and a finite retry budget. Authorization and CAS run on every attempt.
    },{maxAttempts:12,maxBackoffMs:45,retryBudgetMs:500});
    return successResponse({task:safeTask(task,a.project.companyId)});
  },'update'));
  fastify.post('/:projectId/sprints',guard,run(async(req,reply,a)=>{
    const p=sprintInput.safeParse(req.body);
    if(!p.success)return deny(reply,400,'VALIDATION','Sprint name and valid date range required (maximum 90 days)');
    const sprint=await tx(async t=>{
      const s=await t.projectSprint.create({data:{...scope(a),...p.data}});
      await log(t,a,req.user,'SPRINT_CREATED','ProjectSprint',s.id,{status:s.status});
      return s;
    });
    return reply.code(201).send(successResponse({sprint}));
  },true));
  fastify.patch('/:projectId/sprints/:sprintId',guard,run(async(req,reply,a)=>{
    const p=sprintStatusInput.safeParse(req.body);
    if(!p.success||!isUuid(req.params.sprintId))return deny(reply,400,'VALIDATION','Invalid sprint transition');
    const result=await tx(async t=>{
      const s=await t.projectSprint.findFirst({where:{...scope(a),id:req.params.sprintId}});
      if(!s)throw problem(404,'Sprint unavailable');
      if((p.data.status==='ACTIVE'&&s.status!=='PLANNED')||(p.data.status==='COMPLETED'&&s.status!=='ACTIVE'))throw problem(409,'Sprint transition not allowed');
      if(p.data.status==='ACTIVE'){
        const active=await t.projectSprint.findFirst({where:{...scope(a),status:'ACTIVE'}});
        if(active)throw problem(409,'Complete the active sprint before starting another');
      }
      let returned=0;
      if(p.data.status==='COMPLETED'){
        const unfinished=await t.task.findMany({where:{...scope(a),sprintId:s.id,deletedAt:null,status:{notIn:['COMPLETED','CANCELLED']}},select:{id:true}});
        returned=(await t.task.updateMany({where:{...scope(a),sprintId:s.id,deletedAt:null,status:{notIn:['COMPLETED','CANCELLED']}},data:{sprintId:null}})).count;
        if(unfinished.length)await t.taskHistory.createMany({data:unfinished.map(x=>({companyId:a.project.companyId,taskId:x.id,actorId:req.user.id,field:'sprintId',oldValue:s.id,newValue:null}))});
      }
      const changed=await t.projectSprint.updateMany({where:{...scope(a),id:s.id,status:s.status},data:{status:p.data.status,...(p.data.status==='COMPLETED'?{completedAt:new Date()}:{})}});
      if(changed.count!==1)throw problem(409,'Sprint changed. Refresh and retry.');
      await log(t,a,req.user,'SPRINT_TRANSITION','ProjectSprint',s.id,{from:s.status,to:p.data.status,returnedToBacklog:returned});
      return {sprintId:s.id,status:p.data.status,returnedToBacklog:returned};
    });
    return successResponse(result);
  },true));
 };
}
export default createWorkspaceRoutes();
