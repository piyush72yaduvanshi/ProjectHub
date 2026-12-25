import { prisma } from '../../../config/prisma.js';
import { createTenantAuditLog } from '../shared/tenant.helpers.js';
import { successResponse,errorResponse } from '../../../utils/response.js';
import { getWorkspaceAccess,publicCapabilities,isUuid } from './access.js';
import { boardMetrics,canTransition,createTaskInput,updateTaskInput,sprintInput,sprintStatusInput,serializableTransaction } from './board.js';
const selectTask={id:true,title:true,description:true,status:true,priority:true,sprintId:true,storyPoints:true,assignedToId:true,dueDate:true,completedAt:true,updatedAt:true,assignedTo:{select:{id:true,name:true,companyId:true}}};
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
  const tx=fn=>serializableTransaction(db,fn);
  fastify.get('/',guard,async(req,reply)=>{
    const user=req.user, companyId=user?.companyId;
    if(!companyId||user.scope==='PLATFORM')return deny(reply,403,'FORBIDDEN','Tenant user required');
    const {after,search=''}=req.query||{};
    if((after&&!isUuid(after))||typeof search!=='string'||search.length>100)return deny(reply,400,'VALIDATION','Invalid project filters');
    try{
      const rows=await db.userRole.findMany({where:{companyId,userId:user.id,role:{companyId,isActive:true}},select:{role:{select:{id:true,name:true,slug:true,isSystem:true,permissions:{select:{permission:{select:{code:true}}}}}}}});
      const roles=rows.map(r=>r.role),isAdmin=roles.some(r=>r.isSystem&&['company-admin','admin'].includes(r.slug));
      const allowed=new Set(roles.flatMap(r=>r.permissions.map(p=>p.permission.code)));
      if(!isAdmin&&!allowed.has('projects.read'))return deny(reply,403,'FORBIDDEN','Project read permission required');
      const current=new Date(),activeAssignment={companyId,userId:user.id,isActive:true,AND:[{OR:[{startDate:null},{startDate:{lte:current}}]},{OR:[{endDate:null},{endDate:{gte:current}}]}]};
      const projectWhere={companyId,deletedAt:null,permissions:{none:{companyId,userId:user.id,effect:'DENY',permission:{code:'projects.read'}}},AND:[
       ...(!isAdmin?[{OR:[{ownerId:user.id},{members:{some:{companyId,userId:user.id,isActive:true,leftAt:null}}},{assignments:{some:activeAssignment}}]}]:[]),
       ...(search.trim()?[{OR:[{name:{contains:search.trim(),mode:'insensitive'}},{code:{contains:search.trim(),mode:'insensitive'}}]}]:[]),
       ...(after?[{id:{gt:after}}]:[])
      ]};
      const projects=await db.project.findMany({where:projectWhere,orderBy:{id:'asc'},take:51,select:{id:true,name:true,code:true,status:true,stage:true,targetEndDate:true}});
      return successResponse({projects:projects.slice(0,50),nextCursor:projects.length>50?projects[49].id:null,roles:roles.map(r=>r.name),capabilities:{admin:isAdmin,permissions:[...allowed]}});
    }catch(e){req.log.error({code:e.code},'Role workspace directory failed');return deny(reply,500,'WORKSPACE_ERROR','Workspace directory unavailable')}
  });
  fastify.get('/:projectId',guard,run(async(req,reply,a)=>{
    const [tasks,sprints,members]=await Promise.all([
     a.canReadTasks?db.task.findMany({where:a.taskWhere,select:selectTask,orderBy:[{updatedAt:'desc'},{id:'asc'}],take:501}):[],
     a.canReadTasks&&a.scope==='project'?db.projectSprint.findMany({where:scope(a),orderBy:{createdAt:'desc'},take:100}):[],
     a.canManageTasks?db.user.findMany({where:{companyId:a.project.companyId,status:'ACTIVE',deletedAt:null,OR:[{id:a.project.ownerId},{projectMemberships:{some:{...scope(a),isActive:true,leftAt:null}}}]},select:{id:true,name:true},orderBy:{name:'asc'},take:100}):[],
    ]);
    const visible=tasks.slice(0,500);
    const {ownerId,companyId,...project}=a.project;
    return successResponse({project,capabilities:publicCapabilities(a),tasks:visible.map(t=>safeTask(t,a.project.companyId)),sprints,members,metrics:boardMetrics(visible),sampled:tasks.length>500});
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
      const old=await t.task.findFirst({where:{...a.taskWhere,id:req.params.taskId},select:{id:true,status:true,sprintId:true,priority:true,storyPoints:true,updatedAt:true}});
      if(!old)throw problem(404,'Task unavailable');
      if(old.updatedAt.getTime()!==expectedUpdatedAt.getTime())throw problem(409,'Task changed. Refresh and retry.');
      if(change.status&&!canTransition(old.status,change.status))throw problem(409,'Invalid status transition');
      if(old.sprintId)await openSprint(t,a,old.sprintId);
      if(change.sprintId)await openSprint(t,a,change.sprintId);
      const data={...change,...(change.status&&change.status!==old.status?{completedAt:change.status==='COMPLETED'?new Date():null}:{})};
      const updated=await t.task.updateMany({where:{...a.taskWhere,id:old.id,updatedAt:expectedUpdatedAt},data});
      if(updated.count!==1)throw problem(409,'Task changed. Refresh and retry.');
      for(const [field,val] of Object.entries(change))if(old[field]!==val)await t.taskHistory.create({data:{companyId:a.project.companyId,taskId:old.id,actorId:req.user.id,field,oldValue:old[field]==null?null:String(old[field]),newValue:val==null?null:String(val)}});
      await log(t,a,req.user,'WORKSPACE_TASK_UPDATED','Task',old.id,change);
      return t.task.findFirst({where:{...a.taskWhere,id:old.id},select:selectTask});
    });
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
