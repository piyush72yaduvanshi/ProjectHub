import {createHmac,timingSafeEqual} from 'node:crypto';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {getWorkspaceAccess,isUuid} from '../workspace/access.js';
import {serializableTransaction} from '../workspace/board.js';
import {automationInput,normalizeAutomation} from '../workspace/quality-learning.routes.js';
import {createTenantAuditLog} from '../shared/tenant.helpers.js';

const idPattern=/^[A-Za-z0-9_-]{24,64}$/;
const secretPattern=/^[a-f0-9]{64}$/;
const fail=(statusCode,message)=>Object.assign(Error(message),{statusCode});
export function parseQaRunnerHooks(raw){
 if(!raw)return [];
 const rows=JSON.parse(raw),ids=new Set(),secrets=new Set();
 if(!Array.isArray(rows)||rows.length>500)throw Error('Invalid QA runner configuration');
 for(const r of rows){
  if(!r||Object.keys(r).sort().join(',')!=='actorId,companyId,environmentId,hookId,projectId,secret'||typeof r.hookId!=='string'||typeof r.secret!=='string'||!idPattern.test(r.hookId)||!secretPattern.test(r.secret)||ids.has(r.hookId)||secrets.has(r.secret)||![r.actorId,r.companyId,r.projectId,r.environmentId].every(isUuid))throw Error('Invalid QA runner configuration');
  ids.add(r.hookId);secrets.add(r.secret);
 }
 return rows;
}
export function verifyRunnerSignature(body,secret,timestamp,signature,now=Date.now()){
 if(!Buffer.isBuffer(body)||typeof timestamp!=='string'||!/^\d{10}$/.test(timestamp)||Math.abs(now-Number(timestamp)*1000)>300000||typeof signature!=='string'||!/^sha256=[a-f0-9]{64}$/.test(signature))return false;
 const digest=createHmac('sha256',Buffer.from(secret,'hex')).update(timestamp+'.').update(body).digest();
 return timingSafeEqual(digest,Buffer.from(signature.slice(7),'hex'));
}
const configured=()=>parseQaRunnerHooks(process.env.PROJECTHUB_QA_RUNNERS_JSON);
export async function recordSignedReport(db,hook,p,{access=getWorkspaceAccess}={}){
 const where={companyId:hook.companyId,projectId:hook.projectId};
 if(p.environmentId!==hook.environmentId)throw fail(403,'Runner environment mismatch');
 const write=()=>serializableTransaction(db,async tx=>{
  const actor=await tx.user.findFirst({where:{id:hook.actorId,companyId:hook.companyId,status:'ACTIVE',deletedAt:null},select:{id:true,companyId:true}});
  const a=actor&&await access(tx,actor,hook.projectId);
  if(!a?.canReadQa||!a.canManageQa||a.project.companyId!==hook.companyId||a.project.id!==hook.projectId)throw fail(403,'Runner authorization unavailable');
  const old=await tx.projectAutomationReport.findUnique({where:{companyId_projectId_requestId:{...where,requestId:p.requestId}},select:{id:true,source:true,sourceId:true,payloadDigest:true,createdById:true}});
  if(old){
   if(old.source!=='SIGNED_RUNNER'||old.sourceId!==hook.hookId||old.payloadDigest!==p.payloadDigest||old.createdById!==actor.id)throw fail(409,'Import request ID already used');
   return {reportId:old.id,replayed:true};
  }
  const env=await tx.projectQaEnvironment.findFirst({where:{...where,id:hook.environmentId,retired:false},select:{id:true}});
  if(!env)throw fail(404,'Active environment unavailable');
  const report=await tx.projectAutomationReport.create({data:{...where,...p,source:'SIGNED_RUNNER',sourceId:hook.hookId,createdById:actor.id},select:{id:true}});
  await createTenantAuditLog({companyId:hook.companyId,actorUserId:actor.id,action:'QA_SIGNED_RUNNER_REPORT_IMPORTED',entityType:'ProjectAutomationReport',entityId:report.id,newValues:{environmentId:p.environmentId,result:p.result,commitSha:p.commitSha,source:'SIGNED_RUNNER'}},tx);
  return {reportId:report.id,replayed:false};
 });
 try{return await write()}catch(e){if(e.code!=='P2002')throw e;return write()}
}
export function createQaRunnerReceiver({db=prisma,hooks=configured,access=getWorkspaceAccess,now=()=>new Date()}={}){
 return async app=>{
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json',{parseAs:'buffer',bodyLimit:16384},(_req,body,done)=>done(null,body));
  app.post('/:hookId',{bodyLimit:16384},async(req,reply)=>{
   try{
    const hook=hooks().find(h=>h.hookId===req.params.hookId);
    if(!hook||!verifyRunnerSignature(req.body,hook.secret,req.headers['x-projecthub-timestamp'],req.headers['x-projecthub-signature'],+now()))throw fail(401,'Runner authentication failed');
    let value;try{value=JSON.parse(req.body.toString('utf8'))}catch{throw fail(400,'Invalid JSON')}
    const parsed=automationInput.safeParse(value);if(!parsed.success)throw fail(400,'Invalid automation summary');
    const result=await recordSignedReport(db,hook,normalizeAutomation(parsed.data,now()),{access});
    return reply.code(result.replayed?200:201).send(successResponse(result));
   }catch(e){
    if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('QA_RUNNER_ERROR',e.message));
    if(['P2002','P2025','P2034'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Report changed; retry with same request ID'));
    req.log.warn({code:e.code},'QA runner ingestion unavailable');return reply.code(503).send(errorResponse('QA_RUNNER_ERROR','Runner unavailable'));
   }
  });
 };
}
