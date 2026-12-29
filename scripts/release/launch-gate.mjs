// Offline production authorization. The trusted reviewer key must be provisioned OUT-OF-BAND.
// This verifies an operator's signature and evidence structure, not the truth of submitted measurements.
import {createHash,createPublicKey,verify} from 'node:crypto';
import {validateEvidence} from '../load/acceptance-gate.mjs';
const requireValue=(condition,message)=>{if(!condition)throw Error(message)};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const reference=v=>typeof v==='string'&&v.length>=8&&v.length<=200;
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
export const configDigest=config=>createHash('sha256').update(JSON.stringify(canonical(config))).digest('hex');
const jobs=['backend','frontend','vector-retrieval','workspace-acceptance','container-readiness','launch-qualification'];
export function validateLaunchEvidence(e,config,now=Date.now()){
 requireValue(e?.schemaVersion===1&&e.commit===config.commit&&/^[a-f0-9]{40}$/.test(e.commit||'')&&e.productionOrigin===config.origin&&e.namespace===config.namespace,'Release identity mismatch');
 requireValue(e.configSha256===configDigest(config),'Reviewed deployment configuration changed');
 requireValue(['apiImage','uiImage','migrationImage'].every(k=>e.images?.[k]===config[k]&&/@sha256:[a-f0-9]{64}$/.test(config[k]||'')),'Image digest mismatch');
 const issued=Date.parse(e.approvedAt),expires=Date.parse(e.expiresAt);
 requireValue(Number.isFinite(issued)&&Number.isFinite(expires)&&issued<=now&&expires>now&&expires-issued<=7*86400000&&reference(e.approvalId),'Missing or expired review approval');
 requireValue(e.ci?.commit===e.commit&&e.ci.event==='push'&&reference(e.ci.runId)&&e.ci.jobs&&jobs.every(j=>e.ci.jobs[j]==='success'),'Current post-merge CI evidence required');
 requireValue(Array.isArray(e.capacity)&&e.capacity.length===6,'Six distinct HTTP, WS and combined target/soak evidence records required');
 const stages=new Set(),runs=new Set();
 for(const entry of e.capacity){
  validateEvidence(entry);
  requireValue(entry.commit===e.commit&&entry.targetOrigin===e.stagingOrigin&&entry.targetOrigin!==e.productionOrigin&&['http','ws','combined'].includes(entry.profile)&&sha(entry.rawEvidenceSha256),'Capacity evidence not bound to the staged release');
  const stage=entry.profile+':'+entry.phase;
  requireValue(!stages.has(stage)&&!runs.has(entry.runId),'Duplicate capacity evidence');
  const start=entry.minuteWindows[0].startMs,end=entry.minuteWindows.at(-1).startMs+60000;
  requireValue(start>issued-30*86400000&&end<=issued,'Capacity telemetry outside review window');
  stages.add(stage);runs.add(entry.runId);
 }
 requireValue(e.audit?.independent===true&&reference(e.audit.reviewerId)&&e.audit.commit===e.commit&&sha(e.audit.reportSha256)&&e.audit.openCritical===0&&e.audit.openHigh===0&&e.audit.remainingFindingsReviewed===true,'Independent audit and finding review required');
 requireValue(e.operations?.backupRestoreVerified===true&&e.operations.rollbackReviewed===true&&e.operations.monitoringVerified===true&&e.operations.ingressReviewed===true&&e.operations.retentionVerified===true&&sha(e.operations.evidenceSha256),'Operations/retention evidence required');
 requireValue(e.uat?.roleJourneysPassed===true&&e.uat.commit===e.commit&&sha(e.uat.evidenceSha256)&&e.governance?.privacyReviewed===true&&e.governance.legalReviewed===true&&sha(e.governance.evidenceSha256),'Role journey acceptance and privacy/legal review required');
 requireValue(e.externalAIEnabled===false||e.externalAIEnabled===true,'Explicit AI deployment decision required');
 requireValue(e.externalAIEnabled===Boolean(config.enableExternalAI),'AI feature flag not approved');
 if(e.externalAIEnabled)requireValue(e.provider?.syntheticVerificationPassed===true&&e.provider.dataProcessingApproved===true&&sha(e.provider.evidenceSha256),'Live provider and data-governance approval required to enable AI');
 return {structurallyAccepted:true,reviewApprovalId:e.approvalId,externalAIEnabled:e.externalAIEnabled};
}
export function verifySignedLaunchEvidence(config,{evidenceBytes,signature,reviewerPublicKey}={},now=Date.now()){
 requireValue(Buffer.isBuffer(evidenceBytes)&&evidenceBytes.length>0&&evidenceBytes.length<=2*1024*1024,'Private signed production evidence required');
 requireValue(Buffer.isBuffer(signature)&&signature.length===64&&reviewerPublicKey,'Detached Ed25519 release approval required');
 const key=createPublicKey(reviewerPublicKey);
 requireValue(key.asymmetricKeyType==='ed25519'&&verify(null,evidenceBytes,key,signature),'Release signature invalid');
 return validateLaunchEvidence(JSON.parse(evidenceBytes.toString('utf8')),config,now);
}
