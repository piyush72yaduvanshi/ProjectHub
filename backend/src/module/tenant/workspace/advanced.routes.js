import {z} from 'zod';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {getWorkspaceAccess,isUuid} from './access.js';
import {serializableTransaction} from './board.js';
import {createTenantAuditLog} from '../shared/tenant.helpers.js';

const stamp=z.string().datetime({offset:true}).transform(v=>new Date(v));
const text=(max,min=1)=>z.string().trim().min(min).max(max);
const goalInput=z.object({title:text(160,2),objective:text(2000),learnerId:z.string().uuid().optional(),dueAt:stamp.optional(),resourceId:z.string().uuid().optional()}).strict();
const goalAction=z.object({action:z.enum(['SUBMIT','COMPLETE','REQUEST_CHANGES']),expectedUpdatedAt:stamp,note:text(2000)}).strict();
export const tokenInput=z.object({name:z.string().trim().regex(/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/).max(96),kind:z.enum(['COLOR','SPACING','RADIUS','FONT_FAMILY','FONT_SIZE']),value:text(120),description:text(500).optional()}).strict().superRefine((v,ctx)=>{
 const valid=v.kind==='COLOR'?/^#[0-9a-f]{6}$/i.test(v.value):v.kind==='FONT_FAMILY'?/^[A-Za-z][A-Za-z0-9 -]{0,59}$/.test(v.value):/^(?:0|[1-9][0-9]{0,2})px$/.test(v.value)&&(v.kind!=='FONT_SIZE'||parseInt(v.value)>=8&&parseInt(v.value)<=128);
 if(!valid)ctx.addIssue({code:'custom',path:['value'],message:'Invalid value for design token type'});
});
const tokenAction=z.object({action:z.enum(['APPROVE','REJECT']),expectedUpdatedAt:stamp,note:text(500).optional()}).strict();
const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const parse=(schema,value)=>{const r=schema.safeParse(value);if(!r.success)throw problem(400,'Invalid input');return r.data};
const scope=a=>({companyId:a.project.companyId,projectId:a.project.id});
const learn=a=>a?.canManageTasks||a?.canUpdateOwnTasks;
const review=a=>a?.canManageTasks&&a.can('learning.review');
const learningWhere=(a,u)=>({...scope(a),...(!review(a)?{learnerId:u.id}:{})});
const goalSelect={id:true,resourceId:true,resource:{select:{title:true}},title:true,objective:true,evidence:true,feedback:true,dueAt:true,status:true,learnerId:true,reviewerId:true,updatedAt:true,learner:{select:{id:true,name:true}},reviewer:{select:{id:true,name:true}}};
const tokenSelect={id:true,name:true,kind:true,value:true,description:true,version:true,status:true,createdById:true,reviewerId:true,feedback:true,updatedAt:true};
const audit=(tx,a,u,action,entityType,entityId,newValues)=>createTenantAuditLog({companyId:a.project.companyId,actorUserId:u.id,action,entityType,entityId,newValues},tx);
export function learningPatch(row,a,user,p){
 if(row.updatedAt.getTime()!==p.expectedUpdatedAt.getTime())throw problem(409,'Learning goal changed; refresh');
 if(p.action==='SUBMIT'){
  if(!learn(a)||row.learnerId!==user.id)throw problem(403,'Only the learner may submit');
  if(!['OPEN','CHANGES_REQUESTED'].includes(row.status))throw problem(409,'Goal cannot be submitted in its current state');
  return {status:'SUBMITTED',evidence:p.note,feedback:null,reviewerId:null};
 }
 if(!review(a)||row.learnerId===user.id)throw problem(403,'Independent mentor review required');
 if(row.status!=='SUBMITTED')throw problem(409,'Goal is not submitted');
 return {status:p.action==='COMPLETE'?'COMPLETED':'CHANGES_REQUESTED',feedback:p.note,reviewerId:user.id};
}
export function designDecision(row,a,user,p){
 if(!a.canApproveDesigns||row.createdById===user.id)throw problem(403,'Independent design approval required');
 if(row.updatedAt.getTime()!==p.expectedUpdatedAt.getTime()||row.status!=='IN_REVIEW')throw problem(409,'Design version changed; refresh');
 if(p.action==='REJECT'&&!p.note)throw problem(400,'Rejection reason required');
 return {status:p.action==='APPROVE'?'APPROVED':'REJECTED',reviewerId:user.id,feedback:p.note||null};
}
export function createAdvancedRoutes({db=prisma,access=getWorkspaceAccess}={}){
 return async app=>{
  const guard={preHandler:[app.authenticate]};
  const run=(can,fn)=>async(req,reply)=>{
   try{
    const a=await access(db,req.user,req.params.projectId);
    if(!a||!can(a))throw problem(404,'Project workspace unavailable');
    return await fn(req,reply,a);
   }catch(e){
    if(['P2025','P2034','P2002'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Record changed; refresh and retry'));
    if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('WORKSPACE_ERROR',e.message));
    req.log.error({code:e.code},'Advanced workspace operation failed');return reply.code(503).send(errorResponse('WORKSPACE_UNAVAILABLE','Workspace operation failed'));
   }
  };
  const readLearning=a=>a?.canReadTasks&&a.scope!=='overview';
  const readDesign=a=>a?.canReadDesigns;
  app.get('/:projectId/learning',guard,run(readLearning,async(req,reply,a)=>{
   const goals=await db.projectLearningGoal.findMany({where:learningWhere(a,req.user),select:goalSelect,orderBy:[{updatedAt:'desc'},{id:'desc'}],take:201});
   return successResponse({goals:goals.slice(0,200),limited:goals.length>200,actorId:req.user.id,capabilities:{create:!!learn(a),review:!!review(a)}});
  }));
  app.post('/:projectId/learning',guard,run(readLearning,async(req,reply,a)=>{
   const p=parse(goalInput,req.body);
   const goal=await serializableTransaction(db,async tx=>{
    const live=await access(tx,req.user,req.params.projectId);
    if(!learn(live))throw problem(403,'Goal creation not permitted');
    const learnerId=p.learnerId||req.user.id;
    if(learnerId!==req.user.id){
     if(!review(live))throw problem(403,'Mentor assignment not permitted');
     const user=await tx.user.findFirst({where:{id:learnerId,companyId:live.project.companyId,status:'ACTIVE',deletedAt:null},select:{id:true,companyId:true,scope:true}});
     if(!user||!learn(await access(tx,user,live.project.id)))throw problem(400,'Learner must be an active authorized project contributor');
    }
    if(p.resourceId&&!await tx.projectLearningResource.findFirst({where:{...scope(live),id:p.resourceId,archived:false},select:{id:true}}))throw problem(404,'Learning resource unavailable');
    const g=await tx.projectLearningGoal.create({data:{...scope(live),learnerId,createdById:req.user.id,title:p.title,objective:p.objective,dueAt:p.dueAt,resourceId:p.resourceId},select:goalSelect});
    await audit(tx,live,req.user,'LEARNING_GOAL_CREATED','ProjectLearningGoal',g.id,{learnerId,status:g.status});
    return g;
   });
   return reply.code(201).send(successResponse({goal}));
  }));
  app.patch('/:projectId/learning/:id',guard,run(readLearning,async(req,reply,a)=>{
   if(!isUuid(req.params.id))throw problem(404,'Goal unavailable');
   const p=parse(goalAction,req.body);
   const goal=await serializableTransaction(db,async tx=>{
    const live=await access(tx,req.user,req.params.projectId);if(!readLearning(live))throw problem(404,'Goal unavailable');
    const row=await tx.projectLearningGoal.findFirst({where:{...learningWhere(live,req.user),id:req.params.id}});
    if(!row)throw problem(404,'Goal unavailable');
    const changed=await tx.projectLearningGoal.update({where:{id:row.id,...scope(live),updatedAt:p.expectedUpdatedAt},data:learningPatch(row,live,req.user,p),select:goalSelect});
    await audit(tx,live,req.user,'LEARNING_GOAL_'+changed.status,'ProjectLearningGoal',changed.id,{status:changed.status});
    return changed;
   });return successResponse({goal});
  }));
  app.get('/:projectId/design-tokens',guard,run(readDesign,async(req,reply,a)=>{
   const tokens=await db.projectDesignToken.findMany({where:{...scope(a),...(!a.canManageDesigns&&!a.canApproveDesigns?{status:'APPROVED'}:{})},select:tokenSelect,orderBy:[{name:'asc'},{version:'desc'}],take:501});
   return successResponse({tokens:tokens.slice(0,500),limited:tokens.length>500,actorId:req.user.id,capabilities:{create:a.canManageDesigns,review:a.canApproveDesigns}});
  }));
  app.post('/:projectId/design-tokens',guard,run(readDesign,async(req,reply,a)=>{
   const p=parse(tokenInput,req.body);
   const token=await serializableTransaction(db,async tx=>{
    const live=await access(tx,req.user,req.params.projectId);if(!live?.canManageDesigns)throw problem(403,'Design token creation not permitted');
    const last=await tx.projectDesignToken.findFirst({where:{...scope(live),name:p.name},orderBy:{version:'desc'}});
    if(last?.status==='IN_REVIEW')throw problem(409,'A version is awaiting review');
    if(last&&last.kind!==p.kind)throw problem(400,'Token type cannot change; use a new name');
    const t=await tx.projectDesignToken.create({data:{...scope(live),...p,version:(last?.version||0)+1,createdById:req.user.id},select:tokenSelect});
    await audit(tx,live,req.user,'DESIGN_TOKEN_SUBMITTED','ProjectDesignToken',t.id,{name:t.name,version:t.version});
    return t;
   });return reply.code(201).send(successResponse({token}));
  }));
  app.patch('/:projectId/design-tokens/:id',guard,run(readDesign,async(req,reply,a)=>{
   if(!isUuid(req.params.id))throw problem(404,'Token unavailable');
   const p=parse(tokenAction,req.body);
   const token=await serializableTransaction(db,async tx=>{
    const live=await access(tx,req.user,req.params.projectId);if(!readDesign(live))throw problem(404,'Token unavailable');
    const row=await tx.projectDesignToken.findFirst({where:{...scope(live),id:req.params.id}});
    if(!row)throw problem(404,'Token unavailable');
    const patch=designDecision(row,live,req.user,p);
    if(patch.status==='APPROVED')await tx.projectDesignToken.updateMany({where:{...scope(live),name:row.name,status:'APPROVED'},data:{status:'SUPERSEDED'}});
    const changed=await tx.projectDesignToken.update({where:{id:row.id,...scope(live),updatedAt:p.expectedUpdatedAt,status:'IN_REVIEW'},data:patch,select:tokenSelect});
    await audit(tx,live,req.user,'DESIGN_TOKEN_'+changed.status,'ProjectDesignToken',changed.id,{name:changed.name,version:changed.version});
    return changed;
   });return successResponse({token});
  }));
 };
}
export default createAdvancedRoutes();
