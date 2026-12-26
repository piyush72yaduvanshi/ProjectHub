import {z} from 'zod';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {getWorkspaceAccess,isUuid} from './access.js';
import {serializableTransaction} from './board.js';
import {createTenantAuditLog} from '../shared/tenant.helpers.js';

const timestamp=z.string().datetime({offset:true}).transform(v=>new Date(v));
export const workLogInput=z.object({taskId:z.string().uuid(),startedAt:timestamp,endedAt:timestamp,note:z.string().trim().max(500).optional()}).strict();
export const workLogDecision=z.object({action:z.enum(['APPROVE','REJECT','WITHDRAW']),expectedUpdatedAt:timestamp,note:z.string().trim().max(500).optional()}).strict();
export function validateWorkInterval(start,end,now=new Date()){
 const minutes=(end-start)/60000;
 if(!Number.isInteger(minutes)||minutes<1||minutes>720||end>now||start<new Date(now.getTime()-90*86400000))throw problem(400,'Log a whole-minute interval up to 12 hours within the past 90 days');
 return minutes;
}
const problem=(statusCode,message)=>Object.assign(new Error(message),{statusCode});
const baseScope=a=>({companyId:a.project.companyId,projectId:a.project.id});
const select={id:true,taskId:true,authorId:true,startedAt:true,endedAt:true,minutes:true,note:true,status:true,reviewNote:true,reviewedAt:true,updatedAt:true,task:{select:{id:true,title:true}},author:{select:{id:true,name:true}},reviewedBy:{select:{id:true,name:true}}};
export function workLogWhere(a,user,range){
 return {...baseScope(a),task:a.taskWhere,...(!a.canApproveWork?{authorId:user.id}:{}),...(range?{startedAt:{gte:range.from,lt:range.to}}:{})};
}
export function decisionPatch(row,a,actor,action,note,now=new Date()){
 if(row.status!=='SUBMITTED')throw problem(409,'Work log is no longer submitted');
 if(action==='WITHDRAW'){
  if(row.authorId!==actor.id)throw problem(403,'Only the author can withdraw');
  return {status:'WITHDRAWN'};
 }
 if(!a.canApproveWork||row.authorId===actor.id)throw problem(403,'An independent authorized reviewer is required');
 if(action==='REJECT'&&!note)throw problem(400,'A rejection reason is required');
 return {status:action==='APPROVE'?'APPROVED':'REJECTED',reviewedById:actor.id,reviewedAt:now,reviewNote:note||null};
}
const log=(tx,a,u,action,id,values)=>createTenantAuditLog({companyId:a.project.companyId,actorUserId:u.id,action,entityType:'TaskWorkLog',entityId:id,newValues:values},tx);
const valid=(schema,input)=>{const r=schema.safeParse(input);if(!r.success)throw problem(400,'Invalid work log payload');return r.data};
export function createWorkLogRoutes({db=prisma,access=getWorkspaceAccess}={}){
 return async function fastifyWorkLogs(app){
  const guard={preHandler:[app.authenticate]};
  const run=fn=>async(req,reply)=>{
   try{
    const a=await access(db,req.user,req.params.projectId);
    if(!a?.canReadTasks||a.scope==='overview')throw problem(404,'Work log workspace unavailable');
    return await fn(req,reply,a);
   }catch(e){
    if(['P2025','P2034','P2002'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Work log changed; refresh and retry'));
    if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('WORK_LOG_ERROR',e.message));
    req.log.error({code:e.code},'Work log operation failed');return reply.code(500).send(errorResponse('WORK_LOG_ERROR','Work log operation failed'));
   }
  };
  app.get('/:projectId/worklogs',guard,run(async(req,reply,a)=>{
   const now=new Date(),to=new Date(req.query?.to||now.toISOString()),from=new Date(req.query?.from||new Date(to.getTime()-7*86400000).toISOString());
   if(!Number.isFinite(+from)||!Number.isFinite(+to)||to<=from||to-from>31*86400000)throw problem(400,'Choose a date range of up to 31 days');
   const where=workLogWhere(a,req.user,{from,to});
   const [entries,totals,team]=await Promise.all([
    db.taskWorkLog.findMany({where,select,orderBy:[{startedAt:'desc'},{id:'desc'}],take:201}),
    db.taskWorkLog.groupBy({by:['status'],where,_sum:{minutes:true},_count:{_all:true}}),
    a.canApproveWork?db.taskWorkLog.groupBy({by:['authorId','status'],where,_sum:{minutes:true}}):[],
   ]);
   const names=team.length?await db.user.findMany({where:{companyId:a.project.companyId,id:{in:[...new Set(team.map(r=>r.authorId))]}},select:{id:true,name:true}}):[];
   const nameMap=new Map(names.map(x=>[x.id,x.name]));
   return successResponse({entries:entries.slice(0,200),limited:entries.length>200,totals,team:team.map(r=>({...r,authorName:nameMap.get(r.authorId)||'Former member'})),actorId:req.user.id,capabilities:{submit:a.canLogWork,approve:a.canApproveWork},range:{from,to}},'Work logs retrieved');
  }));
  app.post('/:projectId/worklogs',guard,run(async(req,reply,a)=>{
   if(!a.canLogWork)throw problem(403,'Work log submission not permitted');
   const p=valid(workLogInput,req.body),minutes=validateWorkInterval(p.startedAt,p.endedAt);
   const entry=await serializableTransaction(db,async tx=>{
    const live=await access(tx,req.user,req.params.projectId);
    if(!live?.canLogWork)throw problem(403,'Work log submission not permitted');
    const task=await tx.task.findFirst({where:{...live.taskWhere,id:p.taskId,status:{not:'CANCELLED'}},select:{id:true}});
    if(!task)throw problem(404,'Task unavailable');
    // Across projects in this tenant; serializable predicate protects concurrent overlaps.
    const overlap=await tx.taskWorkLog.findFirst({where:{companyId:live.project.companyId,authorId:req.user.id,status:{in:['SUBMITTED','APPROVED']},startedAt:{lt:p.endedAt},endedAt:{gt:p.startedAt}},select:{id:true}});
    if(overlap)throw problem(409,'A submitted or approved work log overlaps this interval');
    const created=await tx.taskWorkLog.create({data:{...baseScope(live),...p,authorId:req.user.id,minutes},select});
    await log(tx,live,req.user,'WORK_LOG_SUBMITTED',created.id,{taskId:created.taskId,minutes});
    return created;
   });
   return reply.code(201).send(successResponse({entry},'Work log submitted'));
  }));
  app.patch('/:projectId/worklogs/:entryId',guard,run(async(req,reply,a)=>{
   if(!isUuid(req.params.entryId))throw problem(404,'Work log unavailable');
   const p=valid(workLogDecision,req.body);
   const entry=await serializableTransaction(db,async tx=>{
    const live=await access(tx,req.user,req.params.projectId);
    if(!live?.canReadTasks||live.scope==='overview')throw problem(404,'Work log unavailable');
    const row=await tx.taskWorkLog.findFirst({where:{...workLogWhere(live,req.user),id:req.params.entryId}});
    if(!row)throw problem(404,'Work log unavailable');
    if(row.updatedAt.getTime()!==p.expectedUpdatedAt.getTime())throw problem(409,'Work log changed');
    const patch=decisionPatch(row,live,req.user,p.action,p.note);
    const changed=await tx.taskWorkLog.update({where:{id:row.id,...baseScope(live),status:'SUBMITTED',updatedAt:p.expectedUpdatedAt},data:patch,select});
    await log(tx,live,req.user,'WORK_LOG_'+changed.status,changed.id,{taskId:changed.taskId,minutes:changed.minutes});
    return changed;
   });
   return successResponse({entry},'Work log updated');
  }));
 };
}
export default createWorkLogRoutes();
