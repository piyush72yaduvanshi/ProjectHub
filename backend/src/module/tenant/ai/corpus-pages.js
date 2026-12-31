import {canReadLearningLibrary,automationReportSelect,learningResourceSelect,automationEvidence,learningEvidence} from './quality-learning.evidence.js';
// Keyset pagination over all currently authorized supported record types.
// Never accept a caller-supplied tenant, cursor, passage, or permission.
import {makeSources,redact} from './rag.engine.js';
import {fingerprint} from './vector-cache.js';
import {boardMetrics} from '../workspace/board.js';
export const PAGE_RECORDS=32;
export const MAX_RECORD_CHARS=65536;
const error=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const date=v=>v?new Date(v).toISOString().slice(0,10):'not recorded';
const documentText=v=>typeof v==='string'?v:typeof v?.content==='string'?v.content:typeof v?.content?.text==='string'?v.content.text:'';

export function pageSources(records){
 const result=[];
 for(const record of records){
  if(redact(record.text).length>MAX_RECORD_CHARS)throw error(413,'An authorized record exceeds the complete-index per-record limit; split the document or use bounded search');
  for(const s of makeSources([record],{maxChars:MAX_RECORD_CHARS}))result.push({...s,digest:fingerprint(s)});
 }
 if(new Set(result.map(s=>s.digest)).size!==result.length)throw error(409,'Duplicate corpus passages');
 return result;
}
async function* keyset(model,where,select){
 let last;
 for(;;){
  const rows=await model.findMany({where:{AND:[where,...(last?[{id:{gt:last}}]:[])]},select,orderBy:{id:'asc'},take:PAGE_RECORDS});
  if(!Array.isArray(rows)||rows.length>PAGE_RECORDS)throw error(409,'Invalid corpus page');
  if(!rows.length)return;
  for(const row of rows){if(typeof row.id!=='string'||(last&&row.id<=last))throw error(409,'Corpus page did not advance');last=row.id}
  yield rows;
  if(rows.length<PAGE_RECORDS)return;
 }
}
export async function* collectCorpusPages(db,a,{now=new Date()}={}){
 const p=a.project,where={companyId:p.companyId,projectId:p.id};
 yield pageSources([{type:'project',id:p.id,title:p.name,text:'Project '+p.code+' stage '+p.stage+'; status '+p.status+'; target deadline '+date(p.targetEndDate)+'.'}]);
 if(a.canReadTasks){
  const totals={total:0,done:0,blocked:0,overdue:0,points:0,completedPoints:0};
  for await(const rows of keyset(db.task,a.taskWhere,{id:true,title:true,description:true,status:true,priority:true,dueDate:true,storyPoints:true})){
   const m=boardMetrics(rows,now);for(const k of Object.keys(totals))totals[k]+=m[k];
   yield pageSources(rows.map(t=>({type:'task',id:t.id,title:t.title,text:'Task status '+t.status+'; priority '+t.priority+'; due date '+date(t.dueDate)+'. '+(t.description||'')})));
  }
  const m=totals;
  yield pageSources([{type:'metrics',id:p.id,title:'Task progress, overdue and blocked work',text:'Visible '+a.scope+' task snapshot: '+m.done+' of '+m.total+' non-cancelled tasks completed; '+m.blocked+' blocked; '+m.overdue+' overdue; '+m.completedPoints+' of '+m.points+' story points complete.'}]);
 }
 if(a.canReadQa)for await(const rows of keyset(db.defect,where,{id:true,title:true,description:true,severity:true,status:true}))yield pageSources(rows.map(d=>({type:'defect',id:d.id,title:d.title,text:'Defect status '+d.status+'; severity '+d.severity+'. '+d.description})));
 if(a.canReadDocs)for await(const docs of keyset(db.projectDocument,{...where,deletedAt:null,status:{in:['PUBLISHED','LOCKED']},publishedVersionId:{not:null}},{id:true,title:true,publishedVersionId:true})){
  const versions=await db.documentVersion.findMany({where:{companyId:where.companyId,id:{in:docs.map(d=>d.publishedVersionId)},status:'PUBLISHED',document:{...where,deletedAt:null,status:{in:['PUBLISHED','LOCKED']}}},select:{id:true,documentId:true,versionNumber:true,compiledContent:true},take:PAGE_RECORDS});
  const byId=new Map(versions.map(v=>[v.id,v]));
  const records=docs.map(d=>{const v=byId.get(d.publishedVersionId);if(!v||v.documentId!==d.id)throw error(409,'Published document changed; retry');return {type:'published-document',id:d.id,title:d.title+' v'+v.versionNumber,text:documentText(v.compiledContent)}});
  yield pageSources(records);
 }
 if(a.canReadDesigns)for await(const rows of keyset(db.design,where,{id:true,name:true,status:true,description:true}))yield pageSources(rows.map(d=>({type:'design',id:d.id,title:d.name,text:'Design status '+d.status+'. '+(d.description||'')})));
 if(a.canReadDelivery){
  for await(const rows of keyset(db.deliveryEpic,where,{id:true,name:true,goal:true,dueDate:true}))yield pageSources(rows.map(e=>({type:'epic',id:e.id,title:e.name,text:'Epic goal '+(e.goal||'not recorded')+'; due '+date(e.dueDate)})));
  for await(const rows of keyset(db.deliveryRelease,where,{id:true,version:true,status:true,targetDate:true,releasedAt:true}))yield pageSources(rows.map(r=>({type:'release',id:r.id,title:'Release '+r.version,text:'Release workflow recorded status '+r.status+'; target '+date(r.targetDate)+'; manually recorded release date '+date(r.releasedAt)+'. Not a live deployment status.'})));
 }
 if(a.canReadQa)for await(const rows of keyset(db.projectAutomationReport,where,automationReportSelect))yield pageSources(rows.map(automationEvidence));
 if(canReadLearningLibrary(a))for await(const rows of keyset(db.projectLearningResource,{...where,archived:false},learningResourceSelect))yield pageSources(rows.map(learningEvidence));
 if(a.canReadQa&&a.canReadDelivery)for await(const rows of keyset(db.testRun,where,{id:true,name:true,status:true,completedAt:true}))yield pageSources(rows.map(r=>({type:'qa-run',id:r.id,title:r.name,text:'QA run status '+r.status+'; completion date '+date(r.completedAt)+'. A completed run alone is not proof of passing QA.'})));
}
