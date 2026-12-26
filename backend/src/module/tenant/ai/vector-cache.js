import {createHash} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {blockedQuestion,redact,extractAnswer} from './rag.engine.js';
import {semanticCandidates,embedBatch,fuseCandidates} from './semantic.engine.js';
export const MODEL='text-embedding-3-small';
const DIM=1536,MAX=64;
export function fingerprint(s){
 return createHash('sha256').update(JSON.stringify([MODEL,s.type,s.recordId,s.chunk,s.title,s.text])).digest('hex');
}
export function vectorLiteral(v){
 if(!Array.isArray(v)||v.length!==DIM||v.some(x=>!Number.isFinite(x)||Math.abs(x)>1e6))throw Error('Invalid vector dimensions or values');
 const norm=Math.hypot(...v);if(!Number.isFinite(norm)||norm===0)throw Error('Invalid vector norm');
 return '['+v.map(x=>x/norm).join(',')+']';
}
export const bindings=({companyId,projectId,actorId})=>Prisma.sql`company_id=${companyId}::uuid AND project_id=${projectId}::uuid AND actor_id=${actorId}::uuid AND model=${MODEL}`;
export async function clearVectorCache(db,scope){
 return db.$executeRaw(Prisma.sql`DELETE FROM projecthub_vector.evidence_embeddings WHERE ${bindings(scope)}`);
}
export async function indexedSemanticAnswer(question,records,{db,scope,sampled=false,apiKey,model=MODEL,embed=embedBatch}={}){
 if(model!==MODEL||!db||!scope)throw Error('Persistent vector configuration invalid');
 if(blockedQuestion(question))return extractAnswer(question,[],{sampled});
 const candidates=semanticCandidates(redact(question),records);
 if(!candidates.sources.length)return extractAnswer(question,records,{sampled});
 const keyed=candidates.sources.map(s=>({...s,digest:fingerprint(s)}));
 if(keyed.length>MAX)throw Error('Candidate bound exceeded');
 const filter=bindings(scope),digests=keyed.map(s=>s.digest);
 const valid=await db.$queryRaw(Prisma.sql`SELECT digest FROM projecthub_vector.evidence_embeddings
 WHERE ${filter} AND expires_at > now() AND digest IN (${Prisma.join(digests)})`);
 const hits=new Set(valid.map(v=>v.digest)),missing=keyed.filter(s=>!hits.has(s.digest));
 // User questions are embedded but never persisted.
 const vectors=await embed([redact(question),...missing.map(s=>s.title+'\n'+s.text)],{apiKey,model});
 if(!Array.isArray(vectors)||vectors.length!==missing.length+1)throw Error('Invalid provider vector count');
 const query=vectorLiteral(vectors[0]);
 const rows=missing.map((s,i)=>Prisma.sql`(${scope.companyId}::uuid,${scope.projectId}::uuid,${scope.actorId}::uuid,${MODEL},${s.digest},${vectorLiteral(vectors[i+1])}::public.vector,now()+interval '24 hours')`);
 const ranked=await db.$transaction(async tx=>{
  // Scope all writes and cleanup. Global physical TTL deletion is an operational job.
  await tx.$executeRaw(Prisma.sql`DELETE FROM projecthub_vector.evidence_embeddings WHERE ${filter} AND expires_at <= now()`);
  if(rows.length)await tx.$executeRaw(Prisma.sql`INSERT INTO projecthub_vector.evidence_embeddings(company_id,project_id,actor_id,model,digest,embedding,expires_at)
    VALUES ${Prisma.join(rows)} ON CONFLICT (company_id,project_id,actor_id,model,digest) DO UPDATE SET embedding=EXCLUDED.embedding,expires_at=EXCLUDED.expires_at`);
  return tx.$queryRaw(Prisma.sql`SELECT digest,1-(embedding <=> ${query}::public.vector) AS similarity
    FROM projecthub_vector.evidence_embeddings WHERE ${filter} AND expires_at > now() AND digest IN (${Prisma.join(digests)})
    ORDER BY embedding <=> ${query}::public.vector LIMIT ${MAX}`);
 });
 // Never use DB-provided content, or even a vector result for a source not in this request's authorized set.
 const byDigest=new Map(keyed.map(s=>[s.digest,s]));
 const rankedSources=ranked.filter(r=>byDigest.has(r.digest)&&Number.isFinite(r.similarity)&&r.similarity>=0.42).map(r=>({...byDigest.get(r.digest),similarity:r.similarity}));
 return {...fuseCandidates(question,candidates.sources,rankedSources,{sampled:sampled||candidates.sampled||ranked.length!==keyed.length}),persistentVector:true};
}
