// Offline release evidence validator. Cannot establish the authenticity of submitted telemetry.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {verifyOrigin} from './preflight.mjs';
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
export function validateEvidence(e){
 assert(e?.environment==='isolated-staging'&&verifyOrigin(e.targetOrigin)&&/^[a-f0-9]{40}$/.test(e.commit||'')&&typeof e.runId==='string'&&e.runId.length>=8,'Missing deployment/run provenance');
 assert(['http','ws','combined'].includes(e.profile)&&['target','soak'].includes(e.phase)&&e.targetVus===100000,'Wrong capacity target');
 const bins=e.minuteWindows,required=e.phase==='soak'?480:30;
 assert(Array.isArray(bins)&&bins.length===required,'Capture every minute of the approved sustained hold');
 assert(Number.isInteger(e.isolationProbes)&&e.isolationProbes>=100000&&e.isolationFailures===0&&e.refreshFailures===0&&e.generatorDropped===0&&e.telemetryReviewed===true,'Isolation/session/generator evidence incomplete');
 for(let i=0;i<bins.length;i++){
  const b=bins[i];
  assert(Number.isFinite(b.startMs)&&(i===0||b.startMs===bins[i-1].startMs+60000),'Metric windows must be contiguous one-minute intervals');
  assert(b.sampleSeconds===60&&Number.isFinite(b.minActiveVus)&&b.minActiveVus>=e.targetVus&&b.generatorHealthy===true&&b.dependenciesHealthy===true,'Target hold or health failed');
  if(e.profile!=='ws')assert(Number.isInteger(b.boardRequests)&&b.boardRequests>0&&Number.isFinite(b.boardP95Ms)&&b.boardP95Ms>=0&&b.boardP95Ms<350&&Number.isInteger(b.boardFailures)&&b.boardFailures>=0&&b.boardFailures/b.boardRequests<0.005&&Number.isInteger(b.writeRequests)&&b.writeRequests>0&&Number.isFinite(b.writeP95Ms)&&b.writeP95Ms>=0&&b.writeP95Ms<600&&Number.isInteger(b.writeFailures)&&b.writeFailures>=0&&b.writeFailures/b.writeRequests<0.005,'HTTP SLO failed');
  if(e.profile!=='http')assert(Number.isFinite(b.minAuthenticatedConnections)&&b.minAuthenticatedConnections>=e.targetVus,'Connection hold failed');
 }
 return {acceptedByStructuralGate:true,externalEvidenceReviewRequired:true,targetVus:e.targetVus,profile:e.profile,phase:e.phase,minutes:required};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(JSON.stringify(validateEvidence(JSON.parse(await readFile(process.argv[2],'utf8')))))}
 catch{console.error('Capacity evidence failed structural acceptance; inspect private telemetry and runbook');process.exitCode=1}
}
