import {proposeAllocation,allocationDigest} from './resource-allocation.js';
import {workPatternInput,forecastCalendar} from './calendar-capacity.js';
import {z} from 'zod';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {getWorkspaceAccess,isUuid} from './access.js';
import {serializableTransaction} from './board.js';
import {createTenantAuditLog} from '../shared/tenant.helpers.js';

const stamp=z.string().datetime({offset:true}).transform(v=>new Date(v));
export const capacityInput=z.object({userId:z.string().uuid(),availableMinutes:z.number().int().min(0).max(43200),expectedUpdatedAt:stamp.nullable()}).strict();
const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const scope=a=>({companyId:a.project.companyId,projectId:a.project.id});
const sprintSelect={id:true,name:true,status:true,startsAt:true,endsAt:true};
const membersWhere=a=>({companyId:a.project.companyId,status:'ACTIVE',deletedAt:null,OR:[{id:a.project.ownerId},{projectMemberships:{some:{...scope(a),isActive:true,leftAt:null}}}]});
const select={id:true,userId:true,availableMinutes:true,updatedAt:true};
export const canPlan=a=>!!(a?.canPlanCapacity&&a.canManageTasks);
export function capacitySummary({members,plans,groups}){
 const plan=new Map(plans.map(p=>[p.userId,p])),rows=new Map();
 for(const m of members)rows.set(m.id,{userId:m.id,name:m.name,availableMinutes:plan.get(m.id)?.availableMinutes??null,updatedAt:plan.get(m.id)?.updatedAt??null,estimatedMinutes:0,taskCount:0,unestimatedCount:0});
 const unallocated={estimatedMinutes:0,taskCount:0,unestimatedCount:0};
 for(const g of groups){
  const row=rows.get(g.assignedToId)||unallocated;
  row.estimatedMinutes+=g._sum.estimatedMinutes||0;
  row.taskCount+=g._count._all;
  row.unestimatedCount+=g._count._all-g._count.estimatedMinutes;
 }
 const result=[...rows.values()].map(r=>({...r,remainingMinutes:r.availableMinutes==null?null:r.availableMinutes-r.estimatedMinutes,overCapacity:r.availableMinutes!=null&&r.estimatedMinutes>r.availableMinutes}));
 return {members:result,unallocated};
}
// Bounded, explicit selection. This aggregates whole overlapping sprint plans,
// not an invented company-wide availability budget.
export const portfolioInput=z.object({projectIds:z.array(z.string().uuid()).min(1).max(8).refine(ids=>new Set(ids).size===ids.length),startsAt:stamp,endsAt:stamp}).strict().refine(v=>+v.endsAt>+v.startsAt&&+v.endsAt-+v.startsAt<=93*86400000);
export function summarizePortfolio(sprints){
 const rows=new Map();
 for(const s of sprints)for(const m of s.members){
  if(!m.taskCount&&m.availableMinutes==null)continue;
  const row=rows.get(m.userId)||{userId:m.userId,name:m.name,estimatedMinutes:0,plannedMinutes:0,missingPlans:0,unestimatedCount:0,allocations:[]};
  row.estimatedMinutes+=m.estimatedMinutes;row.plannedMinutes+=m.availableMinutes??0;row.missingPlans+=Number(m.availableMinutes==null);row.unestimatedCount+=m.unestimatedCount;
  row.allocations.push({projectId:s.projectId,projectName:s.projectName,sprintId:s.sprint.id,sprintName:s.sprint.name,startsAt:s.sprint.startsAt,endsAt:s.sprint.endsAt,estimatedMinutes:m.estimatedMinutes,availableMinutes:m.availableMinutes,overCapacity:m.overCapacity,unestimatedCount:m.unestimatedCount});
  rows.set(m.userId,row);
 }
 return [...rows.values()].map(row=>({...row,overlappingProjects:row.allocations.some((a,i)=>row.allocations.slice(i+1).some(b=>a.projectId!==b.projectId&&+new Date(a.startsAt)<+new Date(b.endsAt)&&+new Date(b.startsAt)<+new Date(a.endsAt))),overAllocatedSprint:row.allocations.some(a=>a.overCapacity)})).sort((a,b)=>Number(b.overlappingProjects)-Number(a.overlappingProjects)||a.name.localeCompare(b.name)||a.userId.localeCompare(b.userId));
}
async function loadSprintCapacity(db,a,sprint){
 const where={...scope(a),sprintId:sprint.id};
 const members=await db.user.findMany({where:membersWhere(a),select:{id:true,name:true},orderBy:[{name:'asc'},{id:'asc'}],take:201});
 if(members.length>200)throw problem(409,'Capacity planning supports up to 200 active project members');
 const ids=members.map(m=>m.id);
 const taskWhere={...a.taskWhere,sprintId:sprint.id,status:{notIn:['COMPLETED','CANCELLED']}};
 const sums={_sum:{estimatedMinutes:true},_count:{_all:true,estimatedMinutes:true}};
 const [plans,groups,other]=await Promise.all([
  db.sprintCapacity.findMany({where:{...where,userId:{in:ids}},select}),
  db.task.groupBy({by:['assignedToId'],where:{...taskWhere,assignedToId:{in:ids}},...sums}),
  db.task.aggregate({where:{...taskWhere,OR:[{assignedToId:null},{assignedToId:{notIn:ids}}]},...sums})
 ]);
 return capacitySummary({members,plans,groups:[...groups,{assignedToId:null,...other}]});
}
// The calendar is tenant-wide for busy-time aggregation only; approved leave is
// separately persisted and cannot be edited through ordinary calendar events.
async function busyIntervals(tx,a,ids,startsAt,endsAt){
 const where={companyId:a.project.companyId,startAt:{lt:endsAt},endAt:{gt:startsAt}};
 const [events,leave]=await Promise.all([
  tx.calendarEvent.findMany({where:{...where,isCancelled:false,eventType:{not:'TASK_DEADLINE'},OR:[{ownerId:{in:ids}},{participants:{some:{userId:{in:ids},status:'ACCEPTED'}}}]},select:{ownerId:true,startAt:true,endAt:true,participants:{where:{userId:{in:ids},status:'ACCEPTED'},select:{userId:true,status:true}}},take:5001}),
  tx.projectLeaveRequest.findMany({where:{...where,userId:{in:ids},status:'APPROVED'},select:{userId:true,startAt:true,endAt:true},take:5001})
 ]);
 if(events.length+leave.length>5000)throw problem(409,'Too many busy intervals; narrow the sprint');
 return [...events,...leave.map(v=>({ownerId:v.userId,startAt:v.startAt,endAt:v.endAt,participants:[]}))];
}
const allocationInput=z.object({pattern:workPatternInput,memberIds:z.array(z.string().uuid()).min(1).max(20).refine(v=>new Set(v).size===v.length),digest:z.string().regex(/^[a-f0-9]{64}$/).optional(),asOf:stamp.optional()}).strict();
export function assertCapacityVersion(row,expected){
 if(row?(expected==null||+row.updatedAt!==+expected):expected!=null)throw problem(409,'Capacity changed; refresh before saving');
}
export function createCapacityRoutes({db=prisma,access=getWorkspaceAccess}={}){
 return async app=>{
  const guard={preHandler:[app.authenticate]};
  const load=async(tx,req)=>{
   const a=await access(tx,req.user,req.params.projectId);
   if(!a?.canPlanCapacity||!isUuid(req.params.sprintId))throw problem(404,'Capacity workspace unavailable');
   const sprint=await tx.projectSprint.findFirst({where:{...scope(a),id:req.params.sprintId},select:sprintSelect});
   if(!sprint)throw problem(404,'Sprint unavailable');
   return {a,sprint};
  };
  const run=fn=>async(req,reply)=>{
   try{return await fn(req,reply)}catch(e){
    if(['P2002','P2025','P2034'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Capacity changed; refresh'));
    if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('CAPACITY_ERROR',e.message));
    req.log.error({code:e.code},'Capacity operation failed');return reply.code(503).send(errorResponse('CAPACITY_ERROR','Capacity unavailable'));
   }
  };
  app.post('/portfolio-capacity',guard,run(async req=>{
   const parsed=portfolioInput.safeParse(req.body);if(!parsed.success)throw problem(400,'Select 1–8 distinct projects and a range of up to 93 days');
   const p=parsed.data;if(!req.user?.companyId||req.user.scope==='PLATFORM')throw problem(403,'Tenant user required');
   return db.$transaction(async tx=>{
    const policies=[];
    // Check every selected project before accessing any sprint/work data.
    for(const id of p.projectIds){
     const a=await access(tx,req.user,id);
     if(!a?.canPlanCapacity||a.project.companyId!==req.user.companyId||!a.writable)throw problem(404,'Selected capacity workspace unavailable');
     policies.push(a);
    }
    const selected=await tx.projectSprint.findMany({where:{companyId:req.user.companyId,projectId:{in:p.projectIds},status:{in:['PLANNED','ACTIVE']},startsAt:{lt:p.endsAt},endsAt:{gt:p.startsAt}},select:{...sprintSelect,projectId:true},orderBy:[{startsAt:'asc'},{id:'asc'}],take:17});
    if(selected.length>16)throw problem(409,'Narrow the selection to at most 16 overlapping sprints');
    const sprints=[];
    for(const sprint of selected){
     const a=policies.find(x=>x.project.id===sprint.projectId);
     if(!a)throw problem(404,'Selected capacity workspace unavailable');
     sprints.push({projectId:a.project.id,projectName:a.project.name,sprint,...await loadSprintCapacity(tx,a,sprint)});
    }
    return successResponse({sprints:sprints.map(({members,...s})=>({...s,memberCount:members.length})),members:summarizePortfolio(sprints)});
   },{isolationLevel:'RepeatableRead',timeout:15000});
  }));
  app.get('/:projectId/sprints/:sprintId/capacity',guard,run(async req=>{
   const {a,sprint}=await load(db,req);
   return successResponse({sprint,...await loadSprintCapacity(db,a,sprint),canEdit:canPlan(a)&&sprint.status!=='COMPLETED'});
  }));
  app.post('/:projectId/sprints/:sprintId/calendar-forecast',guard,run(async(req)=>{
   const p=workPatternInput.safeParse(req.body);if(!p.success)throw problem(400,'Valid fixed-offset work pattern required');
   return db.$transaction(async tx=>{
    const {a,sprint}=await load(tx,req);
    if(!a.writable||sprint.status==='COMPLETED')throw problem(409,'Sprint is not open for planning');
    if(!sprint.startsAt||!sprint.endsAt||+sprint.endsAt-+sprint.startsAt>93*86400000)throw problem(400,'Select a dated sprint of up to 93 days');
    const summary=await loadSprintCapacity(tx,a,sprint);
    const ids=summary.members.map(m=>m.userId);
    // Only busy intervals for authorized active members; private calendar details are never selected.
    const events=await busyIntervals(tx,a,ids,sprint.startsAt,sprint.endsAt);
    const values=new Map(forecastCalendar({startsAt:sprint.startsAt,endsAt:sprint.endsAt,pattern:p.data,memberIds:ids,events}).map(r=>[r.userId,r]));
    return successResponse({sprint,pattern:p.data,members:summary.members.map(m=>{const c=values.get(m.userId);return {...c,name:m.name,estimatedMinutes:m.estimatedMinutes,unestimatedCount:m.unestimatedCount,remainingMinutes:c.availableMinutes-m.estimatedMinutes}}),unallocated:summary.unallocated});
   },{isolationLevel:'RepeatableRead',timeout:15000});
  }));
  for(const [action,apply] of [['preview',false],['apply',true]])app.post('/:projectId/sprints/:sprintId/allocate/'+action,guard,run(async req=>{
   const parsed=allocationInput.safeParse(req.body);
   if(!parsed.success||apply!==Boolean(parsed.data.digest)||apply!==Boolean(parsed.data.asOf))throw problem(400,'Select work pattern and up to 20 members; apply requires preview digest');
   const p=parsed.data;
   const operation=async tx=>{
    const {a,sprint}=await load(tx,req);
    if(!canPlan(a))throw problem(403,'Capacity allocation permission required');
    if(!a.writable||!['PLANNED','ACTIVE'].includes(sprint.status)||+sprint.endsAt<=Date.now())throw problem(409,'Select an open, non-expired sprint');
    // Freeze the preview time for at most five minutes and revalidate all data.
    const asOf=p.asOf||new Date(Math.ceil(Date.now()/60000)*60000);
    if(+asOf<Date.now()-300000||+asOf>Date.now()+60000)throw problem(409,'Allocation preview expired');
    const startsAt=new Date(Math.max(+sprint.startsAt,+asOf));
    if(+startsAt>=+sprint.endsAt)throw problem(409,'Sprint has no remaining time');
    const summary=await loadSprintCapacity(tx,a,sprint),ids=[...p.memberIds].sort();
    const members=summary.members.filter(m=>ids.includes(m.userId));
    if(members.length!==ids.length)throw problem(409,'Selected member unavailable');
    for(const m of members){
     const grant=await access(tx,{id:m.userId,companyId:a.project.companyId,scope:'TENANT'},a.project.id);
     if(!grant?.canReadTasks||(!grant.canManageTasks&&!grant.canUpdateOwnTasks))throw problem(409,'Selected member cannot update project tasks');
    }
    const events=await busyIntervals(tx,a,ids,startsAt,sprint.endsAt);
    const forecast=new Map(forecastCalendar({startsAt,endsAt:sprint.endsAt,pattern:p.pattern,memberIds:ids,events}).map(v=>[v.userId,v]));
    // Other overlapping sprint demand is conservatively subtracted in aggregate.
    // No other project IDs, task titles or permissions are returned.
    const other=await tx.task.groupBy({by:['assignedToId'],where:{companyId:a.project.companyId,project:{deletedAt:null},assignedToId:{in:ids},deletedAt:null,status:{notIn:['COMPLETED','CANCELLED']},sprintId:{not:sprint.id},sprint:{status:{in:['ACTIVE','PLANNED']},startsAt:{lt:sprint.endsAt},endsAt:{gt:startsAt}}},_sum:{estimatedMinutes:true},_count:{_all:true,estimatedMinutes:true}});
    const demand=new Map(other.map(v=>[v.assignedToId,v]));
    const budgets=members.map(m=>({...forecast.get(m.userId),name:m.name,plannedMinutes:m.availableMinutes,estimatedMinutes:m.estimatedMinutes+(demand.get(m.userId)?._sum.estimatedMinutes||0),unestimatedCount:m.unestimatedCount+(demand.get(m.userId)?demand.get(m.userId)._count._all-demand.get(m.userId)._count.estimatedMinutes:0)}));
    const tasks=await tx.task.findMany({where:{...a.taskWhere,sprintId:sprint.id,assignedToId:null,status:'TODO'},select:{id:true,title:true,estimatedMinutes:true,priority:true,dueDate:true,updatedAt:true},orderBy:{id:'asc'},take:101});
    if(tasks.length>100)throw problem(409,'Allocation supports up to 100 unassigned to-do tasks');
    const result=proposeAllocation(budgets,tasks),digest=allocationDigest({...scope(a),sprintId:sprint.id,actorId:req.user.id,asOf,startsAt},p.pattern,budgets,tasks,result);
    if(!apply)return successResponse({...result,digest,asOf,generatedAt:startsAt,applied:0});
    if(digest!==p.digest)throw problem(409,'Capacity or task data changed; generate a fresh preview');
    for(const assignment of result.assignments){
     const updated=await tx.task.updateMany({where:{...a.taskWhere,sprintId:sprint.id,id:assignment.taskId,assignedToId:null,status:'TODO',updatedAt:new Date(assignment.expectedUpdatedAt)},data:{assignedToId:assignment.userId}});
     if(updated.count!==1)throw problem(409,'Task changed; generate a fresh preview');
     await tx.taskHistory.create({data:{companyId:a.project.companyId,taskId:assignment.taskId,actorId:req.user.id,field:'assignedToId',newValue:assignment.userId}});
     await createTenantAuditLog({companyId:a.project.companyId,actorUserId:req.user.id,action:'SPRINT_TASK_ALLOCATED',entityType:'Task',entityId:assignment.taskId,newValues:{sprintId:sprint.id,assignedToId:assignment.userId}},tx);
    }
    return successResponse({...result,digest,applied:result.assignments.length});
   };
   return apply?serializableTransaction(db,operation):db.$transaction(operation,{isolationLevel:'RepeatableRead',timeout:15000});
  }));
  app.put('/:projectId/sprints/:sprintId/capacity',guard,run(async(req,reply)=>{
   const parsed=capacityInput.safeParse(req.body);if(!parsed.success)throw problem(400,'Invalid capacity input');
   const p=parsed.data;
   const row=await serializableTransaction(db,async tx=>{
    const {a,sprint}=await load(tx,req);
    if(!canPlan(a))throw problem(403,'Capacity management not permitted');
    if(sprint.status==='COMPLETED')throw problem(409,'Completed sprint capacity is locked');
    if(!await tx.user.findFirst({where:{...membersWhere(a),id:p.userId},select:{id:true}}))throw problem(400,'Active project member required');
    const where={...scope(a),sprintId:sprint.id,userId:p.userId};
    const current=await tx.sprintCapacity.findFirst({where,select});
    assertCapacityVersion(current,p.expectedUpdatedAt);
    const result=current?await tx.sprintCapacity.update({where:{id:current.id,...where,updatedAt:p.expectedUpdatedAt},data:{availableMinutes:p.availableMinutes},select}):await tx.sprintCapacity.create({data:{...where,availableMinutes:p.availableMinutes},select});
    await createTenantAuditLog({companyId:a.project.companyId,actorUserId:req.user.id,action:'SPRINT_CAPACITY_SET',entityType:'SprintCapacity',entityId:result.id,newValues:{sprintId:sprint.id,userId:p.userId,availableMinutes:p.availableMinutes}},tx);
    return result;
   });
   return reply.send(successResponse({capacity:row}));
  }));
 };
}
export default createCapacityRoutes();
