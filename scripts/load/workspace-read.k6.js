// Authorized, isolated ProjectHub staging only. No external AI provider calls.
import http from 'k6/http';
import {check,sleep} from 'k6';
import {SharedArray} from 'k6/data';
import crypto from 'k6/crypto';
import exec from 'k6/execution';
import {Counter,Rate} from 'k6/metrics';

const target=(__ENV.BASE_URL||'').replace(/\/+$/,'');
const fixture=__ENV.FIXTURE_FILE,profile=__ENV.PROFILE||'smoke';
const vus=Number(__ENV.VUS||10);
const mixed=__ENV.ENABLE_WRITES==='true',forceRefresh=__ENV.FORCE_REFRESH_ON_FIRST==='true';
if(__ENV.PROJECTHUB_LOAD_ACK!=='AUTHORIZED_STAGING_ONLY'||!target||!fixture)throw Error('Explicit staging authorization, exact BASE_URL and private fixture required');
if(!['smoke','distributed'].includes(profile)||!Number.isInteger(vus)||vus<1||vus>100000)throw Error('Invalid profile/VU count');
if(profile==='smoke'&&(vus>100||!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(target)))throw Error('Smoke profile limited to loopback and at most 100 VUs');
if(profile==='distributed'&&(!/^https:\/\/[^/]+$/.test(target)||(__ENV.PROJECTHUB_DISTRIBUTED_ACK!=='CAPACITY_AND_STAGING_APPROVED'||__ENV.PROJECTHUB_PREFLIGHT_ACK!=='FIXTURE_PREFLIGHT_VERIFIED')))throw Error('Distributed profile requires approved HTTPS staging and explicit capacity acknowledgement');
const accounts=new SharedArray('synthetic scoped load fixture',()=>{
 const raw=open(fixture);
 if(profile==='distributed'){
  if(!__ENV.PREFLIGHT_FILE)throw Error('Bound preflight receipt required');
  const receipt=JSON.parse(open(__ENV.PREFLIGHT_FILE));
  if(receipt.valid!==true||receipt.offlineOnly!==true||receipt.targetOrigin!==target||receipt.targetVus!==vus||receipt.identities!==vus||receipt.profile!=='http'||receipt.holdMinutes+'m'!==(__ENV.HOLD||'30m')||crypto.sha256(raw,'hex')!==receipt.fixtureDigest)throw Error('Preflight receipt does not match fixture or approved workload');
 }
 const f=JSON.parse(raw);
 if(f.schemaVersion!==1||f.baseUrl!==target||!Array.isArray(f.accounts)||f.accounts.length<vus||!Number.isFinite(Date.parse(f.expiresAt))||Date.parse(f.expiresAt)<=Date.now())throw Error('Fixture invalid, expired, or not bound to this target/VU count');
 const ids=new Set(),refreshIds=new Set(),taskIds=new Set();
 for(const a of f.accounts.slice(0,vus)){
   if(!a.accessToken||!a.projectId||!a.deniedProjectId||a.projectId===a.deniedProjectId||!a.tenant||ids.has(a.accessToken)||(mixed&&(!a.taskId||taskIds.has(a.taskId)))||((profile==='distributed'||forceRefresh)&&(!a.refreshToken||refreshIds.has(a.refreshToken)||!Number.isFinite(Date.parse(a.accessExpiresAt)))))throw Error('Each VU needs a distinct session, tenant, project and denied foreign project; mixed needs isolated task');
   ids.add(a.accessToken);
   if(a.refreshToken)refreshIds.add(a.refreshToken);
   if(a.taskId)taskIds.add(a.taskId);
 }
 if(new Set(f.accounts.slice(0,vus).map(a=>a.tenant)).size<2&&vus>1)throw Error('Use at least two synthetic tenants for isolation probes');
 return f.accounts;
});
const duration=__ENV.DURATION||'30s',hold=__ENV.HOLD||'30m';
let credentials=null; // each virtual user has independent JS state, including rotating refresh token
const refreshFailures=new Rate('workspace_refresh_failure');
const isolation=new Rate('isolation_ok'),valid=new Rate('workspace_valid'),writes=new Counter('workspace_writes'),writeFailures=new Rate('workspace_write_failure');
const ramp=profile==='smoke'?{executor:'constant-vus',vus,duration}:{executor:'ramping-vus',startVUs:0,
 stages:[{duration:'5m',target:Math.ceil(vus/10)},{duration:'10m',target:Math.ceil(vus/2)},{duration:'10m',target:vus},{duration:hold,target:vus},{duration:'5m',target:0}],
 gracefulRampDown:'30s'};
export const options={maxRedirects:0,systemTags:['status','method','name','scenario','check','error_code','expected_response','group'],scenarios:{workspace:ramp},discardResponseBodies:false,thresholds:{
 'http_req_duration{name:workspace-board}':['p(95)<350'],
 'http_req_failed{name:workspace-board}':['rate<0.005'],
 workspace_valid:['rate>0.995'],isolation_ok:['rate==1'],checks:['rate>0.995'],
 ...((profile==='distributed'||forceRefresh)?{workspace_refresh_failure:['rate<0.005']}:{}),
 ...(mixed?{'http_req_duration{name:workspace-write}':['p(95)<600'],workspace_write_failure:['rate<0.005'],workspace_writes:['count>0']}:{}),
}};
const parse=r=>{try{return r.json()}catch{return null}};
export default function(){
 // Unlike __VU, idInTest is globally unique across distributed execution segments.
 const index=exec.vu.idInTest-1,actor=accounts[index];
 if(!actor){exec.test.abort('No fixture for distributed VU identity');return}
 if(!credentials)credentials={accessToken:actor.accessToken,refreshToken:actor.refreshToken,expires:Date.parse(actor.accessExpiresAt||'')};
 // Normal 15-minute JWT lifetime is not extended for load tests; rotate per-session on demand.
 if((forceRefresh&&exec.vu.iterationInScenario===0)||(Number.isFinite(credentials.expires)&&Date.now()>=credentials.expires-60_000)) {
   const refresh=http.post(target+'/api/v1/auth/refresh',JSON.stringify({refreshToken:credentials.refreshToken}),{headers:{'Content-Type':'application/json'},tags:{name:'workspace-refresh'}});
   const result=parse(refresh)?.data,ok=refresh.status===200&&Boolean(result?.accessToken&&result?.refreshToken);
   refreshFailures.add(!ok);check(refresh,{'synthetic session refreshed':()=>ok});
   if(!ok){exec.test.abort('Session refresh failed; do not retry rotated credentials');return}
   credentials={accessToken:result.accessToken,refreshToken:result.refreshToken,expires:Date.now()+14*60_000-Math.random()*60_000};
 }
 const header={Authorization:'Bearer '+credentials.accessToken};
 const path=target+'/api/v1/tenant/workspaces/'+actor.projectId;
 if(exec.vu.iterationInScenario===0){
  const denied=http.get(target+'/api/v1/tenant/workspaces/'+actor.deniedProjectId,{headers:header,tags:{name:'isolation-probe'},responseCallback:http.expectedStatuses(403,404)});
  const secure=[403,404].includes(denied.status)&&!parse(denied)?.data?.project;
  isolation.add(secure);check(denied,{'foreign tenant denied':()=>secure});
  if(!secure){exec.test.abort('Tenant isolation failure');return}
 }
 const response=http.get(path,{headers:header,tags:{name:'workspace-board'}});
 const payload=parse(response),ok=response.status===200&&payload?.data?.project?.id===actor.projectId&&Array.isArray(payload?.data?.tasks)&&payload.data.tasks.length<=500;
 valid.add(ok);check(response,{'authorized bounded board':()=>ok});
 // Optional 10% write mix, only fixture tasks belonging to each synthetic identity.
 if(mixed&&ok&&exec.vu.iterationInScenario%10===0){
   const task=payload.data.tasks.find(t=>t.id===actor.taskId),next=task?.status==='TODO'?'IN_PROGRESS':task?.status==='IN_PROGRESS'?'TODO':null;
   if(!task||!next){writeFailures.add(true);check(null,{'fixture task available for write':()=>false})}
   else {
    const change=http.patch(path+'/tasks/'+task.id,JSON.stringify({status:next,expectedUpdatedAt:task.updatedAt}),{headers:{...header,'Content-Type':'application/json'},tags:{name:'workspace-write'}});
    const changed=change.status===200&&parse(change)?.data?.task?.status===next;
    writes.add(1);writeFailures.add(!changed);check(change,{'isolated task updated':()=>changed});
   }
 }
 sleep(profile==='smoke'?0.5+Math.random()*0.5:8+Math.random()*4);
}
