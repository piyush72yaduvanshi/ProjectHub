import {createHash} from 'node:crypto';
import {z} from 'zod';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {getWorkspaceAccess,isUuid} from '../workspace/access.js';
import {serializableTransaction} from '../workspace/board.js';
import {createTenantAuditLog} from '../shared/tenant.helpers.js';
import {verifyRunnerSignature} from './qa-runner.routes.js';

const token=/^[A-Za-z0-9_-]{24,64}$/;
const file=/^[A-Za-z0-9_-]{1,128}$/;
const fail=(statusCode,message)=>Object.assign(Error(message),{statusCode});
export function parseDesignHooks(raw){
 if(!raw)return [];
 const rows=JSON.parse(raw),ids=new Set(),secrets=new Set();
 if(!Array.isArray(rows)||rows.length>500)throw Error('Invalid design bridge configuration');
 for(const r of rows){
  if(!r||Object.keys(r).sort().join(',')!=='actorId,companyId,fileKey,hookId,projectId,secret'||typeof r.hookId!=='string'||!token.test(r.hookId)||typeof r.secret!=='string'||! /^[a-f0-9]{64}$/.test(r.secret)||typeof r.fileKey!=='string'||!file.test(r.fileKey)||ids.has(r.hookId)||secrets.has(r.secret)||![r.actorId,r.companyId,r.projectId].every(isUuid))throw Error('Invalid design bridge configuration');
  ids.add(r.hookId);secrets.add(r.secret);
 }
 return rows;
}
const metadata=z.object({requestId:z.string().uuid(),fileKey:z.string().regex(file),revision:z.string().regex(/^[A-Za-z0-9._-]{1,120}$/),changedAt:z.string().datetime({offset:true})}).strict();
const configured=()=>parseDesignHooks(process.env.PROJECTHUB_DESIGN_HOOKS_JSON);
export async function recordDesignEvent(db,hook,value,{access=getWorkspaceAccess,now=Date.now()}={}){
 const p=metadata.safeParse(value);if(!p.success)throw fail(400,'Invalid design revision metadata');
 const v=p.data,changedAt=new Date(v.changedAt);
 if(v.fileKey!==hook.fileKey)throw fail(403,'Design file mismatch');
 if(+changedAt>now+300000||+changedAt<now-30*86400000)throw fail(400,'Invalid or expired revision');
 const scope={companyId:hook.companyId,projectId:hook.projectId};
 const payloadDigest=createHash('sha256').update(JSON.stringify([v.fileKey,v.revision,changedAt.toISOString()])).digest('hex');
 const write=()=>serializableTransaction(db,async tx=>{
  const actor=await tx.user.findFirst({where:{id:hook.actorId,companyId:hook.companyId,status:'ACTIVE',deletedAt:null},select:{id:true,companyId:true}});
  const a=actor&&await access(tx,actor,hook.projectId);
  if(!a?.canManageDesigns||!a.canReadDesigns||a.project.companyId!==hook.companyId||a.project.id!==hook.projectId)throw fail(403,'Design bridge authorization unavailable');
  const old=await tx.projectDesignRevisionEvent.findUnique({where:{companyId_projectId_requestId:{...scope,requestId:v.requestId}},select:{id:true,hookId:true,payloadDigest:true}});
  if(old){if(old.hookId!==hook.hookId||old.payloadDigest!==payloadDigest)throw fail(409,'Revision request ID already used');return {id:old.id,replayed:true}}
  const row=await tx.projectDesignRevisionEvent.create({data:{...scope,hookId:hook.hookId,requestId:v.requestId,payloadDigest,revision:v.revision,changedAt},select:{id:true}});
  await createTenantAuditLog({companyId:hook.companyId,actorUserId:actor.id,action:'DESIGN_REVISION_RECEIVED',entityType:'ProjectDesignRevisionEvent',entityId:row.id,newValues:{revision:v.revision,changedAt:changedAt.toISOString()}},tx);
  return {id:row.id,replayed:false};
 });
 try{return await write()}catch(e){if(e.code!=='P2002')throw e;return write()}
}
export function createDesignReceiver({db=prisma,hooks=configured,access=getWorkspaceAccess,now=()=>Date.now()}={}){
 return async app=>{
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json',{parseAs:'buffer',bodyLimit:4096},(_req,body,done)=>done(null,body));
  app.post('/:hookId',{bodyLimit:4096},async(req,reply)=>{
   try{
    const hook=hooks().find(h=>h.hookId===req.params.hookId);
    if(!hook||!verifyRunnerSignature(req.body,hook.secret,req.headers['x-projecthub-timestamp'],req.headers['x-projecthub-signature'],now()))throw fail(401,'Design bridge authentication failed');
    let v;try{v=JSON.parse(req.body.toString('utf8'))}catch{throw fail(400,'Invalid JSON')}
    const result=await recordDesignEvent(db,hook,v,{access,now:now()});
    return reply.code(result.replayed?200:201).send(successResponse(result));
   }catch(e){if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('DESIGN_FEED',e.message));if(['P2002','P2034'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Retry with same request ID'));req.log.warn({code:e.code},'Design bridge unavailable');return reply.code(503).send(errorResponse('DESIGN_FEED','Design bridge unavailable'))}
  });
 };
}
export function createDesignActivity({db=prisma,access=getWorkspaceAccess,hooks=configured}={}){
 return async app=>{
  app.get('/:projectId/design-activity',{preHandler:[app.authenticate]},async(req,reply)=>{
   try{
    const a=await access(db,req.user,req.params.projectId);
    if(!a?.canReadDesigns)return reply.code(404).send(errorResponse('NOT_FOUND','Design workspace unavailable'));
    const where={companyId:a.project.companyId,projectId:a.project.id};
    const rows=await db.projectDesignRevisionEvent.findMany({where,select:{id:true,revision:true,changedAt:true,createdAt:true},orderBy:[{changedAt:'desc'},{id:'desc'}],take:101});
    return successResponse({events:rows.slice(0,100),limited:rows.length>100,configured:hooks().some(h=>h.companyId===where.companyId&&h.projectId===where.projectId)});
   }catch(e){req.log.warn({code:e.code},'Design activity unavailable');return reply.code(503).send(errorResponse('DESIGN_FEED','Design activity unavailable'))}
  });
 };
}
