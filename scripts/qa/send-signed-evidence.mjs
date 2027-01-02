// Run in a trusted CI/bridge job, never expose credentials to untrusted fork jobs.
import {open} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
async function main(){
 const endpoint=new URL(process.env.PROJECTHUB_EVIDENCE_URL||'');
 const secret=process.env.PROJECTHUB_EVIDENCE_SECRET;
 if(endpoint.protocol!=='https:'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!/^\/api\/v1\/webhooks\/(qa-runner|design)\/[A-Za-z0-9_-]{24,64}$/.test(endpoint.pathname)||!secret||! /^[a-f0-9]{64}$/.test(secret)||process.argv.length!==3)throw Error('Invalid endpoint, secret or report path');
 const limit=endpoint.pathname.includes('/design/')?4096:16384;
 const fd=await open(process.argv[2],'r');
 let body;try{const data=Buffer.alloc(limit+1),{bytesRead}=await fd.read(data,0,data.length,0);if(!bytesRead||bytesRead>limit)throw Error('Invalid report size');body=data.subarray(0,bytesRead);JSON.parse(body.toString('utf8'))}finally{await fd.close()}
 const ts=String(Math.floor(Date.now()/1000));
 const sig='sha256='+createHmac('sha256',Buffer.from(secret,'hex')).update(ts+'.').update(body).digest('hex');
 const response=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json','x-projecthub-timestamp':ts,'x-projecthub-signature':sig},body,redirect:'error',signal:AbortSignal.timeout(15000)});
 if(![200,201].includes(response.status))throw Error('Ingestion rejected ('+response.status+')');
 // Avoid printing report content, secrets or provider response bodies.
 await response.body?.cancel();
 console.log(response.status===201?'Evidence accepted.':'Evidence replay accepted.');
}
main().catch(()=>{console.error('Evidence submission failed; check trusted CI configuration and retry using the same saved request ID.');process.exitCode=1});
