import {z} from 'zod';
import {prisma} from '../../../config/prisma.js';
import {getWorkspaceAccess,isUuid} from './access.js';
import {serializableTransaction} from './board.js';
import {canPlan} from './capacity.routes.js';
import {createTenantAuditLog} from '../shared/tenant.helpers.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const stamp=z.string().datetime({offset:true}).transform(v=>new Date(v));
export const leaveInput=z.object({requestId:z.string().uuid(),startAt:stamp,endAt:stamp}).strict().refine(v=>+v.endAt>+v.startAt&&+v.endAt-+v.startAt<=31*86400000);
export const leaveDecision=z.object({action:z.enum(['APPROVED','REJECTED','CANCELLED']),expectedUpdatedAt:stamp}).strict();
const scope=a=>({companyId:a.project.companyId,projectId:a.project.id});
const fields={id:true,userId:true,user:{select:{name:true,companyId:true}},startAt:true,endAt:true,status:true,updatedAt:true,decidedAt:true};
const safeLeave=(row,companyId)=>{if(!row)return row;const {user,...rest}=row;return {...rest,user:user?.companyId===companyId?{name:user.name}:null}};
async function membership(tx,a,userId){
 return tx.user.findFirst({where:{id:userId,companyId:a.project.companyId,status:'ACTIVE',deletedAt:null,OR:[{id:a.project.ownerId},{projectMemberships:{some:{...scope(a),isActive:true,leftAt:null}}}]},select:{id:true}});
}
const audit=(tx,a,user,action,id,newValues)=>createTenantAuditLog({companyId:a.project.companyId,actorUserId:user.id,action,entityType:'ProjectLeaveRequest',entityId:id,newValues},tx);
export async function applyLeaveDecision(tx,a,actor,id,p,now=new Date()){
 const row=await tx.projectLeaveRequest.findFirst({where:{...scope(a),id},select:{id:true,userId:true,status:true,startAt:true,endAt:true,updatedAt:true}});
 if(!row)throw problem(404,'Leave request unavailable');
 const self=row.userId===actor.id;
 // Withdraw only a pending personal request; an approved interval is changed by a separate manager.
 if(p.action==='CANCELLED'){
  if(self&&row.status==='PENDING'){/* personal withdrawal */}
  else if(!self&&canPlan(a)&&row.status==='APPROVED'&&+row.startAt>+now){/* independent cancellation */}
  else throw problem(403,'Leave cancellation not permitted');
 }else if(self||!canPlan(a))throw problem(403,'Independent capacity manager approval required');
 if(+row.updatedAt!==+p.expectedUpdatedAt)throw problem(409,'Leave request changed; refresh');
 if(p.action!=='CANCELLED'&&row.status!=='PENDING')throw problem(409,'Leave request is no longer pending');
 if(p.action==='APPROVED'){
  if(+row.startAt<=+now||!await membership(tx,a,row.userId))throw problem(409,'Requester is inactive or leave already started');
  const overlapping=await tx.projectLeaveRequest.findFirst({where:{companyId:a.project.companyId,userId:row.userId,id:{not:row.id},status:'APPROVED',startAt:{lt:row.endAt},endAt:{gt:row.startAt}},select:{id:true}});
  if(overlapping)throw problem(409,'Approved leave overlaps another interval');
 }
 const changed=await tx.projectLeaveRequest.updateMany({where:{...scope(a),id:row.id,status:row.status,updatedAt:p.expectedUpdatedAt},data:{status:p.action,decidedById:actor.id,decidedAt:now}});
 if(changed.count!==1)throw problem(409,'Leave request changed; refresh');
 await audit(tx,a,actor,'LEAVE_'+p.action,row.id,{status:p.action});
 return safeLeave(await tx.projectLeaveRequest.findFirst({where:{...scope(a),id:row.id},select:fields}),a.project.companyId);
}
export function createLeaveRoutes({db=prisma,access=getWorkspaceAccess,now=()=>new Date()}={}){
 return async app=>{
  const guard={preHandler:[app.authenticate]};
  const load=async(tx,req)=>{
   const a=await access(tx,req.user,req.params.projectId);
   if(!a?.canReadTasks||(!canPlan(a)&&!await membership(tx,a,req.user.id)))throw problem(404,'Leave workspace unavailable');
   return a;
  };
  const execute=fn=>async(req,reply)=>{try{return await fn(req,reply)}catch(e){
   if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('LEAVE_ERROR',e.message));
   if(['P2002','P2034','P2025'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Leave changed; refresh'));
   req.log.warn({code:e.code},'Leave operation unavailable');return reply.code(503).send(errorResponse('LEAVE_ERROR','Leave operation unavailable'));
  }};
  app.get('/:projectId/leave',guard,execute(async req=>db.$transaction(async tx=>{
   const a=await load(tx,req),manager=canPlan(a);
   const rows=await tx.projectLeaveRequest.findMany({where:{...scope(a),...(!manager?{userId:req.user.id}:{})},select:fields,orderBy:[{createdAt:'desc'},{id:'asc'}],take:101});
   return successResponse({requests:rows.slice(0,100).map(row=>safeLeave(row,a.project.companyId)),limited:rows.length>100,actorId:req.user.id,canReview:manager,canRequest:a.writable&&Boolean(await membership(tx,a,req.user.id))});
  },{isolationLevel:'RepeatableRead'})));
  app.post('/:projectId/leave',guard,execute(async(req,reply)=>{
   const p=leaveInput.safeParse(req.body);if(!p.success)throw problem(400,'Valid leave interval up to 31 days required');
   const row=await serializableTransaction(db,async tx=>{
    const a=await load(tx,req),v=p.data;
    if(!a.writable||!await membership(tx,a,req.user.id))throw problem(403,'Active project membership required');
    const old=await tx.projectLeaveRequest.findUnique({where:{companyId_userId_requestId:{companyId:a.project.companyId,userId:req.user.id,requestId:v.requestId}},select:{...fields,projectId:true}});
    if(old){if(old.projectId!==a.project.id||+old.startAt!==+v.startAt||+old.endAt!==+v.endAt)throw problem(409,'Request ID already used');const {projectId,...safe}=old;return {request:safeLeave(safe,a.project.companyId),replayed:true}}
    const t=now();if(+v.startAt<=+t||+v.startAt>+t+366*86400000)throw problem(400,'Choose a future leave date within one year');
    const overlap=await tx.projectLeaveRequest.findFirst({where:{companyId:a.project.companyId,userId:req.user.id,status:{in:['PENDING','APPROVED']},startAt:{lt:v.endAt},endAt:{gt:v.startAt}},select:{id:true}});
    if(overlap)throw problem(409,'Leave overlaps an existing pending or approved interval');
    const created=await tx.projectLeaveRequest.create({data:{...scope(a),userId:req.user.id,...v},select:fields});
    await audit(tx,a,req.user,'LEAVE_REQUESTED',created.id,{status:'PENDING'});
    return {request:safeLeave(created,a.project.companyId),replayed:false};
   });
   return reply.code(row.replayed?200:201).send(successResponse(row));
  }));
  app.patch('/:projectId/leave/:leaveId',guard,execute(async(req,reply)=>{
   const p=leaveDecision.safeParse(req.body);if(!p.success||!isUuid(req.params.leaveId))throw problem(400,'Valid decision and version required');
   const result=await serializableTransaction(db,async tx=>{
    const a=await load(tx,req);
    if(!a.writable)throw problem(409,'Project is not open');
    return applyLeaveDecision(tx,a,req.user,req.params.leaveId,p.data,now());
   });
   return reply.send(successResponse({request:result}));
  }));
 };
}
export default createLeaveRoutes();
