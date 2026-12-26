import {z} from 'zod';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {getWorkspaceAccess} from './access.js';
import {serializableTransaction} from './board.js';
import {createTenantAuditLog,createTenantNotification} from '../shared/tenant.helpers.js';

export const taskRuleStatuses=['BLOCKED','IN_REVIEW','COMPLETED'];
export const ruleInput=z.object({status:z.enum(taskRuleStatuses),notifyOwner:z.boolean(),notifyAssignee:z.boolean(),expectedVersion:z.number().int().min(1).max(2147483646).nullable()}).strict();
const select={id:true,status:true,notifyOwner:true,notifyAssignee:true,version:true};
const scope=a=>({companyId:a.project.companyId,projectId:a.project.id});
const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const statusLabels={BLOCKED:'blocked',IN_REVIEW:'in review',COMPLETED:'completed'};

export function ruleRecipients(rule,ownerId,assigneeId){
 return [...new Set([rule.notifyOwner?ownerId:null,rule.notifyAssignee?assigneeId:null].filter(Boolean))];
}

// All notification writes occur in the same serializable transaction as the successful move.
// Recheck live access for each selected member. A generic notification avoids persisting confidential task text.
export async function applyTaskRules(tx,a,actor,old,saved,{access=getWorkspaceAccess}={}){
 if(!saved||old.status===saved.status||!taskRuleStatuses.includes(saved.status))return 0;
 const where=scope(a);
 const rule=await tx.projectTaskRule.findFirst({where:{...where,status:saved.status},select});
 if(!rule||(!rule.notifyOwner&&!rule.notifyAssignee))return 0;
 let delivered=0;
 for(const id of ruleRecipients(rule,a.project.ownerId,saved.assignedToId)){
  const user=await tx.user.findFirst({where:{id,companyId:where.companyId,status:'ACTIVE',deletedAt:null,OR:[{id:a.project.ownerId},{projectMemberships:{some:{...where,isActive:true,leftAt:null}}}]},select:{id:true,companyId:true}});
  if(!user)continue;
  const grant=await access(tx,{...user,scope:'TENANT'},where.projectId);
  if(!grant?.canReadTasks||(grant.scope!=='project'&&saved.assignedToId!==id))continue;
  await createTenantNotification({companyId:where.companyId,recipientId:id,type:'AUTOMATION_ALERT',title:'Project task status changed',message:'An authorized task moved to '+statusLabels[saved.status]+'. Open your project workspace for current details.',entityType:'Task',entityId:saved.id},tx);
  delivered++;
 }
 await createTenantAuditLog({companyId:where.companyId,actorUserId:actor.id,action:'PROJECT_TASK_RULE_APPLIED',entityType:'ProjectTaskRule',entityId:rule.id,newValues:{status:saved.status,taskId:saved.id,delivered}},tx);
 return delivered;
}

export function createTaskRuleRoutes({db=prisma,access=getWorkspaceAccess}={}){
 return async app=>{
  const guard={preHandler:[app.authenticate]};
  const load=async(tx,req)=>{
   const a=await access(tx,req.user,req.params.projectId);
   if(!a?.canManageRules)throw problem(404,'Workflow rules unavailable');
   return a;
  };
  const run=fn=>async(req,reply)=>{
   try{return await fn(req,reply)}catch(e){
    if(['P2002','P2025','P2034'].includes(e.code))return reply.code(409).send(errorResponse('CONFLICT','Rule changed; refresh'));
    if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('RULE_ERROR',e.message));
    req.log.error({code:e.code},'Project task rule operation failed');return reply.code(503).send(errorResponse('RULE_ERROR','Workflow rules unavailable'));
   }
  };
  app.get('/:projectId/task-rules',guard,run(async req=>{
   const a=await load(db,req);
   const rows=await db.projectTaskRule.findMany({where:scope(a),select,take:3});
   return successResponse({rules:taskRuleStatuses.map(status=>rows.find(r=>r.status===status)||{status,notifyOwner:false,notifyAssignee:false,version:null})});
  }));
  app.put('/:projectId/task-rules',guard,run(async(req,reply)=>{
   const parsed=ruleInput.safeParse(req.body);if(!parsed.success)throw problem(400,'Invalid rule input');
   const {status,notifyOwner,notifyAssignee,expectedVersion}=parsed.data;
   const rule=await serializableTransaction(db,async tx=>{
    const a=await load(tx,req);
    const where={...scope(a),status};
    const current=await tx.projectTaskRule.findFirst({where,select});
    if((current?.version??null)!==expectedVersion)throw problem(409,'Rule changed; refresh');
    if(current?.version===2147483647)throw problem(409,'Rule version limit reached');
    const rule=current?await tx.projectTaskRule.update({where:{id:current.id,...where,version:expectedVersion},data:{notifyOwner,notifyAssignee,version:{increment:1}},select}):await tx.projectTaskRule.create({data:{...where,notifyOwner,notifyAssignee},select});
    await createTenantAuditLog({companyId:a.project.companyId,actorUserId:req.user.id,action:'PROJECT_TASK_RULE_SET',entityType:'ProjectTaskRule',entityId:rule.id,newValues:{status,notifyOwner,notifyAssignee,version:rule.version}},tx);
    return rule;
   });
   return reply.send(successResponse({rule}));
  }));
 };
}
export default createTaskRuleRoutes();
