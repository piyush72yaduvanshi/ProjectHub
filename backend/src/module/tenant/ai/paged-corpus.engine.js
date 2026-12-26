// Complete supported corpus with bounded record pages, provider batches and result memory.
// A transaction-local digest manifest constrains one global ANN query to the current snapshot.
// No source text is persisted in the database or accepted from a caller.
import {Prisma} from '@prisma/client';
import {redact,blockedQuestion,extractAnswer,retrieve} from './rag.engine.js';
import {embedBatch,fuseCandidates} from './semantic.engine.js';
import {MODEL,bindings,fingerprint,vectorLiteral} from './vector-cache.js';
import {MAX_RECORD_CHARS,PAGE_RECORDS} from './corpus-pages.js';

const BATCH=64,TOP=32,TX={isolationLevel:'RepeatableRead',maxWait:5000,timeout:15000};
const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const sameScope=(a,b)=>a.companyId===b.companyId&&a.projectId===b.projectId&&a.actorId===b.actorId;
const ident=s=>JSON.stringify([s.type,s.recordId,s.chunk]);
const sourceOf=c=>({type:c.type,recordId:c.recordId,chunk:c.chunk,title:c.title,text:c.excerpt});
async function present(db,scope,page){
 if(!page.length)return new Set();
 const rows=await db.$queryRaw(Prisma.sql`SELECT digest FROM projecthub_vector.evidence_embeddings
  WHERE ${bindings(scope)} AND expires_at>clock_timestamp() AND digest IN (${Prisma.join(page.map(s=>s.digest))})`);
 return new Set(rows.map(r=>r.digest));
}
async function scan(db,ctx,{pickMissing=false}={}){
 let total=0,indexed=0;const missing=[];
 for await(const page of ctx.pages(db)){
  const found=await present(db,ctx.scope,page);
  total+=page.length;indexed+=found.size;
  if(pickMissing&&missing.length<BATCH)for(const source of page){if(!found.has(source.digest))missing.push(source);if(missing.length===BATCH)break}
 }
 return {total,indexed,complete:total===indexed,batchSize:BATCH,pageRecords:PAGE_RECORDS,maxRecordChars:MAX_RECORD_CHARS,...(pickMissing?{missing}:{})};
}
export async function pagedCorpusStatus(db,ctx){
 return db.$transaction(tx=>scan(tx,ctx),TX);
}
async function authorizedSubset(db,ctx,desired){
 const found=new Map();
 for await(const page of ctx.pages(db)){
  for(const s of page)if(desired.has(s.digest))found.set(s.digest,s);
  if(found.size===desired.size)break;
 }
 return found;
}
export async function indexPagedCorpusBatch(db,ctx,{apiKey,embed=embedBatch,refresh}={}){
 const {missing}=await db.$transaction(tx=>scan(tx,ctx,{pickMissing:true}),TX);
 if(!missing.length)return pagedCorpusStatus(db,ctx);
 // Re-check just before external processing; never send passages from a stale ACL snapshot.
 const before=await refresh();
 if(!sameScope(ctx.scope,before.scope))throw problem(404,'Corpus access unavailable');
 const active=await db.$transaction(tx=>authorizedSubset(tx,before,new Set(missing.map(s=>s.digest))),TX);
 if(active.size!==missing.length)throw problem(409,'Corpus changed before indexing; retry');
 const vectors=await embed(missing.map(s=>s.title+'\n'+s.text),{apiKey,model:MODEL});
 if(!Array.isArray(vectors)||vectors.length!==missing.length)throw Error('Invalid embedding count');
 const live=await refresh();
 if(!sameScope(ctx.scope,live.scope))throw problem(404,'Corpus access unavailable');
 await db.$transaction(async tx=>{
  const valid=await authorizedSubset(tx,live,new Set(missing.map(s=>s.digest)));
  const scope=live.scope;
  const rows=missing.flatMap((s,i)=>valid.has(s.digest)?[Prisma.sql`(${scope.companyId}::uuid,${scope.projectId}::uuid,${scope.actorId}::uuid,${MODEL},${s.digest},${vectorLiteral(vectors[i])}::public.vector,clock_timestamp()+interval '24 hours')`]:[]);
  if(rows.length)await tx.$executeRaw(Prisma.sql`INSERT INTO projecthub_vector.evidence_embeddings(company_id,project_id,actor_id,model,digest,embedding,expires_at)
   VALUES ${Prisma.join(rows)} ON CONFLICT (company_id,project_id,actor_id,model,digest) DO UPDATE SET embedding=EXCLUDED.embedding,expires_at=EXCLUDED.expires_at
   WHERE projecthub_vector.evidence_embeddings.expires_at<=clock_timestamp()`);
 },TX);
 return pagedCorpusStatus(db,await refresh());
}

export async function searchPagedCorpus(db,ctx,question,{apiKey,embed=embedBatch,refresh}={}){
 if(blockedQuestion(question))return extractAnswer(question,[]);
 const status=await pagedCorpusStatus(db,ctx);
 if(!status.complete)throw problem(409,'Corpus index incomplete or expired; index missing passages first');
 if(!status.total)return {...extractAnswer(question,[]),corpusVector:true,indexedPassages:0};
 const vectors=await embed([redact(question)],{apiKey,model:MODEL});
 if(!Array.isArray(vectors)||vectors.length!==1)throw Error('Invalid query embedding');
 const query=vectorLiteral(vectors[0]),live=await refresh();
 if(!sameScope(ctx.scope,live.scope))throw problem(404,'Corpus access unavailable');
 return db.$transaction(async tx=>{
  // Temp table is isolated to the connection and dropped on commit/rollback.
  await tx.$executeRaw`CREATE TEMP TABLE projecthub_authorized_digests (digest text PRIMARY KEY) ON COMMIT DROP`;
  let total=0,lexical=[];
  for await(const page of live.pages(tx)){
   if(!page.length)continue;
   await tx.$executeRaw(Prisma.sql`INSERT INTO pg_temp.projecthub_authorized_digests(digest) VALUES ${Prisma.join(page.map(s=>Prisma.sql`(${s.digest})`))}`);
   total+=page.length;
   // Keep bounded keyword candidates from every page. Page-local IDF is not global BM25.
   lexical=[...lexical,...retrieve(question,page,6)].sort((a,b)=>b.score-a.score||a.digest.localeCompare(b.digest)).slice(0,TOP);
  }
  if(!total)return {...extractAnswer(question,[]),corpusVector:true,indexedPassages:0};
  await tx.$executeRaw`ANALYZE pg_temp.projecthub_authorized_digests`;
  const filter=Prisma.sql`${bindings(live.scope)} AND expires_at>clock_timestamp() AND digest IN (SELECT digest FROM pg_temp.projecthub_authorized_digests)`;
  const count=await tx.$queryRaw(Prisma.sql`SELECT count(*) AS count FROM projecthub_vector.evidence_embeddings WHERE ${filter}`);
  if(Number(count[0]?.count)!==total)throw problem(409,'Corpus changed or expired; index missing passages first');
  const target=Math.min(TOP,total);
  await tx.$executeRaw`SET LOCAL hnsw.iterative_scan = 'strict_order'`;
  await tx.$executeRaw`SET LOCAL hnsw.ef_search = 100`;
  let ranked=await tx.$queryRaw(Prisma.sql`SELECT digest,1-(embedding <=> ${query}::public.vector) AS similarity FROM projecthub_vector.evidence_embeddings
    WHERE ${filter} ORDER BY embedding <=> ${query}::public.vector LIMIT ${target}`);
  const fallback=ranked.length!==target;
  if(fallback)ranked=await tx.$queryRaw(Prisma.sql`WITH permitted AS MATERIALIZED (SELECT digest,embedding FROM projecthub_vector.evidence_embeddings WHERE ${filter})
    SELECT digest,1-(embedding <=> ${query}::public.vector) AS similarity FROM permitted ORDER BY embedding <=> ${query}::public.vector LIMIT ${target}`);
  if(ranked.length!==target)throw problem(409,'Corpus expired; refresh the index');
  const targets=new Set(ranked.map(r=>r.digest));
  const byDigest=await authorizedSubset(tx,live,targets);
  if(byDigest.size!==targets.size)throw problem(409,'Corpus changed while ranking; retry');
  const semantic=ranked.filter(r=>Number.isFinite(r.similarity)&&r.similarity>=0.42).map(r=>({...byDigest.get(r.digest),similarity:r.similarity}));
  // The source set is the bounded union of global semantic and page-level keyword candidates.
  const candidates=[...new Map([...semantic,...lexical].map(s=>[s.digest,s])).values()];
  return {...fuseCandidates(question,candidates,semantic),corpusVector:true,exactFallback:fallback,indexedPassages:total,keywordRanking:'paged'};
 },TX);
}
export async function validatePagedCitations(db,ctx,result,original=result){
 const allowed=new Map((original.citations||[]).map(c=>[ident(c),fingerprint(sourceOf(c))]));
 const desired=new Set();
 for(const c of result.citations||[]){const digest=fingerprint(sourceOf(c));if(allowed.get(ident(c))!==digest)throw problem(409,'Evidence changed while answering; ask again');desired.add(digest)}
 // Even an abstention rechecks the scope; authorization may have changed during the query.
 if(!desired.size){await db.$transaction(async tx=>{for await(const _ of ctx.pages(tx))break},TX);return}
 const found=await db.$transaction(tx=>authorizedSubset(tx,ctx,desired),TX);
 if(found.size!==desired.size)throw problem(409,'Evidence changed while answering; ask again');
}
