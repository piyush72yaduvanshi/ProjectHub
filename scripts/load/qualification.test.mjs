import test from 'node:test';
import assert from 'node:assert/strict';
import {preflight} from './preflight.mjs';
import {validateEvidence} from './acceptance-gate.mjs';
const now=Date.UTC(2026,11,26),targetOrigin='https://staging.example.test';
const id=n=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
const token=obj=>'e30.'+Buffer.from(JSON.stringify(obj)).toString('base64url')+'.synthetic';
function fixture(n){
 const accounts=Array.from({length:n},(_,i)=>{
  const companyId=id(1+i%2),common={userId:id(i+1000),companyId,sessionId:id(i+200000)},exp=now/1000+900;
  return {tenant:'synthetic-'+(i%2),projectId:id(10+i%2),deniedProjectId:id(11-i%2),taskId:id(i+400000),accessToken:token({...common,exp,type:'tenant'}),refreshToken:token({...common,exp:exp+86400,type:'tenant_refresh'}),accessExpiresAt:new Date(exp*1000).toISOString()};
 });
 return {schemaVersion:1,baseUrl:targetOrigin,expiresAt:new Date(now+86400000).toISOString(),accounts};
}
const approve=n=>({environment:'isolated-staging',approvalId:'SYNTHETIC-OFFLINE-ONLY',targetOrigin,targetVus:n,holdMinutes:30,previousAcceptedVus:50000,profile:'http'});
test('100,000 synthetic identities validate offline, zero network requests',()=>{
 const f=fixture(100000);
 assert.deepEqual(preflight(f,approve(100000),now),{valid:true,offlineOnly:true,identities:100000,tenants:2,projects:2,targetVus:100000,holdMinutes:30,profile:'http'});
});
test('reject wrong target, duplicate session, cross-tenant mismatch, missing previous acceptance',()=>{
 const f=fixture(100),a=approve(100);
 assert.throws(()=>preflight(f,{...a,targetOrigin:'https://other.example.test'},now));
 const copy={...f,accounts:[...f.accounts]};copy.accounts[1]=copy.accounts[0];assert.throws(()=>preflight(copy,a,now),/Duplicate/);
 copy.accounts[1]={...f.accounts[1],deniedProjectId:f.accounts[1].projectId};assert.throws(()=>preflight(copy,a,now),/Denied/);
 assert.throws(()=>preflight(f,{...a,targetVus:100000,previousAcceptedVus:1000},now),/Prior/);
});
test('target evidence gate rejects missing minute, bad isolation, insufficient concurrent VUs and failed HTTP SLO',()=>{
 const sample={sampleSeconds:60,minActiveVus:100000,generatorHealthy:true,dependenciesHealthy:true,boardRequests:100,boardP95Ms:200,boardFailures:0,writeRequests:10,writeP95Ms:300,writeFailures:0};
 const e={environment:'isolated-staging',targetOrigin,commit:'a'.repeat(40),runId:'synthetic-test-not-real',profile:'http',phase:'target',targetVus:100000,isolationProbes:100000,isolationFailures:0,refreshFailures:0,generatorDropped:0,telemetryReviewed:true,minuteWindows:Array.from({length:30},(_,i)=>({...sample,startMs:now+i*60000}))};
 assert.equal(validateEvidence(e).acceptedByStructuralGate,true);
 for(const bad of [{...e,isolationFailures:1},{...e,minuteWindows:e.minuteWindows.slice(1)},{...e,minuteWindows:e.minuteWindows.map((b,i)=>i===0?{...b,minActiveVus:99999}:b)},{...e,minuteWindows:e.minuteWindows.map((b,i)=>i===0?{...b,writeP95Ms:700}:b)}])assert.throws(()=>validateEvidence(bad));
});
