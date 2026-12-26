import {z} from 'zod';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {createTenantAuditLog} from '../shared/tenant.helpers.js';
import {getWorkspaceAccess,isUuid} from '../workspace/access.js';
import {serializableTransaction} from '../workspace/board.js';
import {problem} from '../workspace/delivery.js';
const uuid=z.string().uuid(),date=z.string().datetime({offset:true}).transform(x=>new Date(x)),note=z.string().trim().max(2000);
// Only explicitly supported Figma reference URLs. Never download or fetch user URLs server-side.
const prototype=z.string().max(1000).regex(/^https:\/\/(?:www\.)?figma\.com\/(?:design|file|proto)\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.%~-]+)?(?:\?[A-Za-z0-9_.%&=~-]+)?$/);
export const designInputs={
 create:z.object({name:z.string().trim().min(2).max(160),description:note.default(''),category:z.string().trim().max(80).default('UI_UX'),prototypeUrl:prototype.optional(),fileId:uuid.nullable().optional()}).strict(),
 version:z.object({prototypeUrl:prototype.optional(),fileId:uuid.nullable().optional(),notes:note.default(''),expectedUpdatedAt:date}).strict().refine(v=>Boolean(v.prototypeUrl||v.fileId)),
 review:z.object({versionId:uuid,expectedUpdatedAt:date,status:z.enum(['APPROVED','REJECTED']),comment:note.default('')}).strict().refine(v=>v.status!=='REJECTED'||Boolean(v.comment))
};
const scope=a=>({companyId:a.project.companyId,projectId:a.project.id});
const parse=(s,b)=>{const p=s.safeParse(b);if(!p.success)throw problem(400,'Invalid design fields');return p.data};
const audit=(t,a,u,action,entityId,newValues)=>createTenantAuditLog({companyId:a.project.companyId,actorUserId:u.id,action,entityType:'Design',entityId,newValues},t);
async function scoped(db,access,req,projectId,cap='canReadDesigns'){
 if(!isUuid(projectId))throw problem(404,'Design project unavailable');
 const a=await access(db,req.user,projectId);if(!a?.canReadDesigns)throw problem(404,'Design project unavailable');if(!a[cap])throw problem(403,'Design permission and project edit access required');return a;
}
async function design(db,req,access,cap){
 if(!isUuid(req.params.designId)||!req.user.companyId||req.user.scope==='PLATFORM')throw problem(404,'Design unavailable');
 const row=await db.design.findFirst({where:{companyId:req.user.companyId,id:req.params.designId}});if(!row)throw problem(404,'Design unavailable');
 const a=await scoped(db,access,req,row.projectId,cap);return {row,a};
}
// File assets do not have a project FK. Only the original uploader may explicitly attach a private same-tenant file.
async function verifyFile(t,req,fileId){if(fileId&&!await t.fileAsset.findFirst({where:{id:fileId,companyId:req.user.companyId,uploadedById:req.user.id,deletedAt:null,isPublic:false},select:{id:true}}))throw problem(400,'Attach a private file uploaded by you in this company')}
async function createVersion(t,a,req,designId,number,input){
 await verifyFile(t,req,input.fileId);
 return t.designVersion.create({data:{companyId:a.project.companyId,designId,versionNumber:number,fileId:input.fileId||null,prototypeUrl:input.prototypeUrl||null,notes:input.notes||null,status:'IN_REVIEW',createdById:req.user.id}});
}
export function createDesignRoutes({db=prisma,access=getWorkspaceAccess}={}){
 return async function(fastify){
 const guard={preHandler:[fastify.authenticate]};
 const wrap=fn=>async(req,reply)=>{try{return await fn(req,reply)}catch(e){if(['P2002','P2034','P2025'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Concurrent design change. Refresh and retry.'));if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('DESIGN_REQUEST',e.message));req.log.error({code:e.code},'Design operation failed');return reply.code(500).send(errorResponse('DESIGN_ERROR','Design operation failed'))}};
 const tx=fn=>serializableTransaction(db,fn);
 fastify.get('/projects/:projectId/designs',guard,wrap(async req=>{
  const a=await scoped(db,access,req,req.params.projectId),s=scope(a);
  const rows=await db.design.findMany({where:s,orderBy:[{createdAt:'desc'},{id:'asc'}],take:51,include:{versions:{where:{companyId:s.companyId},orderBy:{versionNumber:'desc'},take:21,select:{id:true,versionNumber:true,prototypeUrl:true,fileId:true,status:true,createdById:true,createdAt:true,notes:true}},feedback:{where:{companyId:s.companyId},orderBy:{createdAt:'desc'},take:21,select:{id:true,versionId:true,message:true,status:true,createdAt:true}}}});
  // Historic prototype URL strings are untrusted; only return URLs matching the allowlist.
  return successResponse({designs:rows.slice(0,50).map(r=>({...r,versions:r.versions.slice(0,20).map(v=>({...v,prototypeUrl:prototype.safeParse(v.prototypeUrl).success?v.prototypeUrl:null})),feedback:r.feedback.slice(0,20)})),limited:rows.length>50||rows.some(r=>r.versions.length>20||r.feedback.length>20),actorId:req.user.id,capabilities:{manage:a.canManageDesigns,approve:a.canApproveDesigns}});
 }));
 fastify.post('/projects/:projectId/designs',guard,wrap(async(req,reply)=>{
  const input=parse(designInputs.create,req.body);
  const result=await tx(async t=>{const a=await scoped(t,access,req,req.params.projectId,'canManageDesigns'),hasRef=Boolean(input.prototypeUrl||input.fileId);
   const row=await t.design.create({data:{...scope(a),name:input.name,description:'['+input.category+'] '+input.description,status:hasRef?'IN_REVIEW':'DRAFT',createdById:req.user.id}});
   const version=hasRef?await createVersion(t,a,req,row.id,1,input):null;await audit(t,a,req.user,'DESIGN_CREATED',row.id,{versionId:version?.id||null});return {design:row,version};
  });return reply.code(201).send(successResponse(result));
 }));
 fastify.post('/designs/:designId/versions',guard,wrap(async(req,reply)=>{
  const input=parse(designInputs.version,req.body);
  const result=await tx(async t=>{const {a,row}=await design(t,req,access,'canManageDesigns');
   if(row.updatedAt.getTime()!==input.expectedUpdatedAt.getTime())throw problem(409,'Design changed. Refresh and retry.');
   if(row.status==='ARCHIVED'||row.status==='IN_REVIEW')throw problem(409,'Resolve the pending version review before submitting a new version');
   const latest=await t.designVersion.findFirst({where:{companyId:row.companyId,designId:row.id},orderBy:{versionNumber:'desc'},select:{versionNumber:true}});
   const version=await createVersion(t,a,req,row.id,(latest?.versionNumber||0)+1,input);
   const updated=await t.design.update({where:{id:row.id,...scope(a),updatedAt:input.expectedUpdatedAt},data:{status:'IN_REVIEW'}});
   await audit(t,a,req.user,'DESIGN_VERSION_SUBMITTED',row.id,{versionId:version.id});return {design:updated,version};
  });return reply.code(201).send(successResponse(result));
 }));
 fastify.post('/designs/:designId/review',guard,wrap(async(req)=>{
  const input=parse(designInputs.review,req.body);
  return successResponse(await tx(async t=>{const {a,row}=await design(t,req,access,'canApproveDesigns');
   if(row.updatedAt.getTime()!==input.expectedUpdatedAt.getTime()||row.status!=='IN_REVIEW')throw problem(409,'Design changed or review no longer pending');
   const v=await t.designVersion.findFirst({where:{companyId:row.companyId,designId:row.id},orderBy:{versionNumber:'desc'}});
   if(!v||v.id!==input.versionId||v.status!=='IN_REVIEW')throw problem(409,'Review the latest submitted version');
   if(v.createdById===req.user.id)throw problem(403,'An independent design approver is required');
   const version=await t.designVersion.update({where:{id:v.id,companyId:row.companyId,status:'IN_REVIEW'},data:{status:input.status}});
   const updated=await t.design.update({where:{id:row.id,...scope(a),updatedAt:input.expectedUpdatedAt},data:{status:input.status}});
   if(input.comment)await t.designFeedback.create({data:{companyId:row.companyId,designId:row.id,versionId:v.id,authorId:req.user.id,message:input.comment,status:input.status==='APPROVED'?'RESOLVED':'OPEN'}});
   await audit(t,a,req.user,'DESIGN_VERSION_'+input.status,row.id,{versionId:v.id});return {design:updated,version};
  }));
 }));
 };
}
export default createDesignRoutes();
