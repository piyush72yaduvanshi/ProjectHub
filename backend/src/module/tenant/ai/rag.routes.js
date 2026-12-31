import {canReadLearningLibrary,automationReportSelect,learningResourceSelect,automationEvidence,learningEvidence} from './quality-learning.evidence.js';
import { z } from 'zod';
import { prisma } from '../../../config/prisma.js';
import { successResponse,errorResponse } from '../../../utils/response.js';
import { getWorkspaceAccess } from '../workspace/access.js';
import { boardMetrics } from '../workspace/board.js';
import { blockedQuestion,extractAnswer,composeWithModel } from './rag.engine.js';
import { semanticAnswer } from './semantic.engine.js';
import {indexedSemanticAnswer,clearVectorCache} from './vector-cache.js';
import {collectCorpusPages} from './corpus-pages.js';
import {pagedCorpusStatus,indexPagedCorpusBatch,searchPagedCorpus,validatePagedCitations} from './paged-corpus.engine.js';
import { reserveQuota,reserveCorpusQuota } from './copilot.routes.js';
const input=z.object({question:z.string().trim().min(3).max(1200),useExternal:z.boolean().default(false),useSemantic:z.boolean().default(false),usePersistent:z.boolean().default(false),useCorpus:z.boolean().default(false)}).strict();
const enabled=()=>process.env.PROJECTHUB_RAG_EXTERNAL==='true'&&process.env.PROJECTHUB_AI_EXTERNAL==='true'&&Boolean(process.env.OPENAI_API_KEY);
const semanticEnabled=()=>enabled()&&process.env.PROJECTHUB_RAG_EMBEDDINGS==='true';
const persistentEnabled=()=>semanticEnabled()&&process.env.PROJECTHUB_RAG_VECTOR_CACHE==='true'&&(process.env.PROJECTHUB_RAG_EMBEDDING_MODEL||'text-embedding-3-small')==='text-embedding-3-small';
const corpusEnabled=()=>persistentEnabled()&&process.env.PROJECTHUB_RAG_CORPUS==='true';
const corpusConsent=z.object({consent:z.literal(true)}).strict();
const date=v=>v?new Date(v).toISOString().slice(0,10):'not recorded';
const documentText=v=>typeof v==='string'?v:typeof v?.content==='string'?v.content:typeof v?.content?.text==='string'?v.content.text:'';
export async function collectEvidence(db,a){
 const limits=[200,100,20,50,30,30,30];
 const [taskLimit,defectLimit,docLimit,designLimit,epicLimit,releaseLimit,runLimit]=limits;
 const reportLimit=30,resourceLimit=20;
 const where={companyId:a.project.companyId,projectId:a.project.id};
 const [tasks,defects,docs,designs,epics,releases,runs,reports,resources]=await Promise.all([
  a.canReadTasks?db.task.findMany({where:a.taskWhere,select:{id:true,title:true,description:true,status:true,priority:true,dueDate:true,storyPoints:true},orderBy:[{updatedAt:'desc'},{id:'asc'}],take:taskLimit+1}):[],
  a.canReadQa?db.defect.findMany({where,select:{id:true,title:true,description:true,severity:true,status:true},orderBy:[{updatedAt:'desc'},{id:'asc'}],take:defectLimit+1}):[],
  a.canReadDocs?db.projectDocument.findMany({where:{...where,deletedAt:null,status:{in:['PUBLISHED','LOCKED']},publishedVersionId:{not:null}},select:{id:true,title:true,publishedVersionId:true},orderBy:{id:"asc"},take:docLimit+1}):[],
  a.canReadDesigns?db.design.findMany({where,select:{id:true,name:true,status:true,description:true},orderBy:[{updatedAt:'desc'},{id:'asc'}],take:designLimit+1}):[],
  a.canReadDelivery?db.deliveryEpic.findMany({where,select:{id:true,name:true,goal:true,dueDate:true},orderBy:[{updatedAt:'desc'},{id:'asc'}],take:epicLimit+1}):[],
  a.canReadDelivery?db.deliveryRelease.findMany({where,select:{id:true,version:true,status:true,targetDate:true,releasedAt:true},orderBy:[{updatedAt:'desc'},{id:'asc'}],take:releaseLimit+1}):[],
  a.canReadQa&&a.canReadDelivery?db.testRun.findMany({where,select:{id:true,name:true,status:true,completedAt:true},orderBy:[{updatedAt:'desc'},{id:'asc'}],take:runLimit+1}):[],
  a.canReadQa?db.projectAutomationReport.findMany({where,select:automationReportSelect,orderBy:[{finishedAt:'desc'},{id:'asc'}],take:reportLimit+1}):[],
  canReadLearningLibrary(a)?db.projectLearningResource.findMany({where:{...where,archived:false},select:learningResourceSelect,orderBy:[{createdAt:'desc'},{id:'asc'}],take:resourceLimit+1}):[],
 ]);
 const versions=docs.length?await db.documentVersion.findMany({where:{companyId:where.companyId,id:{in:docs.slice(0,docLimit).map(d=>d.publishedVersionId)},status:'PUBLISHED',document:{...where,deletedAt:null,status:{in:['PUBLISHED','LOCKED']}}},select:{id:true,documentId:true,versionNumber:true,compiledContent:true},take:docLimit}):[];
 const p=a.project, visible=tasks.slice(0,taskLimit),m=boardMetrics(visible);
 const sampled=tasks.length>taskLimit||defects.length>defectLimit||docs.length>docLimit||designs.length>designLimit||epics.length>epicLimit||releases.length>releaseLimit||runs.length>runLimit||reports.length>reportLimit||resources.length>resourceLimit;
 const records=[{type:'project',id:p.id,title:p.name,text:'Project '+p.code+' stage '+p.stage+'; status '+p.status+'; target deadline '+date(p.targetEndDate)+'.'}];
 if(a.canReadTasks)records.push({type:'metrics',id:p.id,title:'Task progress, overdue and blocked work',text:'Visible '+a.scope+' task snapshot: '+m.done+' of '+m.total+' non-cancelled tasks completed; '+m.blocked+' blocked; '+m.overdue+' overdue; '+m.completedPoints+' of '+m.points+' story points complete.'+(sampled?' Partial recent-record snapshot.':'')});
 records.push(...visible.map(t=>({type:'task',id:t.id,title:t.title,text:'Task status '+t.status+'; priority '+t.priority+'; due date '+date(t.dueDate)+'. '+(t.description||'')})));
 records.push(...defects.slice(0,defectLimit).map(d=>({type:'defect',id:d.id,title:d.title,text:'Defect status '+d.status+'; severity '+d.severity+'. '+d.description})));
 records.push(...designs.slice(0,designLimit).map(d=>({type:'design',id:d.id,title:d.name,text:'Design status '+d.status+'. '+(d.description||'')})));
 records.push(...epics.slice(0,epicLimit).map(e=>({type:'epic',id:e.id,title:e.name,text:'Epic goal '+(e.goal||'not recorded')+'; due '+date(e.dueDate)})));
 records.push(...releases.slice(0,releaseLimit).map(r=>({type:'release',id:r.id,title:'Release '+r.version,text:'Release workflow recorded status '+r.status+'; target '+date(r.targetDate)+'; manually recorded release date '+date(r.releasedAt)+'. Not a live deployment status.'})));
 records.push(...runs.slice(0,runLimit).map(r=>({type:'qa-run',id:r.id,title:r.name,text:'QA run status '+r.status+'; completion date '+date(r.completedAt)+'. A completed run alone is not proof of passing QA.'})));
 records.push(...reports.slice(0,reportLimit).map(automationEvidence),...resources.slice(0,resourceLimit).map(learningEvidence));
 for(const d of docs.slice(0,docLimit)){
   const v=versions.find(v=>v.id===d.publishedVersionId&&v.documentId===d.id);
   if(v)records.push({type:'published-document',id:d.id,title:d.title+' v'+v.versionNumber,text:documentText(v.compiledContent)});
 }
 return {records,sampled};
}
export function createRagRoutes({db=prisma,access=getWorkspaceAccess,quota=reserveQuota,corpusQuota=reserveCorpusQuota,compose=composeWithModel,semantic=semanticAnswer,indexed=indexedSemanticAnswer,corpus={status:pagedCorpusStatus,index:indexPagedCorpusBatch,search:searchPagedCorpus}}={}){
 return async function(fastify){
  const guard={preHandler:[fastify.authenticate]};
  fastify.get('/:projectId/assistant/capabilities',guard,async(req,reply)=>{
   const a=await access(db,req.user,req.params.projectId);
   if(!a)return reply.code(404).send(errorResponse('NOT_FOUND','Project workspace unavailable'));
   return successResponse({externalAvailable:enabled()&&a.canUseExternal,semanticAvailable:semanticEnabled()&&a.canUseExternal,persistentAvailable:persistentEnabled()&&a.canUseExternal,corpusAvailable:corpusEnabled()&&a.canUseExternal,scope:a.scope,readOnly:true,referenceTypes:['project',...(a.canReadTasks?['task','metrics']:[]),...(a.canReadQa?['defect','automation-report']:[]),...(canReadLearningLibrary(a)?['learning-resource']:[]),...(a.canReadDocs?['published-document']:[]),...(a.canReadDesigns?['design']:[]),...(a.canReadDelivery?['epic','release']:[]),...(a.canReadQa&&a.canReadDelivery?['qa-run']:[])]});
  });
  fastify.delete('/:projectId/assistant/vector-cache',guard,async(req,reply)=>{
   const a=await access(db,req.user,req.params.projectId);
   if(!a)return reply.code(404).send(errorResponse('NOT_FOUND','Project workspace unavailable'));
   if(process.env.PROJECTHUB_RAG_VECTOR_CACHE!=='true')return reply.code(403).send(errorResponse('AI_VECTOR_DISABLED','Persistent vector storage not enabled'));
   try{await clearVectorCache(db,{companyId:a.project.companyId,projectId:a.project.id,actorId:req.user.id});return successResponse({cleared:true})}
   catch{req.log.warn('Vector cache clear unavailable');return reply.code(503).send(errorResponse('AI_UNAVAILABLE','Unable to clear vector cache; contact administrator'))}
  });
  const corpusContext=async(req)=>{
   const a=await access(db,req.user,req.params.projectId);
   if(!a||!corpusEnabled()||!a.canUseExternal||a.scope!=='project')throw Object.assign(Error('Corpus access unavailable'),{statusCode:404});
   const scope={companyId:a.project.companyId,projectId:a.project.id,actorId:req.user.id},now=new Date();
   return {scope,pages:async function*(client){
    const fresh=await access(client,req.user,req.params.projectId);
    if(!fresh||!corpusEnabled()||!fresh.canUseExternal||fresh.scope!=='project'||fresh.project.id!==scope.projectId||fresh.project.companyId!==scope.companyId)throw Object.assign(Error('Corpus access unavailable'),{statusCode:404});
    yield* collectCorpusPages(client,fresh,{now});
   }};
  };
  const corpusError=(req,reply,e)=>{
   if([400,404,409,413,429].includes(e.statusCode))return reply.code(e.statusCode).send(errorResponse('AI_CORPUS_UNAVAILABLE',e.message));
   req.log.warn('Corpus operation unavailable');
   return reply.code(503).send(errorResponse('AI_CORPUS_UNAVAILABLE','Corpus storage or provider unavailable'));
  };
  fastify.get('/:projectId/assistant/corpus',guard,async(req,reply)=>{
   try{const ctx=await corpusContext(req);return successResponse(await corpus.status(db,ctx))}
   catch(e){return corpusError(req,reply,e)}
  });
  fastify.post('/:projectId/assistant/corpus/index',guard,async(req,reply)=>{
   if(!corpusConsent.safeParse(req.body).success)return reply.code(400).send(errorResponse('INVALID_INPUT','Explicit corpus indexing consent required'));
   let request;
   try{
    const ctx=await corpusContext(req);
    await corpusQuota(db,ctx.scope.companyId,ctx.scope.actorId);
    request=await db.aIRequest.create({data:{companyId:ctx.scope.companyId,userId:ctx.scope.actorId,projectId:ctx.scope.projectId,provider:'openai',model:'text-embedding-3-small',action:'rag_corpus_index',status:'PROCESSING',startedAt:new Date()}});
    const result=await corpus.index(db,ctx,{apiKey:process.env.OPENAI_API_KEY,refresh:()=>corpusContext(req)});
    await db.aIRequest.update({where:{id:request.id},data:{status:'COMPLETED',completedAt:new Date()}});
    return successResponse(result);
   }catch(e){if(request)await db.aIRequest.update({where:{id:request.id},data:{status:'FAILED',completedAt:new Date(),errorMessage:'Corpus indexing failed'}}).catch(()=>{});return corpusError(req,reply,e)}
  });
  fastify.post('/:projectId/assistant',guard,async(req,reply)=>{
   const parsed=input.safeParse(req.body);
   if(!parsed.success)return reply.code(400).send(errorResponse('INVALID_INPUT','Question required (3–1200 characters)'));
   const a=await access(db,req.user,req.params.projectId);
   if(!a)return reply.code(404).send(errorResponse('NOT_FOUND','Project workspace unavailable'));
   const {question,useExternal,useSemantic,usePersistent,useCorpus}=parsed.data;
   if(useCorpus&&(!usePersistent||!useSemantic||!useExternal||!corpusEnabled()||!a.canUseExternal||a.scope!=='project'))return reply.code(403).send(errorResponse('AI_CORPUS_DISABLED','Authorized explicit corpus consent required'));
   if(usePersistent&&(!useSemantic||!useExternal||!persistentEnabled()||!a.canUseExternal))return reply.code(403).send(errorResponse('AI_VECTOR_DISABLED','Persistent vector search requires authorized consent and configuration'));
   if(useSemantic&&(!useExternal||!semanticEnabled()||!a.canUseExternal))return reply.code(403).send(errorResponse('AI_SEMANTIC_DISABLED','Semantic search requires authorized external consent'));
   if(useExternal&&(!enabled()||!a.canUseExternal))return reply.code(403).send(errorResponse('AI_EXTERNAL_DISABLED','External model access not available to this role'));
   if(blockedQuestion(question))return successResponse(extractAnswer(question,[]));
   let request;
   try{
    await quota(db,a.project.companyId,req.user.id);
    request=await db.aIRequest.create({data:{companyId:a.project.companyId,userId:req.user.id,projectId:a.project.id,provider:useExternal?'openai':'local',model:useExternal?(process.env.PROJECTHUB_AI_MODEL||'gpt-4o-mini'):'lexical-rag-v1',action:'rag_chat',status:'PROCESSING',startedAt:new Date()}});
    if(useCorpus){
     const ctx=await corpusContext(req);
     let result=await corpus.search(db,ctx,question,{apiKey:process.env.OPENAI_API_KEY,refresh:()=>corpusContext(req)});
     const original=result;
     await validatePagedCitations(db,await corpusContext(req),result,original);
     if(result.grounded){try{result=await compose({question,local:result,apiKey:process.env.OPENAI_API_KEY,model:process.env.PROJECTHUB_AI_MODEL||'gpt-4o-mini'})}catch{result={...result,providerFallback:true}}}
     const live=await corpusContext(req);
     await validatePagedCitations(db,live,result,original);
     await db.aIRequest.update({where:{id:request.id},data:{status:'COMPLETED',completedAt:new Date()}});
     return successResponse({...result,requestId:request.id});
    }
    const {records,sampled}=await collectEvidence(db,a);
    let result=extractAnswer(question,records,{sampled});
    if(useSemantic){try{result=await (usePersistent?indexed:semantic)(question,records,{sampled,apiKey:process.env.OPENAI_API_KEY,model:process.env.PROJECTHUB_RAG_EMBEDDING_MODEL||'text-embedding-3-small',...(usePersistent?{db,scope:{companyId:a.project.companyId,projectId:a.project.id,actorId:req.user.id}}:{})})}catch{result={...result,semanticFallback:true}}}
    if(useExternal&&result.grounded){
      try{result=await compose({question,local:result,apiKey:process.env.OPENAI_API_KEY,model:process.env.PROJECTHUB_AI_MODEL||'gpt-4o-mini'})}
      catch{result={...result,providerFallback:true}}
    }
    await db.aIRequest.update({where:{id:request.id},data:{status:'COMPLETED',completedAt:new Date(),...((result.providerFallback||result.semanticFallback)?{errorMessage:'Provider unavailable or unverified; fallback applied'}:{})}});
    return successResponse({...result,requestId:request.id});
   }catch(e){
    if(e.statusCode===429)return reply.code(429).send(errorResponse('AI_QUOTA','Daily AI quota reached'));
    if(request)await db.aIRequest.update({where:{id:request.id},data:{status:'FAILED',completedAt:new Date(),errorMessage:'Knowledge retrieval failed'}}).catch(()=>{});
    if(useCorpus&&[404,409,413].includes(e.statusCode))return corpusError(req,reply,e);
    req.log.warn('Project assistant unavailable');
    return reply.code(503).send(errorResponse('AI_UNAVAILABLE','Project assistant unavailable. Please retry.'));
   }
  });
 };
}
export default createRagRoutes();
