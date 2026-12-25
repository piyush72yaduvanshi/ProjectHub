// Project-level QA authorization and transactionally recorded test evidence.
// The legacy URLs are retained; all lookups and mutations now use the same
// tenant/member/explicit-deny policy as the agile workspace.
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../../config/prisma.js';
import { successResponse,errorResponse } from '../../../utils/response.js';
import { createTenantAuditLog } from '../shared/tenant.helpers.js';
import { getWorkspaceAccess,isUuid } from '../workspace/access.js';
import { serializableTransaction } from '../workspace/board.js';

const uuid=z.string().uuid(), title=z.string().trim().min(2).max(200), note=z.string().trim().max(4000), notes=note.default('');
const priority=z.enum(['LOW','MEDIUM','HIGH','CRITICAL']);
export const qaInputs={
 testCase:z.object({title,description:notes,priority:priority.default('MEDIUM'),testSteps:z.array(z.string().trim().min(1).max(1000)).min(1).max(50).default(['Verify feature']),expectedResult:notes}).strict(),
 run:z.object({name:title.default('QA Regression Run'),environment:z.string().trim().min(1).max(80).default('STAGING'),testCaseIds:z.array(uuid).max(100).default([])}).strict().refine(x=>new Set(x.testCaseIds).size===x.testCaseIds.length),
 execution:z.object({testCaseId:uuid,result:z.enum(['PASS','FAIL','BLOCKED','SKIPPED','PASSED','FAILED']).transform(x=>({PASSED:'PASS',FAILED:'FAIL'}[x]||x)),actualResult:notes,notes}).strict(),
 defect:z.object({title,description:notes,severity:priority.default('MEDIUM'),assigneeId:uuid.nullable().default(null),stepsToReproduce:z.array(z.string().max(1000)).max(50).default([]),expectedResult:notes,actualResult:notes}).strict(),
 defectUpdate:z.object({status:z.enum(['OPEN','ASSIGNED','IN_PROGRESS','FIXED','READY_FOR_RETEST','VERIFIED','REOPENED','CLOSED','WONT_FIX']).optional(),assigneeId:uuid.nullable().optional()}).strict().refine(x=>Object.keys(x).length>0),
 signoff:z.object({status:z.enum(['APPROVED','REJECTED']).default('APPROVED'),comments:notes,testRunId:uuid.optional()}).strict(),
 finish:z.object({}).strict()
};
export const qaScope=a=>({companyId:a.project.companyId,projectId:a.project.id});
const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const validate=(schema,body)=>{const p=schema.safeParse(body||{});if(!p.success)throw problem(400,'Invalid QA fields');return p.data};
const idCheck=id=>{if(!isUuid(id))throw problem(404,'QA record unavailable');return id};
export async function requireQaAccess(db,actor,projectId,capability='canReadQa',access=getWorkspaceAccess){
 const a=await access(db,actor,idCheck(projectId));
 if(!a?.canReadQa)throw problem(404,'QA project unavailable');
 if(!a[capability])throw problem(403,'QA permission and project edit access required');
 return a;
}
// A completed run is evidence for its selected cases, not a claim of total code coverage.
export async function qaEvidence(db,scope,runId){
 const run=await db.testRun.findFirst({where:{...scope,...(runId?{id:runId}:{})},orderBy:[{createdAt:'desc'},{id:'asc'}],select:{id:true,status:true,completedAt:true}});
 if(!run||run.status!=='COMPLETED')return {run:null,total:0,passed:0,invalid:0,ready:false};
 const [counts,invalid]=await Promise.all([
  db.testExecution.groupBy({by:['result'],where:{companyId:scope.companyId,testRunId:run.id,testCase:{...scope,deletedAt:null,status:'ACTIVE'}},_count:{_all:true}}),
  db.testExecution.count({where:{testRunId:run.id,OR:[{companyId:{not:scope.companyId}},{NOT:{testCase:{...scope,deletedAt:null,status:'ACTIVE'}}}]}})
 ]);
 const total=counts.reduce((n,r)=>n+r._count._all,0),passed=counts.find(r=>r.result==='PASS')?._count._all||0;
 return {run,total,passed,invalid,ready:total>0&&passed===total&&invalid===0};
}
export async function assertQaReady(db,scope,runId){
 const evidence=await qaEvidence(db,scope,runId);
 if(!evidence.ready)throw problem(409,'A completed QA run with passing active test cases and no failed, skipped or unrun cases is required');
 const open=await db.defect.count({where:{...scope,status:{notIn:['VERIFIED','CLOSED']}}});
 if(open)throw problem(409,'QA exit criteria unmet: unresolved or unverified defects remain');
 return evidence;
}
const audit=(tx,a,user,action,entityType,entityId,newValues)=>createTenantAuditLog({companyId:a.project.companyId,actorUserId:user.id,action,entityType,entityId,newValues},tx);
async function member(tx,a,id){
 if(!id)return;
 if(!await tx.user.findFirst({where:{id,companyId:a.project.companyId,status:'ACTIVE',deletedAt:null,OR:[{id:a.project.ownerId},{projectMemberships:{some:{...qaScope(a),isActive:true,leftAt:null}}}]},select:{id:true}}))throw problem(400,'Assignee must be an active member of this project');
}
export function createQaRoutes({db=prisma,access=getWorkspaceAccess}={}){
 return async function(fastify){
  const guard={preHandler:[fastify.authenticate]};
  const run=fn=>async(req,reply)=>{try{return await fn(req,reply)}catch(e){
   if(e.code==='P2034'||e.code==='P2002')return reply.code(409).send(errorResponse('CONFLICT','Concurrent QA change. Refresh and retry.'));
   if(e.statusCode&&e.statusCode<500)return reply.code(e.statusCode).send(errorResponse('QA_REQUEST',e.message));
   req.log.error({code:e.code},'QA operation failed');return reply.code(500).send(errorResponse('QA_ERROR','QA operation failed'));
  }};
  const scoped=(tx,req,projectId,cap)=>requireQaAccess(tx,req.user,projectId,cap,access);
  const tx=fn=>serializableTransaction(db,fn);
  fastify.get('/projects/:projectId/qa',guard,run(async(req)=>{
   const a=await scoped(db,req,req.params.projectId,'canReadQa'),scope=qaScope(a);
   const orderBy=[{createdAt:'desc'},{id:'asc'}];
   const [testCases,testRuns,defects,signoffs]=await Promise.all([
    db.testCase.findMany({where:{...scope,deletedAt:null},orderBy,take:101}),
    db.testRun.findMany({where:scope,orderBy,take:31,include:{executions:{where:{companyId:scope.companyId,testCase:{...scope,deletedAt:null}},orderBy:{id:'asc'},take:101,include:{testCase:{select:{testCaseKey:true,title:true}}}}}}),
    db.defect.findMany({where:scope,orderBy,take:101,select:{id:true,title:true,description:true,severity:true,status:true,assigneeId:true,createdAt:true,updatedAt:true}}),
    db.qASignoff.findMany({where:scope,orderBy,take:31})
   ]);
   const limited=testCases.length>100||testRuns.length>30||defects.length>100||signoffs.length>30||testRuns.some(r=>r.executions.length>100);
   return successResponse({testCases:testCases.slice(0,100),testRuns:testRuns.slice(0,30).map(r=>({...r,executions:r.executions.slice(0,100)})),defects:defects.slice(0,100),signoffs:signoffs.slice(0,30),limited,capabilities:{manage:a.canManageQa,signoff:a.canSignoffQa}});
  }));
  fastify.post('/projects/:projectId/test-cases',guard,run(async(req,reply)=>{
   const input=validate(qaInputs.testCase,req.body);
   const testCase=await tx(async t=>{
    const a=await scoped(t,req,req.params.projectId,'canManageQa');
    const row=await t.testCase.create({data:{...qaScope(a),...input,status:'ACTIVE',testCaseKey:'TC-'+randomUUID().slice(0,12).toUpperCase(),createdById:req.user.id}});
    await audit(t,a,req.user,'QA_CASE_CREATED','TestCase',row.id,{});return row;
   });return reply.code(201).send(successResponse({testCase}));
  }));
  fastify.post('/projects/:projectId/test-runs',guard,run(async(req,reply)=>{
   const {testCaseIds,...input}=validate(qaInputs.run,req.body);
   const testRun=await tx(async t=>{
    const a=await scoped(t,req,req.params.projectId,'canManageQa'),scope=qaScope(a);
    if(testCaseIds.length&&await t.testCase.count({where:{...scope,id:{in:testCaseIds},deletedAt:null,status:'ACTIVE'}})!==testCaseIds.length)throw problem(400,'Select active test cases from this project');
    const row=await t.testRun.create({data:{...scope,...input,status:'RUNNING',startedAt:new Date(),createdById:req.user.id}});
    if(testCaseIds.length)await t.testExecution.createMany({data:testCaseIds.map(testCaseId=>({companyId:scope.companyId,testRunId:row.id,testCaseId,executedById:req.user.id,result:'NOT_RUN'}))});
    await audit(t,a,req.user,'QA_RUN_STARTED','TestRun',row.id,{selectedCases:testCaseIds.length});return row;
   });return reply.code(201).send(successResponse({testRun}));
  }));
  fastify.post('/test-runs/:runId/execute',guard,run(async(req)=>{
   const runId=idCheck(req.params.runId),input=validate(qaInputs.execution,req.body);
   const execution=await tx(async t=>{
    const testRun=await t.testRun.findFirst({where:{id:runId,companyId:req.user.companyId},select:{projectId:true,status:true}});
    if(!testRun)throw problem(404,'QA run unavailable');
    const a=await scoped(t,req,testRun.projectId,'canManageQa'),scope=qaScope(a);
    if(testRun.status!=='RUNNING')throw problem(409,'Only running test runs accept results');
    if(!await t.testCase.findFirst({where:{...scope,id:input.testCaseId,status:'ACTIVE',deletedAt:null},select:{id:true}}))throw problem(404,'Test case unavailable');
    const existing=await t.testExecution.findUnique({where:{testRunId_testCaseId:{testRunId:runId,testCaseId:input.testCaseId}},select:{id:true,companyId:true}});
    if(existing&&existing.companyId!==scope.companyId)throw problem(409,'Inconsistent test execution scope; contact an administrator');
    if(!existing&&await t.testExecution.count({where:{companyId:scope.companyId,testRunId:runId}})>=100)throw problem(409,'Run limit: 100 test cases');
    const patch={...input,executedById:req.user.id,executedAt:new Date()};
    const row=existing?await t.testExecution.update({where:{id:existing.id,companyId:scope.companyId},data:{result:patch.result,actualResult:patch.actualResult,notes:patch.notes,executedById:patch.executedById,executedAt:patch.executedAt}}):await t.testExecution.create({data:{companyId:scope.companyId,testRunId:runId,...patch}});
    await audit(t,a,req.user,'QA_RESULT_RECORDED','TestExecution',row.id,{result:row.result});return row;
   });return successResponse({execution});
  }));
  fastify.post('/test-runs/:runId/complete',guard,run(async(req)=>{
   const runId=idCheck(req.params.runId);validate(qaInputs.finish,req.body);
   const testRun=await tx(async t=>{
    const row=await t.testRun.findFirst({where:{id:runId,companyId:req.user.companyId},select:{projectId:true,status:true}});
    if(!row)throw problem(404,'QA run unavailable');
    const a=await scoped(t,req,row.projectId,'canManageQa'),scope=qaScope(a);
    if(row.status!=='RUNNING')throw problem(409,'Run is not in progress');
    const where={companyId:scope.companyId,testRunId:runId,testCase:{...scope,deletedAt:null,status:'ACTIVE'}};
    const [total,pending,invalid]=await Promise.all([t.testExecution.count({where}),t.testExecution.count({where:{...where,result:'NOT_RUN'}}),t.testExecution.count({where:{testRunId:runId,OR:[{companyId:{not:scope.companyId}},{NOT:{testCase:{...scope,deletedAt:null,status:'ACTIVE'}}}]}})]);
    if(!total||pending||invalid)throw problem(409,'Run needs valid active cases with every result recorded');
    const updated=await t.testRun.update({where:{id:runId,companyId:scope.companyId,projectId:scope.projectId,status:'RUNNING'},data:{status:'COMPLETED',completedAt:new Date()}});
    await audit(t,a,req.user,'QA_RUN_COMPLETED','TestRun',runId,{total});return updated;
   });return successResponse({testRun});
  }));
  fastify.post('/projects/:projectId/defects',guard,run(async(req,reply)=>{
   const input=validate(qaInputs.defect,req.body);
   const defect=await tx(async t=>{
    const a=await scoped(t,req,req.params.projectId,'canManageQa');await member(t,a,input.assigneeId);
    const row=await t.defect.create({data:{...qaScope(a),...input,description:input.description||input.title,status:input.assigneeId?'ASSIGNED':'OPEN',reporterId:req.user.id}});
    if(input.assigneeId){const n=await t.notification.create({data:{companyId:a.project.companyId,recipientId:input.assigneeId,type:'DEFECT_ASSIGNED',priority:input.severity==='CRITICAL'?'HIGH':'NORMAL',title:'Defect assigned: '+row.title,message:'Severity: '+row.severity,entityType:'Defect',entityId:row.id}});await t.notificationDelivery.create({data:{companyId:a.project.companyId,notificationId:n.id,channel:'IN_APP',status:'SENT',sentAt:new Date()}})}
    await audit(t,a,req.user,'DEFECT_CREATED','Defect',row.id,{severity:row.severity});return row;
   });return reply.code(201).send(successResponse({defect}));
  }));
  fastify.patch('/defects/:defectId',guard,run(async(req)=>{
   const defectId=idCheck(req.params.defectId),input=validate(qaInputs.defectUpdate,req.body);
   const defect=await tx(async t=>{
    const row=await t.defect.findFirst({where:{id:defectId,companyId:req.user.companyId},select:{projectId:true,status:true,assigneeId:true}});
    if(!row)throw problem(404,'Defect unavailable');
    const a=await scoped(t,req,row.projectId,'canManageQa');await member(t,a,input.assigneeId);
    const transitions={OPEN:['ASSIGNED','IN_PROGRESS','WONT_FIX'],ASSIGNED:['OPEN','IN_PROGRESS','WONT_FIX'],IN_PROGRESS:['FIXED','OPEN','WONT_FIX'],FIXED:['READY_FOR_RETEST','REOPENED'],READY_FOR_RETEST:['VERIFIED','REOPENED'],VERIFIED:['CLOSED','REOPENED'],CLOSED:['REOPENED'],REOPENED:['ASSIGNED','IN_PROGRESS','WONT_FIX'],WONT_FIX:['REOPENED']};
    if(input.status&&input.status!==row.status&&!transitions[row.status]?.includes(input.status))throw problem(409,'Defect status transition not allowed');
    const result=await t.defect.update({where:{id:defectId,...qaScope(a)},data:{...input,...(input.status==='FIXED'?{fixedAt:new Date()}:{}),...(input.status==='VERIFIED'?{verifiedAt:new Date()}:{}),...(input.status==='REOPENED'?{fixedAt:null,verifiedAt:null}:{})}});
    await audit(t,a,req.user,'DEFECT_UPDATED','Defect',defectId,{status:result.status});return result;
   });return successResponse({defect});
  }));
  fastify.post('/projects/:projectId/qa-signoff',guard,run(async(req,reply)=>{
   const input=validate(qaInputs.signoff,req.body);
   const signoff=await tx(async t=>{
    const a=await scoped(t,req,req.params.projectId,'canSignoffQa'),scope=qaScope(a);
    const evidence=input.status==='APPROVED'?await assertQaReady(t,scope,input.testRunId):null;
    if(input.testRunId&&!await t.testRun.findFirst({where:{...scope,id:input.testRunId},select:{id:true}}))throw problem(404,'QA run unavailable');
    const row=await t.qASignoff.create({data:{...scope,...input,testRunId:evidence?.run.id||input.testRunId||null,requestedById:req.user.id,reviewedById:req.user.id,signedAt:input.status==='APPROVED'?new Date():null}});
    await audit(t,a,req.user,'QA_SIGNOFF_'+input.status,'QASignoff',row.id,{testRunId:evidence?.run.id||null});return row;
   });return reply.code(201).send(successResponse({signoff}));
  }));
 };
}
export default createQaRoutes();
