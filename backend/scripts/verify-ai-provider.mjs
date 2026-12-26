// Synthetic-only smoke. Never reads live projects, documents, or environment secrets except the API key.
import {embedBatch} from '../src/module/tenant/ai/semantic.engine.js';
import {composeWithModel} from '../src/module/tenant/ai/rag.engine.js';
if(process.env.PROJECTHUB_PROVIDER_SMOKE_ACK!=='SYNTHETIC_PROVIDER_CALL_APPROVED'||!process.env.OPENAI_API_KEY){
 console.error('Explicit provider/cost approval and injected OPENAI_API_KEY required');process.exitCode=1;
}else{
 try{
  const apiKey=process.env.OPENAI_API_KEY,model=process.env.PROJECTHUB_AI_MODEL||'gpt-4o-mini';
  const vectors=await embedBatch(['Synthetic orchard roadmap','Synthetic orchard release'],{apiKey,model:'text-embedding-3-small'});
  if(vectors.length!==2||vectors.some(v=>v.length!==1536))throw Error('Unexpected dimension');
  const result=await composeWithModel({question:'What is the synthetic milestone?',local:{grounded:true,citations:[{ref:'S1',title:'Synthetic record',excerpt:'Milestone: Orchard release.'}]},apiKey,model});
  if(result.mode!=='model-rag'||!result.citations?.some(c=>c.ref==='S1'))throw Error('Unverified provider response');
  console.log(JSON.stringify({embedding:'passed',citationContract:'passed',dimensions:1536}));
 }catch{console.error('Synthetic provider verification failed');process.exitCode=1}
}
