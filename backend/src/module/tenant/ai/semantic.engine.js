// Exact cosine search over a bounded, freshly authorized sample. No cross-tenant vector cache.
import {blockedQuestion,redact,makeSources,retrieve,extractAnswer} from './rag.engine.js';
const MAX_CHUNKS=64, MAX_DIMENSIONS=3072;
const key=s=>s.type+':'+s.recordId+':'+s.chunk;
export function semanticCandidates(question,records){
 const all=makeSources(records), picked=new Map();
 const add=s=>{if(picked.size<MAX_CHUNKS&&!picked.has(key(s)))picked.set(key(s),s)};
 // Preserve lexical hits; round-robin first passages across source types, then later passages.
 retrieve(question,all,20).forEach(add);
 const groups=new Map();
 for(const s of all){if(!groups.has(s.type))groups.set(s.type,[]);groups.get(s.type).push(s)}
 const ordered=[...groups.values()].map(g=>g.sort((a,b)=>a.chunk-b.chunk));
 for(let i=0;picked.size<MAX_CHUNKS&&ordered.some(g=>i<g.length);i++)for(const g of ordered)if(g[i])add(g[i]);
 return {sources:[...picked.values()],sampled:all.length>picked.size};
}
export function validateVectors(data,count){
 if(!Array.isArray(data)||data.length!==count)throw Error('Invalid embedding count');
 const result=new Array(count);let dim;
 for(const row of data){
  const v=row?.embedding,i=row?.index;
  if(!Number.isInteger(i)||i<0||i>=count||result[i]||!Array.isArray(v)||v.length<2||v.length>MAX_DIMENSIONS||v.some(n=>!Number.isFinite(n)||Math.abs(n)>1e6))throw Error('Invalid embedding');
  dim??=v.length;if(v.length!==dim)throw Error('Inconsistent embedding dimensions');
  const norm=Math.hypot(...v);if(!Number.isFinite(norm)||norm===0)throw Error('Invalid embedding norm');
  result[i]=v.map(n=>n/norm);
 }
 return result;
}
export async function embedBatch(input,{apiKey,model='text-embedding-3-small',fetchImpl=globalThis.fetch}){
 if(!apiKey||!['text-embedding-3-small','text-embedding-3-large'].includes(model)||input.length<1||input.length>MAX_CHUNKS+1)throw Error('Embedding configuration invalid');
 const response=await fetchImpl('https://api.openai.com/v1/embeddings',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),body:JSON.stringify({model,input,encoding_format:'float'})});
 if(!response.ok)throw Error('Embedding provider unavailable');
 const json=await response.json();return validateVectors(json?.data,input.length);
}
export async function semanticAnswer(question,records,{sampled=false,apiKey,model,embed=embedBatch}={}){
 if(blockedQuestion(question))return extractAnswer(question,[],{sampled});
 const candidates=semanticCandidates(redact(question),records);
 if(!candidates.sources.length)return extractAnswer(question,records,{sampled});
 const vectors=await embed([redact(question),...candidates.sources.map(s=>s.title+'\n'+s.text)],{apiKey,model});
 const query=vectors[0];
 const semantic=candidates.sources.map((s,i)=>({...s,similarity:query.reduce((sum,x,j)=>sum+x*vectors[i+1][j],0)})).filter(s=>s.similarity>=0.42).sort((a,b)=>b.similarity-a.similarity);
 return fuseCandidates(question,candidates.sources,semantic,{sampled:sampled||candidates.sampled});
}
export function fuseCandidates(question,sources,semantic,{sampled=false}={}){
 const lexical=retrieve(question,sources,6);
 // Reciprocal-rank fusion with abstention for zero lexical and low-similarity candidates.
 const scores=new Map(),all=new Map();
 [semantic,lexical].forEach(list=>list.forEach((s,i)=>{const k=key(s);all.set(k,s);scores.set(k,(scores.get(k)||0)+1/(20+i+1))}));
 const chosen=[],counts=new Map();
 for(const [k] of [...scores].sort((a,b)=>b[1]-a[1])){
  const s=all.get(k),record=s.type+':'+s.recordId,n=counts.get(record)||0;if(n>=2)continue;
  counts.set(record,n+1);chosen.push(s);if(chosen.length===6)break;
 }
 const partial=sampled;
 if(!chosen.length)return {...extractAnswer(question,[],{sampled:partial}),retrieval:'hybrid-vector'};
 const citations=chosen.map(({type,recordId,title,text,chunk},i)=>({ref:'S'+(i+1),type,recordId,title,excerpt:text,chunk}));
 return {answer:citations.map(c=>'['+c.ref+'] '+c.title+' — '+c.excerpt).join('\n\n'),citations,mode:'extractive-rag',retrieval:'hybrid-vector',grounded:true,sampled:partial};
}
