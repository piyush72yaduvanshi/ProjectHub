import {z} from 'zod';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {createTenantAuditLog} from '../shared/tenant.helpers.js';
import {getWorkspaceAccess,isUuid} from './access.js';
import {serializableTransaction} from './board.js';
import {problem,wouldCycle,started,assertReleaseReady} from './delivery.js';
const uuid=z.string().uuid(), name=z.string().trim().min(2).max(120), notes=z.string().trim().max(2000), date=z.string().datetime({offset:true}).transform(v=>new Date(v));
const taskIds=z.array(uuid).min(1).max(100).refine(v=>new Set(v).size===v.length);
const plan=z.object({taskIds,qaRunId:uuid.nullable().default(null)}).strict();
export const deliveryInputs={
 epic:z.object({name,goal:notes.optional(),dueDate:date.nullable().optional()}).strict(),
 link:z.object({taskId:uuid,epicId:uuid.nullable()}).strict(),
 dependency:z.object({dependentId:uuid,prerequisiteId:uuid}).strict(),
 review:z.discriminatedUnion('kind',[z.object({kind:z.literal('CODE'),taskId:uuid,title:name,pullRequestUrl:z.string().max(400).regex(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/[1-9][0-9]*$/)}).strict(),z.object({kind:z.literal('DESIGN'),taskId:uuid,title:name,designVersionId:uuid}).strict()]),
 decision:z.object({action:z.enum(['APPROVE','REQUEST_CHANGES','RESUBMIT']),note:notes.default(''),expectedUpdatedAt:date}).strict(),
 release:plan.extend({version:z.string().trim().min(1).max(80),summary:notes.optional(),targetDate:date.nullable().optional()}).strict(),
 configure:plan.extend({expectedUpdatedAt:date}).strict(),
 transition:z.object({action:z.enum(['SUBMIT','RETURN','APPROVE','RELEASE']),expectedUpdatedAt:date}).strict()
};
const scope=a=>({companyId:a.project.companyId,projectId:a.project.id});
const parse=(schema,body)=>{const p=schema.safeParse(body);if(!p.success)throw problem(400,'Invalid delivery fields');return p.data};
const id=v=>{if(!isUuid(v))throw problem(404,'Delivery record unavailable');return v};
const check=(a,cap)=>{if(!a?.[cap])throw problem(403,'Delivery permission and project access required')};
const rowTask={id:true,title:true,status:true,assignedToId:true};
const audit=(tx,a,user,action,entityType,entityId,newValues)=>createTenantAuditLog({companyId:a.project.companyId,actorUserId:user.id,action,entityType,entityId,newValues},tx);
async function task(db,a,taskId){const t=await db.task.findFirst({where:{...a.taskWhere,id:taskId},select:rowTask});if(!t)throw problem(404,'Work item unavailable');return t}
const versionWhere=(a)=>({companyId:a.project.companyId,status:'APPROVED',design:{...scope(a)}});
async function verifyPlan(tx,a,p){if(await tx.task.count({where:{...a.taskWhere,id:{in:p.taskIds}}})!==p.taskIds.length)throw problem(400,'Choose work items from this project');if(p.qaRunId&&!await tx.testRun.findFirst({where:{...scope(a),id:p.qaRunId},select:{id:true}}))throw problem(400,'Choose a QA run from this project')}
async function currentRelease(tx,a,req,input){const r=await tx.deliveryRelease.findFirst({where:{...scope(a),id:id(req.params.releaseId)}});if(!r)throw problem(404,'Release unavailable');if(r.updatedAt.getTime()!==input.expectedUpdatedAt.getTime())throw problem(409,'Release changed. Refresh and retry.');return r}
export function createDeliveryRoutes({db=prisma,access=getWorkspaceAccess}={}){
 return async function(fastify){
 const guard={preHandler:[fastify.authenticate]};
 const scoped=async(tx,req)=>{const a=await access(tx,req.user,id(req.params.projectId));if(!a?.canReadTasks)throw problem(404,'Delivery workspace unavailable');return a};
 const handler=fn=>async(req,reply)=>{try{return await fn(req,reply)}catch(e){if(['P2002','P2034','P2025'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Concurrent or duplicate change. Refresh and retry.'));if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('DELIVERY_REQUEST',e.message));req.log.error({code:e.code},'Delivery operation failed');return reply.code(500).send(errorResponse('DELIVERY_ERROR','Delivery operation failed'))}};
 const write=(cap,fn)=>handler(async(req,reply)=>successResponse(await serializableTransaction(db,async tx=>{const a=await scoped(tx,req);if(cap)check(a,cap);return fn(tx,a,req,reply)})));
 const base='/:projectId/delivery';
 fastify.get(base,guard,handler(async req=>{
  const a=await scoped(db,req),s=scope(a),full=a.canReadDelivery;
  const orderBy=[{createdAt:'desc'},{id:'asc'}];
  const [tasks,epics,links,deps,reviews,releases,releaseTasks,versions,runs]=await Promise.all([
   db.task.findMany({where:a.taskWhere,select:rowTask,orderBy:{id:'asc'},take:201}),
   full?db.deliveryEpic.findMany({where:s,orderBy,take:51}):[],
   full?db.deliveryEpicTask.findMany({where:{...s,task:{deletedAt:null}},orderBy:{taskId:'asc'},take:501}):[],
   full?db.deliveryDependency.findMany({where:s,orderBy:[{dependentId:'asc'},{prerequisiteId:'asc'}],take:501,select:{dependentId:true,prerequisiteId:true,dependent:{select:rowTask},prerequisite:{select:rowTask}}}):[],
   db.deliveryReview.findMany({where:{...s,task:a.taskWhere,...(!a.canReadDesigns?{kind:'CODE'}:{OR:[{kind:'CODE'},{kind:'DESIGN',designVersion:{companyId:s.companyId,design:s}}]})},orderBy,take:101}),
   full?db.deliveryRelease.findMany({where:s,orderBy,take:31}):[],
   full?db.deliveryReleaseTask.findMany({where:s,orderBy:[{releaseId:'asc'},{taskId:'asc'}],take:501}):[],
   a.canReadDesigns?db.designVersion.findMany({where:versionWhere(a),orderBy,take:51,select:{id:true,versionNumber:true,design:{select:{name:true}}}}):[],
   a.canReadQa?db.testRun.findMany({where:s,orderBy,take:31,select:{id:true,name:true,status:true}}):[]
  ]);
  const limited=[tasks.length>200,epics.length>50,links.length>500,deps.length>500,reviews.length>100,releases.length>30,releaseTasks.length>500,versions.length>50,runs.length>30].some(Boolean);
  return successResponse({tasks:tasks.slice(0,200),epics:epics.slice(0,50),links:links.slice(0,500),dependencies:deps.slice(0,500),reviews:reviews.slice(0,100),releases:releases.slice(0,30).map(r=>({...r,qaRunId:a.canReadQa?r.qaRunId:null})),releaseTasks:releaseTasks.slice(0,500),versions:versions.slice(0,50),runs:runs.slice(0,30),limited,actorId:req.user.id,capabilities:{full,manageTasks:a.canManageTasks,submitCode:a.canManageTasks||a.canUpdateOwnTasks,submitDesign:a.canManageDesigns,approveDesign:a.canApproveDesigns,manageRelease:a.canManageDelivery}});
 }));
 fastify.post(base+'/epics',guard,write('canManageTasks',async(tx,a,req)=>{const input=parse(deliveryInputs.epic,req.body);const epic=await tx.deliveryEpic.create({data:{...scope(a),...input,createdById:req.user.id}});await audit(tx,a,req.user,'EPIC_CREATED','DeliveryEpic',epic.id,{});return {epic}}));
 fastify.post(base+'/epic-links',guard,write('canManageTasks',async(tx,a,req)=>{
  const p=parse(deliveryInputs.link,req.body),s=scope(a);await task(tx,a,p.taskId);
  if(p.epicId){if(!await tx.deliveryEpic.findFirst({where:{...s,id:p.epicId},select:{id:true}}))throw problem(404,'Epic unavailable');await tx.deliveryEpicTask.upsert({where:{companyId_projectId_taskId:{...s,taskId:p.taskId}},create:{...s,...p},update:{epicId:p.epicId}})}else await tx.deliveryEpicTask.deleteMany({where:{...s,taskId:p.taskId}});
  await audit(tx,a,req.user,'EPIC_LINK_CHANGED','Task',p.taskId,{epicId:p.epicId});return {linked:true};
 }));
 fastify.post(base+'/dependencies',guard,write('canManageTasks',async(tx,a,req)=>{
  const p=parse(deliveryInputs.dependency,req.body),s=scope(a),dependent=await task(tx,a,p.dependentId),prerequisite=await task(tx,a,p.prerequisiteId);
  const edges=await tx.deliveryDependency.findMany({where:s,select:{dependentId:true,prerequisiteId:true},take:5001});
  if(edges.length>=5000)throw problem(409,'Project dependency limit reached');
  if(wouldCycle(edges,p.dependentId,p.prerequisiteId))throw problem(409,'Dependency would create a cycle');
  if(started.includes(dependent.status)&&prerequisite.status!=='COMPLETED')throw problem(409,'Return dependent work to backlog before adding an unfinished prerequisite');
  const dependency=await tx.deliveryDependency.create({data:{...s,...p,createdById:req.user.id}});
  await audit(tx,a,req.user,'DEPENDENCY_CREATED','Task',p.dependentId,{prerequisiteId:p.prerequisiteId});return {dependency};
 }));
 fastify.delete(base+'/dependencies/:dependentId/:prerequisiteId',guard,write('canManageTasks',async(tx,a,req)=>{
  const dependentId=id(req.params.dependentId),prerequisiteId=id(req.params.prerequisiteId);
  const r=await tx.deliveryDependency.deleteMany({where:{...scope(a),dependentId,prerequisiteId}});if(!r.count)throw problem(404,'Dependency unavailable');
  await audit(tx,a,req.user,'DEPENDENCY_REMOVED','Task',dependentId,{prerequisiteId});return {removed:true};
 }));
 fastify.post(base+'/reviews',guard,write(null,async(tx,a,req)=>{
  const p=parse(deliveryInputs.review,req.body);await task(tx,a,p.taskId);
  if(p.kind==='CODE'){if(!a.canManageTasks&&!a.canUpdateOwnTasks)throw problem(403,'Code review submission not permitted')}
  else {check(a,'canManageDesigns');if(!await tx.designVersion.findFirst({where:{...versionWhere(a),id:p.designVersionId},select:{id:true}}))throw problem(400,'Select an approved design version from this project')}
  const review=await tx.deliveryReview.create({data:{...scope(a),...p,submittedById:req.user.id}});await audit(tx,a,req.user,'DELIVERY_REVIEW_SUBMITTED','DeliveryReview',review.id,{kind:p.kind});return {review};
 }));
 fastify.patch(base+'/reviews/:reviewId',guard,write(null,async(tx,a,req)=>{
  const p=parse(deliveryInputs.decision,req.body),s=scope(a),r=await tx.deliveryReview.findFirst({where:{...s,id:id(req.params.reviewId),task:a.taskWhere}});if(!r||r.kind==='DESIGN'&&!a.canReadDesigns)throw problem(404,'Review unavailable');
  if(r.updatedAt.getTime()!==p.expectedUpdatedAt.getTime())throw problem(409,'Review changed. Refresh and retry.');
  const own=r.submittedById===req.user.id;
  let change;
  if(p.action==='RESUBMIT'){if(!own||r.status!=='CHANGES_REQUESTED'||(r.kind==='CODE'?!a.canManageTasks&&!a.canUpdateOwnTasks:!a.canManageDesigns))throw problem(403,'Only the authorized submitter can resubmit requested changes');change={status:'PENDING',reviewedById:null,reviewedAt:null,reviewNote:null}}
  else {if(own||!(r.kind==='CODE'?a.canManageTasks:a.canApproveDesigns))throw problem(403,'An independent authorized reviewer is required');if(r.status!=='PENDING')throw problem(409,'Review is not pending');if(p.action==='REQUEST_CHANGES'&&!p.note)throw problem(400,'Explain requested changes');if(r.kind==='DESIGN'&&!await tx.designVersion.findFirst({where:{...versionWhere(a),id:r.designVersionId},select:{id:true}}))throw problem(409,'Design version is no longer approved');change={status:p.action==='APPROVE'?'APPROVED':'CHANGES_REQUESTED',reviewedById:req.user.id,reviewedAt:new Date(),reviewNote:p.note}}
  const review=await tx.deliveryReview.update({where:{id:r.id,...s,updatedAt:p.expectedUpdatedAt},data:change});await audit(tx,a,req.user,'DELIVERY_REVIEW_'+p.action,'DeliveryReview',r.id,{status:review.status});return {review};
 }));
 fastify.post(base+'/releases',guard,write('canManageDelivery',async(tx,a,req)=>{
  const {taskIds,...p}=parse(deliveryInputs.release,req.body),s=scope(a);await verifyPlan(tx,a,{...p,taskIds});
  const release=await tx.deliveryRelease.create({data:{...s,...p,createdById:req.user.id}});await tx.deliveryReleaseTask.createMany({data:taskIds.map(taskId=>({...s,releaseId:release.id,taskId}))});await audit(tx,a,req.user,'RELEASE_CREATED','DeliveryRelease',release.id,{taskIds});return {release};
 }));
 fastify.patch(base+'/releases/:releaseId/plan',guard,write('canManageDelivery',async(tx,a,req)=>{
  const p=parse(deliveryInputs.configure,req.body),s=scope(a),r=await currentRelease(tx,a,req,p);if(r.status!=='DRAFT')throw problem(409,'Only draft release plans can change');await verifyPlan(tx,a,p);
  await tx.deliveryReleaseTask.deleteMany({where:{...s,releaseId:r.id}});await tx.deliveryReleaseTask.createMany({data:p.taskIds.map(taskId=>({...s,releaseId:r.id,taskId}))});
  const release=await tx.deliveryRelease.update({where:{id:r.id,...s,updatedAt:p.expectedUpdatedAt},data:{qaRunId:p.qaRunId,updatedAt:new Date()}});await audit(tx,a,req.user,'RELEASE_PLAN_CHANGED','DeliveryRelease',r.id,{taskIds:p.taskIds,qaRunId:p.qaRunId});return {release};
 }));
 fastify.get(base+'/releases/:releaseId/readiness',guard,handler(async req=>{
  const a=await scoped(db,req);check(a,'canManageDelivery');const r=await db.deliveryRelease.findFirst({where:{...scope(a),id:id(req.params.releaseId)}});if(!r)throw problem(404,'Release unavailable');
  try{await assertReleaseReady(db,scope(a),r);return successResponse({ready:true})}catch(e){if(e.statusCode===409)return successResponse({ready:false,blocker:e.message});throw e}
 }));
 fastify.patch(base+'/releases/:releaseId',guard,write('canManageDelivery',async(tx,a,req)=>{
  const p=parse(deliveryInputs.transition,req.body),s=scope(a),r=await currentRelease(tx,a,req,p);let change;
  if(p.action==='SUBMIT'&&r.status==='DRAFT'&&r.qaRunId)change={status:'IN_REVIEW'};
  else if(p.action==='RETURN'&&['IN_REVIEW','APPROVED'].includes(r.status))change={status:'DRAFT',approvedAt:null,approvedById:null};
  else if(p.action==='APPROVE'&&r.status==='IN_REVIEW'){if(r.createdById===req.user.id)throw problem(403,'An independent release approver is required');await assertReleaseReady(tx,s,r);change={status:'APPROVED',approvedAt:new Date(),approvedById:req.user.id}}
  else if(p.action==='RELEASE'&&r.status==='APPROVED'){await assertReleaseReady(tx,s,r);change={status:'RELEASED',releasedAt:new Date()}}
  else throw problem(409,'Release action unavailable in its current state or QA run missing');
  const release=await tx.deliveryRelease.update({where:{id:r.id,...s,updatedAt:p.expectedUpdatedAt},data:change});await audit(tx,a,req.user,'RELEASE_'+p.action,'DeliveryRelease',r.id,{status:release.status});return {release};
 }));
 };
}
export default createDeliveryRoutes();
