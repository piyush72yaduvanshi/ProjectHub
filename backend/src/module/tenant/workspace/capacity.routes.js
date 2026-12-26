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
  app.get('/:projectId/sprints/:sprintId/capacity',guard,run(async req=>{
   const {a,sprint}=await load(db,req);
   const where={...scope(a),sprintId:sprint.id};
   const members=await db.user.findMany({where:membersWhere(a),select:{id:true,name:true},orderBy:[{name:'asc'},{id:'asc'}],take:201});
   // Refuse misleading partial forecasts for large teams.
   if(members.length>200)throw problem(409,'Capacity planning supports up to 200 active project members');
   const ids=members.map(m=>m.id);
   const taskWhere={...a.taskWhere,sprintId:sprint.id,status:{notIn:['COMPLETED','CANCELLED']}};
   const sums={_sum:{estimatedMinutes:true},_count:{_all:true,estimatedMinutes:true}};
   const [plans,groups,other]=await Promise.all([
    db.sprintCapacity.findMany({where:{...where,userId:{in:ids}},select}),
    db.task.groupBy({by:['assignedToId'],where:{...taskWhere,assignedToId:{in:ids}},...sums}),
    db.task.aggregate({where:{...taskWhere,OR:[{assignedToId:null},{assignedToId:{notIn:ids}}]},...sums})
   ]);
   return successResponse({sprint,...capacitySummary({members,plans,groups:[...groups,{assignedToId:null,...other}]}),canEdit:canPlan(a)&&sprint.status!=='COMPLETED'});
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
