import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
import {prisma} from '../../../config/prisma.js';
import {getWorkspaceAccess,isUuid} from '../workspace/access.js';
import {successResponse,errorResponse} from '../../../utils/response.js';

const hookPattern=/^[a-zA-Z0-9_-]{24,64}$/;
const deliveryPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const validId=x=>typeof x==='string'&&/^[1-9][0-9]{0,30}$/.test(x);
const numericId=v=>Number.isSafeInteger(v)&&v>0?String(v):typeof v==='string'&&validId(v)?v:null;
const fail=(statusCode,message)=>Object.assign(Error(message),{statusCode});
export function parseGitHubHooks(raw){
 if(!raw)return [];
 const entries=JSON.parse(raw);
 if(!Array.isArray(entries)||entries.length>500)throw Error('Invalid GitHub hook configuration');
 const ids=new Set(),secrets=new Set();
 for(const x of entries){
  if(!x||typeof x.hookId!=='string'||!hookPattern.test(x.hookId)||ids.has(x.hookId)||!isUuid(x.companyId)||!isUuid(x.projectId)||!validId(x.repositoryId)||typeof x.secret!=='string'||!/^([a-f0-9]{64})$/i.test(x.secret)||secrets.has(x.secret.toLowerCase()))throw Error('Invalid GitHub hook configuration');
  ids.add(x.hookId);secrets.add(x.secret.toLowerCase());
 }
 return entries;
}
export function signatureMatches(body,secret,signature){
 if(!Buffer.isBuffer(body)||typeof signature!=='string'||!/^sha256=[a-f0-9]{64}$/i.test(signature))return false;
 const expected=createHmac('sha256',secret).update(body).digest();
 return timingSafeEqual(expected,Buffer.from(signature.slice(7),'hex'));
}
const cleanLabel=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
export function normalizeGitHubEvent(kind,payload,expectedRepositoryId,now=Date.now()){
 if(numericId(payload?.repository?.id)!==expectedRepositoryId)throw fail(403,'Repository mismatch');
 const repositoryName=payload?.repository?.full_name;
 if(typeof repositoryName!=='string'||!/^[-.A-Za-z0-9_]{1,100}\/[-.A-Za-z0-9_]{1,100}$/.test(repositoryName))throw fail(400,'Invalid repository');
 if(kind==='ping')return null;
 let data,externalId,status,label;
 if(kind==='workflow_run'){
  if(!['requested','in_progress','completed'].includes(payload.action))throw fail(400,'Unsupported action');
  data=payload.workflow_run;externalId=numericId(data?.id);
  const states=['queued','requested','waiting','pending','in_progress','completed'];
  const conclusions=['success','failure','cancelled','skipped','timed_out','action_required','neutral','stale','startup_failure'];
  if(!states.includes(data?.status)||data.status==='completed'&&!conclusions.includes(data.conclusion))throw fail(400,'Invalid workflow status');
  status=data.status==='completed'?data.conclusion:data.status;
  label=cleanLabel(data.name,200)||'Workflow run';
 }else if(kind==='pull_request'){
  if(!['opened','reopened','synchronize','closed','ready_for_review','converted_to_draft'].includes(payload.action))throw fail(400,'Unsupported action');
  data=payload.pull_request;externalId=numericId(data?.number??payload.number);
  if(!['open','closed'].includes(data?.state)||typeof data.merged!=='boolean')throw fail(400,'Invalid pull request state');
  status=data.merged?'merged':data.state==='closed'?'closed':data.draft?'draft':'open';
  label='Pull request #'+externalId; // No repository PR descriptions or private diff content.
 }else throw fail(400,'Unsupported event');
 const providerAt=new Date(data?.updated_at);
 if(!externalId||!Number.isFinite(+providerAt)||+providerAt>now+300000||+providerAt<now-30*86400000)throw fail(400,'Invalid or expired event');
 return {repositoryId:expectedRepositoryId,repositoryName,eventKind:kind,externalId,label,status,providerAt};
}
const configured=()=>parseGitHubHooks(process.env.PROJECTHUB_GITHUB_WEBHOOKS_JSON);
export function createGitHubReceiver({db=prisma,hooks=configured}={}){
 return async app=>{
  // Encapsulated raw parser: signatures are verified before JSON decode.
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json',{parseAs:'buffer',bodyLimit:512*1024},(_req,body,done)=>done(null,body));
  app.post('/:hookId', {bodyLimit:512*1024},async(req,reply)=>{
   try{
    const hook=hooks().find(h=>h.hookId===req.params.hookId);
    if(!hook||!signatureMatches(req.body,hook.secret,req.headers['x-hub-signature-256']))throw fail(401,'Webhook authentication failed');
    const deliveryId=req.headers['x-github-delivery'],kind=req.headers['x-github-event'];
    if(typeof deliveryId!=='string'||!deliveryPattern.test(deliveryId)||typeof kind!=='string')throw fail(400,'Invalid delivery metadata');
    let payload;try{payload=JSON.parse(req.body.toString('utf8'))}catch{throw fail(400,'Invalid JSON')}
    const event=normalizeGitHubEvent(kind,payload,hook.repositoryId);
    const project=await db.project.findFirst({where:{companyId:hook.companyId,id:hook.projectId,deletedAt:null},select:{id:true}});
    if(!project)throw fail(404,'Webhook target unavailable');
    if(!event)return reply.code(200).send({ok:true});
    const payloadDigest=createHash('sha256').update(req.body).digest('hex');
    try{
     await db.projectGitHubEvent.create({data:{companyId:hook.companyId,projectId:hook.projectId,hookId:hook.hookId,deliveryId,payloadDigest,...event}});
    }catch(e){if(e.code!=='P2002')throw e;return reply.code(200).send({ok:true,duplicate:true})}
    return reply.code(202).send({ok:true});
   }catch(e){
    if(e.statusCode)return reply.code(e.statusCode).send(errorResponse('GITHUB_WEBHOOK',e.message));
    req.log.warn({code:e.code},'GitHub webhook unavailable');return reply.code(503).send(errorResponse('GITHUB_WEBHOOK','Webhook unavailable'));
   }
  });
 };
}
export function createGitHubActivity({db=prisma,access=getWorkspaceAccess,hooks=configured}={}){
 return async app=>{
  app.get('/:projectId/github-activity',{preHandler:[app.authenticate]},async(req,reply)=>{
   try{
    const a=await access(db,req.user,req.params.projectId);
    if(!a?.canReadGitHub)return reply.code(404).send(errorResponse('NOT_FOUND','Project workspace unavailable'));
    const where={companyId:a.project.companyId,projectId:a.project.id};
    const events=await db.projectGitHubEvent.findMany({where,select:{id:true,repositoryName:true,eventKind:true,externalId:true,label:true,status:true,providerAt:true,receivedAt:true},orderBy:[{providerAt:'desc'},{receivedAt:'desc'},{id:'desc'}],take:101});
    return successResponse({events:events.slice(0,100),limited:events.length>100,configured:hooks().some(h=>h.companyId===where.companyId&&h.projectId===where.projectId)});
   }catch(e){req.log.warn({code:e.code},'GitHub activity unavailable');return reply.code(503).send(errorResponse('UNAVAILABLE','GitHub activity unavailable'))}
  });
 };
}
