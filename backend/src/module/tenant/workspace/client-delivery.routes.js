import {z} from 'zod';
import {prisma} from '../../../config/prisma.js';
import {env} from '../../../config/env.js';
import {minioClient} from '../../../config/minio.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {getWorkspaceAccess,isUuid} from './access.js';
import {serializableTransaction} from './board.js';
import {createTenantAuditLog} from '../shared/tenant.helpers.js';

const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const stamp=z.string().datetime({offset:true}).transform(v=>new Date(v));
const label=z.string().trim().min(2).max(160);
const shareInput=z.object({fileId:z.string().uuid(),label}).strict();
export const meetingInput=z.object({title:label,agenda:z.string().trim().min(2).max(2000),startsAt:stamp,endsAt:stamp,joinUrl:z.string().trim().max(1000).url().refine(v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}},'HTTPS link required').optional()}).strict();
const versionInput=z.object({expectedUpdatedAt:stamp}).strict();
const parse=(s,v)=>{const r=s.safeParse(v);if(!r.success)throw problem(400,'Invalid input');return r.data};
export function validateMeeting(p,now=new Date()){
 if(p.startsAt<=now||p.startsAt>new Date(+now+366*86400000)||p.endsAt<=p.startsAt||p.endsAt-p.startsAt>24*3600000)throw problem(400,'Schedule a future meeting within one year, at most 24 hours');
}
const projectScope=(a,clientId)=>({companyId:a.project.companyId,projectId:a.project.id,clientId});
const safeAsset={id:true,originalName:true,mimeType:true,sizeBytes:true};
const shareSelect={id:true,label:true,createdAt:true,revokedAt:true,file:{select:safeAsset}};
const meetingSelect={id:true,title:true,agenda:true,startsAt:true,endsAt:true,joinUrl:true,cancelledAt:true,updatedAt:true};
const safeFile=f=>({...f,sizeBytes:Number(f.sizeBytes)});
const safeShare=s=>({...s,file:safeFile(s.file)});
export function shareableFiles(a,user){
 const project={companyId:a.project.companyId,projectId:a.project.id};
 // No reliance on upload JSON metadata. Explicitly disclose own files or genuine project-linked files.
 return {companyId:a.project.companyId,deletedAt:null,OR:[
  {uploadedById:user.id},
  {taskAttachments:{some:{companyId:project.companyId,task:{...project,deletedAt:null}}}},
  ...(a.canReadDesigns?[{designVersions:{some:{companyId:project.companyId,status:'APPROVED',design:{...project,status:'APPROVED'}}}}]:[])
 ]};
}
export const customerProjectWhere=(c,id)=>({id,companyId:c.companyId,clientId:c.clientId,deletedAt:null,status:{notIn:['ARCHIVED','CANCELLED']}});
const readScope=(c,id)=>({companyId:c.companyId,projectId:id,clientId:c.clientId,project:customerProjectWhere(c,id)});
const audit=(tx,a,u,action,entityType,entityId,newValues)=>createTenantAuditLog({companyId:a.project.companyId,actorUserId:u.id,action,entityType,entityId,newValues},tx);
const wrap=fn=>async(req,reply)=>{
 try{return await fn(req,reply)}catch(e){
  if(['P2002','P2025','P2034'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Record changed; refresh and retry'));
  if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('CLIENT_DELIVERY_ERROR',e.message));
  req.log.error({code:e.code},'Customer delivery operation failed');return reply.code(503).send(errorResponse('CLIENT_DELIVERY_UNAVAILABLE','Customer delivery unavailable'));
 }
};
export function createClientDeliveryRoutes({db=prisma,access=getWorkspaceAccess}={}){
 return async app=>{
  const guard={preHandler:[app.authenticate]};
  const auth=async(tx,req)=>{
   const a=await access(tx,req.user,req.params.projectId);
   if(!a?.canShareCustomer)throw problem(404,'Customer delivery unavailable');
   const project=await tx.project.findFirst({where:{id:a.project.id,companyId:a.project.companyId,deletedAt:null,status:{notIn:['ARCHIVED','CANCELLED']},client:{companyId:a.project.companyId,status:'ACTIVE',deletedAt:null}},select:{clientId:true}});
   if(!project?.clientId)throw problem(404,'Active customer project required');
   return {a,where:projectScope(a,project.clientId)};
  };
  app.get('/:projectId/client-delivery',guard,wrap(async req=>{
   const {a,where}=await auth(db,req);
   const [files,shared,meetings]=await Promise.all([
    a.can('files.read')?db.fileAsset.findMany({where:shareableFiles(a,req.user),select:safeAsset,orderBy:[{createdAt:'desc'},{id:'asc'}],take:101}):[],
    a.can('files.read')?db.projectClientResource.findMany({where:{...where,revokedAt:null,file:{deletedAt:null}},select:shareSelect,orderBy:{createdAt:'desc'},take:101}):[],
    db.projectClientMeeting.findMany({where:{...where,cancelledAt:null,endsAt:{gte:new Date()}},select:meetingSelect,orderBy:{startsAt:'asc'},take:101})
   ]);
   return successResponse({files:files.slice(0,100).map(safeFile),shared:shared.slice(0,100).map(safeShare),meetings:meetings.slice(0,100),limited:[files,shared,meetings].some(r=>r.length>100),canShareFiles:a.can('files.read')});
  }));
  app.post('/:projectId/client-delivery/resources',guard,wrap(async(req,reply)=>{
   const p=parse(shareInput,req.body);
   const r=await serializableTransaction(db,async tx=>{
    const {a,where}=await auth(tx,req);if(!a.can('files.read'))throw problem(403,'File read permission required');
    const asset=await tx.fileAsset.findFirst({where:{...shareableFiles(a,req.user),id:p.fileId},select:{id:true}});
    if(!asset)throw problem(404,'File unavailable for sharing');
    if(await tx.projectClientResource.findFirst({where:{...where,fileId:p.fileId,revokedAt:null},select:{id:true}}))throw problem(409,'File already shared with this client');
    const r=await tx.projectClientResource.create({data:{...where,...p,sharedById:req.user.id},select:shareSelect});
    await audit(tx,a,req.user,'CUSTOMER_RESOURCE_SHARED','ProjectClientResource',r.id,{fileId:p.fileId,clientId:where.clientId});return r;
   });return reply.code(201).send(successResponse({resource:safeShare(r)}));
  }));
  app.delete('/:projectId/client-delivery/resources/:id',guard,wrap(async req=>{
   if(!isUuid(req.params.id))throw problem(404,'Resource unavailable');
   await serializableTransaction(db,async tx=>{
    const {a,where}=await auth(tx,req);if(!a.can('files.read'))throw problem(403,'File permission required');
    const changed=await tx.projectClientResource.updateMany({where:{...where,id:req.params.id,revokedAt:null},data:{revokedAt:new Date()}});
    if(changed.count!==1)throw problem(404,'Resource unavailable');
    await audit(tx,a,req.user,'CUSTOMER_RESOURCE_REVOKED','ProjectClientResource',req.params.id,{clientId:where.clientId});
   });return successResponse({revoked:true});
  }));
  app.post('/:projectId/client-delivery/meetings',guard,wrap(async(req,reply)=>{
   const p=parse(meetingInput,req.body);validateMeeting(p);
   const meeting=await serializableTransaction(db,async tx=>{
    const {a,where}=await auth(tx,req);
    // Meetings are explicitly client-visible; never copy internal calendar notes.
    const m=await tx.projectClientMeeting.create({data:{...where,...p,createdById:req.user.id},select:meetingSelect});
    await audit(tx,a,req.user,'CUSTOMER_MEETING_SCHEDULED','ProjectClientMeeting',m.id,{startsAt:m.startsAt.toISOString(),clientId:where.clientId});return m;
   });return reply.code(201).send(successResponse({meeting}));
  }));
  app.patch('/:projectId/client-delivery/meetings/:id/cancel',guard,wrap(async req=>{
   if(!isUuid(req.params.id))throw problem(404,'Meeting unavailable');
   const p=parse(versionInput,req.body);
   await serializableTransaction(db,async tx=>{
    const {a,where}=await auth(tx,req);
    const r=await tx.projectClientMeeting.updateMany({where:{...where,id:req.params.id,updatedAt:p.expectedUpdatedAt,cancelledAt:null},data:{cancelledAt:new Date()}});
    if(r.count!==1)throw problem(409,'Meeting changed or unavailable');
    await audit(tx,a,req.user,'CUSTOMER_MEETING_CANCELLED','ProjectClientMeeting',req.params.id,{clientId:where.clientId});
   });return successResponse({cancelled:true});
  }));
 };
}
export function registerCustomerDeliveryRoutes(app,{authenticate,db=prisma,getObject=key=>minioClient.getObject(env.MINIO_BUCKET_DOCS,key)}){
 const guard={preHandler:[authenticate]};
 const allowed=async req=>{
  if(!isUuid(req.params.id)||!await db.project.findFirst({where:customerProjectWhere(req.customer,req.params.id),select:{id:true}}))throw problem(404,'Project unavailable');
  return readScope(req.customer,req.params.id);
 };
 app.get('/projects/:id/delivery',guard,wrap(async req=>{
  const where=await allowed(req);
  const [resources,meetings]=await Promise.all([
   db.projectClientResource.findMany({where:{...where,revokedAt:null,file:{deletedAt:null}},select:shareSelect,orderBy:{createdAt:'desc'},take:101}),
   db.projectClientMeeting.findMany({where:{...where,cancelledAt:null,endsAt:{gte:new Date()}},select:meetingSelect,orderBy:{startsAt:'asc'},take:101})
  ]);
  return successResponse({resources:resources.slice(0,100).map(safeShare),meetings:meetings.slice(0,100),limited:resources.length>100||meetings.length>100});
 }));
 app.get('/projects/:id/delivery/resources/:resourceId/download',guard,wrap(async(req,reply)=>{
  const where=await allowed(req);
  if(!isUuid(req.params.resourceId))throw problem(404,'Resource unavailable');
  const row=await db.projectClientResource.findFirst({where:{...where,id:req.params.resourceId,revokedAt:null,file:{deletedAt:null}},select:{file:{select:{storageKey:true,originalName:true}}}});
  if(!row||!row.file.storageKey.startsWith(req.customer.companyId+'/'))throw problem(404,'Resource unavailable');
  const stream=await getObject(row.file.storageKey);
  return reply.header('Cache-Control','private, no-store').header('X-Content-Type-Options','nosniff').header('Content-Type','application/octet-stream').header('Content-Disposition','attachment; filename="'+row.file.originalName.replace(/[^a-zA-Z0-9._-]/g,'_')+'"').send(stream);
 }));
}
export default createClientDeliveryRoutes();
