import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {configDigest,validateLaunchEvidence,verifySignedLaunchEvidence} from './launch-gate.mjs';
import {renderRelease} from '../../deploy/render-release.mjs';
const digest='a'.repeat(64),image='registry.example.test/projecthub@sha256:'+digest,commit='a'.repeat(40);
const config={environment:'production',namespace:'projecthub-prod',origin:'https://prod.example.test',commit,apiImage:image,uiImage:image,migrationImage:image,ingressClass:'nginx',ingressNamespace:'ingress-nginx',ingressPodLabel:{key:'app',value:'ingress-nginx'},tlsSecret:'prod-tls',runtimeSecret:'runtime-secret',migrationSecret:'migration-secret',retentionSecret:'retention-secret',minReplicas:2,maxReplicas:10};
function fixture(now=Date.now()){
 const issued=now-60000;
 return {schemaVersion:1,configSha256:configDigest(config),commit,productionOrigin:config.origin,namespace:config.namespace,images:{apiImage:image,uiImage:image,migrationImage:image},approvedAt:new Date(issued).toISOString(),expiresAt:new Date(now+86400000).toISOString(),approvalId:'synthetic-test-only',stagingOrigin:'https://stage.example.test',
 ci:{commit,event:'push',runId:'test-run-0001',jobs:Object.fromEntries(['backend','frontend','vector-retrieval','workspace-acceptance','container-readiness','launch-qualification'].map(j=>[j,'success']))},
 capacity:['http','ws','combined'].flatMap(profile=>['target','soak'].map(phase=>({environment:'isolated-staging',commit,targetOrigin:'https://stage.example.test',targetVus:100000,runId:'synthetic-'+profile+'-'+phase,profile,phase,rawEvidenceSha256:digest,isolationProbes:100000,isolationFailures:0,refreshFailures:0,generatorDropped:0,telemetryReviewed:true,
 minuteWindows:Array.from({length:phase==='soak'?480:30},(_,i)=>({startMs:issued-86400000+i*60000,sampleSeconds:60,minActiveVus:100000,generatorHealthy:true,dependenciesHealthy:true,boardRequests:100,boardP95Ms:20,boardFailures:0,writeRequests:100,writeP95Ms:40,writeFailures:0,minAuthenticatedConnections:100000}))}))),
 audit:{independent:true,reviewerId:'synthetic-reviewer',commit,reportSha256:digest,openCritical:0,openHigh:0,remainingFindingsReviewed:true},operations:{backupRestoreVerified:true,rollbackReviewed:true,monitoringVerified:true,ingressReviewed:true,retentionVerified:true,evidenceSha256:digest},uat:{roleJourneysPassed:true,commit,evidenceSha256:digest},governance:{privacyReviewed:true,legalReviewed:true,evidenceSha256:digest},externalAIEnabled:false};
}
test('production render refuses missing approval, mismatched release, signature or incomplete evidence',()=>{
 const e=fixture(),{publicKey,privateKey}=generateKeyPairSync('ed25519'),reviewerPublicKey=publicKey.export({type:'spki',format:'pem'});
 const evidenceBytes=Buffer.from(JSON.stringify(e)),signature=sign(null,evidenceBytes,privateKey),approval={evidenceBytes,signature,reviewerPublicKey};
 assert.throws(()=>renderRelease(config,'app'),/signed production evidence/);
 assert.equal(renderRelease(config,'app',approval).length,10);
 const bad=Buffer.from(evidenceBytes);bad[20]^=1;assert.throws(()=>verifySignedLaunchEvidence(config,{...approval,evidenceBytes:bad}),/signature invalid/);
 assert.throws(()=>validateLaunchEvidence({...e,capacity:e.capacity.filter(x=>x.profile!=='combined')},config));
 assert.throws(()=>validateLaunchEvidence({...e,capacity:[...e.capacity.slice(0,5),e.capacity[0]]},config),/Duplicate/);
 assert.throws(()=>validateLaunchEvidence({...e,uat:undefined},config),/Role journey/);
 assert.throws(()=>validateLaunchEvidence({...e,governance:{...e.governance,privacyReviewed:false}},config),/privacy/);
 assert.throws(()=>validateLaunchEvidence({...e,audit:{...e.audit,openHigh:1}},config));
 assert.throws(()=>validateLaunchEvidence({...e,operations:{...e.operations,retentionVerified:false}},config));
 assert.throws(()=>validateLaunchEvidence(e,{...config,commit:'b'.repeat(40)}));
 assert.throws(()=>renderRelease({...config,maxReplicas:11},'app',approval),/configuration changed/);
 assert.throws(()=>validateLaunchEvidence(e,config,Date.parse(e.expiresAt)+1));
});
test('AI enabled only with signed provider and governance evidence',()=>{
 const c={...config,enableExternalAI:true},e={...fixture(),configSha256:configDigest(c),externalAIEnabled:true};
 assert.throws(()=>validateLaunchEvidence(e,c),/provider/);
 e.provider={syntheticVerificationPassed:true,dataProcessingApproved:true,evidenceSha256:digest};
 assert.equal(validateLaunchEvidence(e,c).externalAIEnabled,true);
});
