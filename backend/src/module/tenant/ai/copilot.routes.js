import { z } from 'zod';
import { getWorkspaceAccess } from '../workspace/access.js';
import { prisma } from '../../../config/prisma.js';
import { requireTenantPermission } from '../shared/tenant.helpers.js';
import { AI_ACTIONS, generateDraft } from './copilot.engine.js';
import { successResponse, errorResponse } from '../../../utils/response.js';

const input=z.object({action:z.enum(Object.keys(AI_ACTIONS)),notes:z.string().max(4000).default(''),useExternal:z.boolean().default(false)}).strict();
const uuid=z.string().uuid();
const config=()=>({external:process.env.PROJECTHUB_AI_EXTERNAL==='true' && Boolean(process.env.OPENAI_API_KEY),model:process.env.PROJECTHUB_AI_MODEL||'gpt-4o-mini'});
async function ownedProject(db,user,id,access) {
  if(!uuid.safeParse(id).success) return null;
  const a=await access(db,user,id);
  if(!a||(!a.owner&&!a.admin))return null;
  const project=await db.project.findFirst({where:{id,companyId:user.companyId,deletedAt:null,...(!a.admin?{ownerId:user.id}:{})},
    select:{id:true,companyId:true,name:true,code:true,description:true,stage:true,status:true,targetEndDate:true}});
  return project?{...project,canReadTasks:a.canReadTasks,canReadQa:a.canReadQa}:null;
}
async function reserveBudget(db,companyId,userId,{metricPrefix,userLimit,tenantLimit}) {
  const now=new Date(),windowStart=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())),windowEnd=new Date(+windowStart+86400000);
  return db.$transaction(async tx=>{
    for(const [metric,limit] of [[metricPrefix+':tenant',BigInt(tenantLimit)],[metricPrefix+':user:'+userId,BigInt(userLimit)]]){
      const key={companyId,metric,windowStart};
      await tx.aIRateLimit.upsert({where:{companyId_metric_windowStart:key},create:{...key,windowEnd,limitValue:limit,currentValue:0n},update:{}});
      const result=await tx.aIRateLimit.updateMany({where:{...key,currentValue:{lt:limit}},data:{currentValue:{increment:1n}}});
      if(!result.count){const e=new Error('Daily Copilot quota reached');e.statusCode=429;throw e;}
    }
  });
}
export function reserveQuota(db,companyId,userId){
 return reserveBudget(db,companyId,userId,{metricPrefix:'copilot',userLimit:25,tenantLimit:100});
}
// Separate, deliberately configurable embedding-batch budget. Never remove spending limits.
export function corpusBudget(env=process.env){
 const bounded=(name,fallback,max)=>{const value=env[name]??String(fallback);if(!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<1||Number(value)>max)throw Error('Invalid corpus budget configuration');return Number(value)};
 const userLimit=bounded('PROJECTHUB_RAG_CORPUS_USER_DAILY_BATCHES',25,2048),tenantLimit=bounded('PROJECTHUB_RAG_CORPUS_TENANT_DAILY_BATCHES',100,8192);
 if(tenantLimit<userLimit)throw Error('Invalid corpus tenant budget');
 return {metricPrefix:'rag-corpus',userLimit,tenantLimit};
}
export function reserveCorpusQuota(db,companyId,userId){return reserveBudget(db,companyId,userId,corpusBudget())}
export function createCopilotRoutes({db=prisma,permission=requireTenantPermission,generate=generateDraft,access=getWorkspaceAccess}={}) {
 return async function(fastify) {
  const guard=[fastify.authenticate,permission('projects.read')];
  fastify.get('/capabilities',{preHandler:guard},async()=>successResponse({actions:AI_ACTIONS,externalAvailable:config().external,limits:{perUserDaily:25,perTenantDaily:100},access:'Project owner or tenant admin'}));
  fastify.get('/projects/:projectId/history',{preHandler:guard},async(req,reply)=>{
    const p=await ownedProject(db,req.user,req.params.projectId,access);
    if(!p)return reply.code(404).send(errorResponse('NOT_FOUND','Project unavailable to this user'));
    const history=await db.aIRequest.findMany({where:{companyId:req.user.companyId,projectId:p.id,userId:req.user.id},select:{id:true,action:true,provider:true,status:true,createdAt:true,completedAt:true,totalTokens:true},orderBy:{createdAt:'desc'},take:30});
    return successResponse({history});
  });
  fastify.post('/projects/:projectId/draft',{preHandler:guard},async(req,reply)=>{
    const parsed=input.safeParse(req.body);
    if(!parsed.success)return reply.code(400).send(errorResponse('INVALID_INPUT','Select a valid action and provide notes under 4,000 characters.'));
    const p=await ownedProject(db,req.user,req.params.projectId,access);
    if(!p)return reply.code(404).send(errorResponse('NOT_FOUND','Project unavailable to this user'));
    const {action,notes,useExternal}=parsed.data,cfg=config();
    const provider=useExternal&&action!=='risk'?'openai':'local';
    if(provider==='openai'&&!cfg.external)return reply.code(503).send(errorResponse('AI_DISABLED','External AI is not enabled. Use local mode.'));
    try {await reserveQuota(db,p.companyId,req.user.id);} catch(e) {
      if(e.statusCode===429)return reply.code(429).send(errorResponse('AI_QUOTA',e.message));
      req.log.error('Copilot quota unavailable');
      return reply.code(503).send(errorResponse('AI_UNAVAILABLE','Copilot quota service unavailable'));
    }
    const request=await db.aIRequest.create({data:{companyId:p.companyId,userId:req.user.id,projectId:p.id,provider,model:provider==='openai'?cfg.model:'rules-v1',action,status:'PROCESSING',startedAt:new Date()}});
    try {
      const [tasks,defects]=await Promise.all([
        p.canReadTasks?db.task.findMany({where:{companyId:p.companyId,projectId:p.id,deletedAt:null},select:{title:true,status:true,priority:true,dueDate:true},orderBy:{updatedAt:'desc'},take:101}):[],
        p.canReadQa?db.defect.findMany({where:{companyId:p.companyId,projectId:p.id},select:{title:true,severity:true,status:true},orderBy:{updatedAt:'desc'},take:101}):[]
      ]);
      const draft=await generate({action,snapshot:{...p,tasks,defects,sampled:tasks.length>100||defects.length>100},notes,provider,model:cfg.model,apiKey:process.env.OPENAI_API_KEY});
      await db.aIRequest.update({where:{id:request.id},data:{status:'COMPLETED',completedAt:new Date(),...draft.usage}});
      return successResponse({...draft,requestId:request.id},'Draft created. Review required.');
    } catch(e) {
      // Persist only request metadata, never provider inputs, notes or output.
      await db.aIRequest.update({where:{id:request.id},data:{status:'FAILED',completedAt:new Date(),errorMessage:'Draft generation failed'}}).catch(()=>{});
      req.log.warn('Copilot draft generation failed');
      return reply.code(502).send(errorResponse('AI_FAILED','Draft could not be generated. Please retry or use local mode.'));
    }
  });
 };
}
export default createCopilotRoutes();
