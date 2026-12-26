import {Prisma} from '@prisma/client';
import {makeSources,redact,blockedQuestion,extractAnswer} from './rag.engine.js';
import {embedBatch,fuseCandidates} from './semantic.engine.js';
import {MODEL,bindings,fingerprint,vectorLiteral} from './vector-cache.js';

export const MAX_CORPUS_CHUNKS=1024;
const BATCH=64,TOP=32;
const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const ident=s=>JSON.stringify([s.type,s.recordId,s.chunk]);
const sameScope=(a,b)=>a.companyId===b.companyId&&a.projectId===b.projectId&&a.actorId===b.actorId;

// Corpus means all supported authorized, sanitized passages within the explicit operational limits.
// Never silently index a recent-record sample or truncate a large corpus.
export function makeCorpus({records,sampled}){
 if(sampled||records.length>1000||records.some(r=>redact(r.text).length>16000))throw problem(413,'Corpus exceeds complete-index limits; use local or bounded search');
 const source=makeSources(records);
 if(source.length>MAX_CORPUS_CHUNKS)throw problem(413,'Corpus exceeds 1024 permitted passages; use bounded search');
 const keyed=source.map(s=>({...s,digest:fingerprint(s)}));
 if(new Set(keyed.map(s=>s.digest)).size!==keyed.length)throw problem(409,'Duplicate corpus records; refresh');
 return keyed.sort((a,b)=>a.digest.localeCompare(b.digest));
}
async function present(db,scope,sources){
 if(!sources.length)return new Set();
 const rows=await db.$queryRaw(Prisma.sql`SELECT digest FROM projecthub_vector.evidence_embeddings
  WHERE ${bindings(scope)} AND expires_at>now() AND digest IN (${Prisma.join(sources.map(s=>s.digest))})`);
 return new Set(rows.map(r=>r.digest));
}
export async function corpusStatus(db,scope,sources){
 const found=await present(db,scope,sources);
 return {total:sources.length,indexed:found.size,complete:found.size===sources.length,batchSize:BATCH,maxPassages:MAX_CORPUS_CHUNKS};
}

// User-controlled batch endpoint, no background transmission of project records.
export async function indexCorpusBatch(db,scope,sources,{apiKey,embed=embedBatch,refresh}={}){
 const found=await present(db,scope,sources),missing=sources.filter(s=>!found.has(s.digest)).slice(0,BATCH);
 if(!missing.length)return corpusStatus(db,scope,sources);
 const vectors=await embed(missing.map(s=>s.title+'\n'+s.text),{apiKey,model:MODEL});
 if(!Array.isArray(vectors)||vectors.length!==missing.length)throw Error('Invalid embedding count');
 const live=await refresh();if(!sameScope(scope,live.scope))throw problem(404,'Corpus access unavailable');
 const active=new Set(live.sources.map(s=>s.digest));
 const rows=missing.flatMap((s,i)=>active.has(s.digest)?[Prisma.sql`(${scope.companyId}::uuid,${scope.projectId}::uuid,${scope.actorId}::uuid,${MODEL},${s.digest},${vectorLiteral(vectors[i])}::public.vector,now()+interval '24 hours')`]:[]);
 if(rows.length)await db.$executeRaw(Prisma.sql`INSERT INTO projecthub_vector.evidence_embeddings(company_id,project_id,actor_id,model,digest,embedding,expires_at)
  VALUES ${Prisma.join(rows)} ON CONFLICT (company_id,project_id,actor_id,model,digest) DO UPDATE SET embedding=EXCLUDED.embedding,expires_at=EXCLUDED.expires_at
  WHERE projecthub_vector.evidence_embeddings.expires_at<=now()`);
 return corpusStatus(db,scope,live.sources);
}
export async function searchCorpus(db,scope,question,sources,{apiKey,embed=embedBatch,refresh}={}){
 if(blockedQuestion(question))return extractAnswer(question,[]);
 if(!sources.length)return {...extractAnswer(question,[]),corpusVector:true};
 if(!(await corpusStatus(db,scope,sources)).complete)throw problem(409,'Corpus index incomplete or expired; index missing passages first');
 const vectors=await embed([redact(question)],{apiKey,model:MODEL});
 if(!Array.isArray(vectors)||vectors.length!==1)throw Error('Invalid query embedding');
 const query=vectorLiteral(vectors[0]);
 const live=await refresh();if(!sameScope(scope,live.scope))throw problem(404,'Corpus access unavailable');
 const current=live.sources;
 if(!(await corpusStatus(db,scope,current)).complete)throw problem(409,'Corpus changed; index missing passages first');
 if(!current.length)return {...extractAnswer(question,[]),corpusVector:true};
 const filter=Prisma.sql`${bindings(scope)} AND expires_at>now() AND digest IN (${Prisma.join(current.map(s=>s.digest))})`;
 const target=Math.min(TOP,current.length);
 const {ranked,fallback}=await db.$transaction(async tx=>{
  // HNSW scan is optional planner choice. Scope and freshness filters apply to every result.
  await tx.$executeRaw`SET LOCAL hnsw.iterative_scan = 'strict_order'`;
  await tx.$executeRaw`SET LOCAL hnsw.ef_search = 100`;
  const approx=await tx.$queryRaw(Prisma.sql`SELECT digest,1-(embedding <=> ${query}::public.vector) AS similarity
    FROM projecthub_vector.evidence_embeddings WHERE ${filter} ORDER BY embedding <=> ${query}::public.vector LIMIT ${target}`);
  if(approx.length===target)return {ranked:approx,fallback:false};
  // Materialized prefiltered scope ensures exact fallback if approximate filtering underfills.
  const exact=await tx.$queryRaw(Prisma.sql`WITH permitted AS MATERIALIZED (SELECT digest,embedding FROM projecthub_vector.evidence_embeddings WHERE ${filter})
    SELECT digest,1-(embedding <=> ${query}::public.vector) AS similarity FROM permitted ORDER BY embedding <=> ${query}::public.vector LIMIT ${target}`);
  return {ranked:exact,fallback:true};
 });
 // Do not silently return incomplete results if expiry occurred mid-request.
 if(ranked.length!==target)throw problem(409,'Corpus expired; refresh the index');
 const byDigest=new Map(current.map(s=>[s.digest,s]));
 const semantic=ranked.filter(r=>byDigest.has(r.digest)&&Number.isFinite(r.similarity)&&r.similarity>=0.42).map(r=>({...byDigest.get(r.digest),similarity:r.similarity}));
 return {...fuseCandidates(question,current,semantic),retrieval:'hybrid-vector',corpusVector:true,exactFallback:fallback,indexedPassages:current.length};
}
// Reject a model response if any cited source changed or disappeared while composing.
export function validateCurrentCitations(result,initial,current){
 const original=new Map(initial.map(s=>[ident(s),s.digest])),live=new Set(current.map(s=>s.digest));
 for(const c of result.citations||[]){
  const digest=original.get(ident(c));
  if(!digest||!live.has(digest)||fingerprint({type:c.type,recordId:c.recordId,chunk:c.chunk,title:c.title,text:c.excerpt})!==digest)throw problem(409,'Evidence changed while answering; ask again');
 }
}
