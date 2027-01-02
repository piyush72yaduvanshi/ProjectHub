import {createHash} from 'node:crypto';
import {z} from 'zod';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {getWorkspaceAccess,isUuid} from './access.js';
import {serializableTransaction} from './board.js';
import {createTenantAuditLog} from '../shared/tenant.helpers.js';

const text=(max,min=1)=>z.string().trim().min(min).max(max);
const stamp=z.string().datetime({offset:true}).transform(v=>new Date(v));
const uuid=z.string().uuid();
const count=z.number().int().min(0).max(10000000);
const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const parse=(schema,value)=>{const p=schema.safeParse(value);if(!p.success)throw problem(400,p.error.issues[0]?.message||'Invalid input');return p.data};
const scope=a=>({companyId:a.project.companyId,projectId:a.project.id});
const envInput=z.object({name:text(80,2),kind:z.enum(['DEVELOPMENT','QA','STAGING','PRODUCTION']),description:text(500).optional()}).strict();
const archiveInput=z.object({expectedUpdatedAt:stamp}).strict();
const resourceInput=z.object({title:text(160,2),kind:z.enum(['GUIDE','EXERCISE','COURSE']),content:text(8000,2)}).strict();
const qaQuery=z.object({after:uuid.optional(),environmentId:uuid.optional()}).strict();
export const automationInput=z.object({
 requestId:uuid,environmentId:uuid,suite:text(120,2),commitSha:z.string().regex(/^[0-9a-f]{40}$/),
 startedAt:stamp,finishedAt:stamp,passed:count,failed:count,skipped:count,
 coveredLines:count.nullable().optional(),totalLines:count.positive().nullable().optional()
}).strict().superRefine((v,ctx)=>{
 const issue=(message,path)=>ctx.addIssue({code:'custom',message,path:[path]});
 if(v.passed+v.failed+v.skipped===0)issue('At least one test result is required','passed');
 if(v.startedAt>v.finishedAt||v.finishedAt-v.startedAt>86400000)issue('Report duration must be between zero and 24 hours','finishedAt');
 if((v.coveredLines==null)!==(v.totalLines==null)||v.coveredLines!=null&&v.coveredLines>v.totalLines)issue('Coverage needs valid covered and total line counts','coveredLines');
});
export function normalizeAutomation(p,now=new Date()){
 if(p.finishedAt>new Date(now.getTime()+300000)||p.startedAt<new Date(now.getTime()-90*86400000))throw problem(400,'Report must be from the last 90 days and not in the future');
 const {requestId,environmentId,suite,commitSha,startedAt,finishedAt,passed,failed,skipped}=p;
 const record={requestId,environmentId,suite,commitSha,startedAt,finishedAt,passed,failed,skipped,coveredLines:p.coveredLines??null,totalLines:p.totalLines??null,result:failed?'FAILED':passed?'PASSED':'SKIPPED'};
 return {...record,payloadDigest:createHash('sha256').update(JSON.stringify(record)).digest('hex')};
}
export const readLearning=a=>!!a?.canReadTasks&&a.scope!=='overview';
export const manageLearning=a=>readLearning(a)&&a.canManageTasks&&a.can('learning.review');
const envSelect={id:true,name:true,kind:true,description:true,retired:true,createdAt:true,updatedAt:true};
export const reportSelect={source:true,id:true,environmentId:true,environment:{select:{name:true,kind:true,retired:true}},requestId:true,suite:true,commitSha:true,startedAt:true,finishedAt:true,passed:true,failed:true,skipped:true,coveredLines:true,totalLines:true,result:true,createdAt:true};
const resourceSelect={id:true,title:true,kind:true,content:true,archived:true,createdAt:true,updatedAt:true};
const audit=(tx,a,u,action,entityType,entityId,newValues)=>createTenantAuditLog({companyId:a.project.companyId,actorUserId:u.id,action,entityType,entityId,newValues},tx);
const qaRead=a=>a?.canReadQa;
const qaManage=a=>a?.canReadQa&&a.canManageQa;
export function createQualityLearningRoutes({db=prisma,access=getWorkspaceAccess,now=()=>new Date()}={}){
 return async app=>{
  const guard={preHandler:[app.authenticate]};
  const run=(can,fn)=>async(req,reply)=>{
   try{
    const a=await access(db,req.user,req.params.projectId);
    if(!a||!can(a))throw problem(404,'Project workspace unavailable');
    return await fn(req,reply,a);
   }catch(e){
    if(['P2025','P2034','P2002'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Record changed or name already exists; refresh and retry'));
    if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('WORKSPACE_ERROR',e.message));
    req.log.error({code:e.code},'Quality or learning operation failed');return reply.code(503).send(errorResponse('WORKSPACE_UNAVAILABLE','Workspace operation failed'));
   }
  };
  const write=(req,can,fn)=>serializableTransaction(db,async tx=>{
   const live=await access(tx,req.user,req.params.projectId);
   if(!can(live))throw problem(403,'Operation not permitted');
   return fn(tx,live);
  });
  app.get('/:projectId/qa-automation',guard,run(qaRead,async(req,reply,a)=>{
   const q=parse(qaQuery,req.query),where=scope(a);
   const data=await db.$transaction(async tx=>{
    const live=await access(tx,req.user,req.params.projectId);if(!qaRead(live))throw problem(404,'Project workspace unavailable');
    const environments=await tx.projectQaEnvironment.findMany({where,select:envSelect,orderBy:[{retired:'asc'},{name:'asc'}],take:101});
    if(q.environmentId&&!environments.some(e=>e.id===q.environmentId))throw problem(404,'Environment unavailable');
    const base={...where,...(q.environmentId?{environmentId:q.environmentId}:{})};
    let page={};
    if(q.after){
     const cursor=await tx.projectAutomationReport.findFirst({where:{...base,id:q.after},select:{id:true,finishedAt:true}});
     if(!cursor)throw problem(404,'Report unavailable');
     page={OR:[{finishedAt:{lt:cursor.finishedAt}},{finishedAt:cursor.finishedAt,id:{lt:cursor.id}}]};
    }
    const rows=await tx.projectAutomationReport.findMany({where:{...base,...page},select:reportSelect,orderBy:[{finishedAt:'desc'},{id:'desc'}],take:101});
    return {environments,reports:rows.slice(0,100),next:rows.length>100?rows[99].id:null,capabilities:{manage:!!qaManage(live)}};
   },{isolationLevel:'RepeatableRead'});
   return successResponse(data);
  }));
  app.post('/:projectId/qa-environments',guard,run(qaRead,async(req,reply)=>{
   const p=parse(envInput,req.body);
   const environment=await write(req,qaManage,async(tx,a)=>{
    if(await tx.projectQaEnvironment.count({where:scope(a)})>=100)throw problem(409,'Project environment inventory limit reached');
    const row=await tx.projectQaEnvironment.create({data:{...scope(a),...p,createdById:req.user.id},select:envSelect});
    await audit(tx,a,req.user,'QA_ENVIRONMENT_CREATED','ProjectQaEnvironment',row.id,{kind:row.kind});
    return row;
   });
   return reply.code(201).send(successResponse({environment}));
  }));
  app.patch('/:projectId/qa-environments/:id',guard,run(qaRead,async(req,reply)=>{
   if(!isUuid(req.params.id))throw problem(404,'Environment unavailable');
   const p=parse(archiveInput,req.body);
   const environment=await write(req,qaManage,async(tx,a)=>{
    const row=await tx.projectQaEnvironment.findFirst({where:{...scope(a),id:req.params.id}});
    if(!row)throw problem(404,'Environment unavailable');
    if(row.retired||row.updatedAt.getTime()!==p.expectedUpdatedAt.getTime())throw problem(409,'Environment changed; refresh');
    const changed=await tx.projectQaEnvironment.update({where:{...scope(a),id:row.id,retired:false,updatedAt:p.expectedUpdatedAt},data:{retired:true},select:envSelect});
    await audit(tx,a,req.user,'QA_ENVIRONMENT_RETIRED','ProjectQaEnvironment',row.id,{retired:true});
    return changed;
   });return successResponse({environment});
  }));
  app.post('/:projectId/qa-automation',guard,run(qaRead,async(req,reply)=>{
   const input=parse(automationInput,req.body);
   const p=normalizeAutomation(input,now());
   const previous=async(tx,a)=>{
    const row=await tx.projectAutomationReport.findUnique({where:{companyId_projectId_requestId:{...scope(a),requestId:p.requestId}},select:{...reportSelect,payloadDigest:true,createdById:true}});
    if(!row)return null;
    if(row.payloadDigest!==p.payloadDigest||row.createdById!==req.user.id||(row.source??'MANUAL')!=='MANUAL')throw problem(409,'Import request ID already used');
    const {payloadDigest,createdById,...report}=row;
    return {report,replayed:true};
   };
   let result;
   try{
    result=await write(req,qaManage,async(tx,a)=>{
     const replay=await previous(tx,a);if(replay)return replay;
     const environment=await tx.projectQaEnvironment.findFirst({where:{...scope(a),id:p.environmentId,retired:false},select:{id:true}});
     if(!environment)throw problem(404,'Active environment unavailable');
     const report=await tx.projectAutomationReport.create({data:{...scope(a),...p,createdById:req.user.id},select:reportSelect});
     await audit(tx,a,req.user,'QA_AUTOMATION_REPORT_IMPORTED','ProjectAutomationReport',report.id,{result:report.result,environmentId:report.environmentId});
     return {report,replayed:false};
    });
   }catch(e){
    if(e.code!=='P2002')throw e;
    result=await write(req,qaManage,async(tx,a)=>{const r=await previous(tx,a);if(!r)throw e;return r});
   }
   return reply.code(result.replayed?200:201).send(successResponse(result));
  }));
  app.get('/:projectId/learning-resources',guard,run(readLearning,async(req,reply,a)=>{
   const resources=await db.projectLearningResource.findMany({where:{...scope(a),archived:false},select:{...resourceSelect,content:false},orderBy:[{createdAt:'desc'},{id:'desc'}],take:201});
   return successResponse({resources:resources.slice(0,200),limited:resources.length>200,capabilities:{manage:!!manageLearning(a),createGoal:!!(a.canManageTasks||a.canUpdateOwnTasks)}});
  }));
  app.get('/:projectId/learning-resources/:id',guard,run(readLearning,async(req,reply,a)=>{
   if(!isUuid(req.params.id))throw problem(404,'Resource unavailable');
   const resource=await db.projectLearningResource.findFirst({where:{...scope(a),id:req.params.id,...(!manageLearning(a)?{OR:[{archived:false},{goals:{some:{learnerId:req.user.id}}}]}:{})},select:resourceSelect});
   if(!resource)throw problem(404,'Resource unavailable');
   return successResponse({resource});
  }));
  app.post('/:projectId/learning-resources',guard,run(readLearning,async(req,reply)=>{
   const p=parse(resourceInput,req.body);
   const resource=await write(req,manageLearning,async(tx,a)=>{
    if(await tx.projectLearningResource.count({where:{...scope(a),archived:false}})>=200)throw problem(409,'Archive a resource before publishing another');
    const row=await tx.projectLearningResource.create({data:{...scope(a),...p,createdById:req.user.id},select:resourceSelect});
    await audit(tx,a,req.user,'LEARNING_RESOURCE_PUBLISHED','ProjectLearningResource',row.id,{kind:row.kind});
    return row;
   });return reply.code(201).send(successResponse({resource}));
  }));
  app.patch('/:projectId/learning-resources/:id',guard,run(readLearning,async(req,reply)=>{
   if(!isUuid(req.params.id))throw problem(404,'Resource unavailable');
   const p=parse(archiveInput,req.body);
   const resource=await write(req,manageLearning,async(tx,a)=>{
    const row=await tx.projectLearningResource.findFirst({where:{...scope(a),id:req.params.id}});
    if(!row)throw problem(404,'Resource unavailable');
    if(row.archived||row.updatedAt.getTime()!==p.expectedUpdatedAt.getTime())throw problem(409,'Resource changed; refresh');
    const changed=await tx.projectLearningResource.update({where:{...scope(a),id:row.id,archived:false,updatedAt:p.expectedUpdatedAt},data:{archived:true},select:resourceSelect});
    await audit(tx,a,req.user,'LEARNING_RESOURCE_ARCHIVED','ProjectLearningResource',row.id,{archived:true});
    return changed;
   });return successResponse({resource});
  }));
 };
}
export default createQualityLearningRoutes();
