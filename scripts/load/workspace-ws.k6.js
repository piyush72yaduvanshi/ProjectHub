// Separate connection-capacity scenario, using fresh fixture sessions, not HTTP load tokens.
import ws from 'k6/ws';
import http from 'k6/http';
import {check,sleep} from 'k6';
import {SharedArray} from 'k6/data';
import crypto from 'k6/crypto';
import exec from 'k6/execution';
import {Rate} from 'k6/metrics';
const origin=(__ENV.BASE_URL||'').replace(/\/+$/,'');
const profile=__ENV.PROFILE||'smoke',vus=Number(__ENV.VUS||10),fixture=__ENV.FIXTURE_FILE;
if(__ENV.PROJECTHUB_LOAD_ACK!=='AUTHORIZED_STAGING_ONLY'||!fixture||!Number.isInteger(vus)||vus<1||vus>100000)throw Error('Authorized staging and a valid VU count required');
if(profile==='smoke'&&(vus>100||!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)))throw Error('Smoke is loopback only');
if(profile==='distributed'&&(!/^https:\/\/[^/]+$/.test(origin)||(__ENV.PROJECTHUB_DISTRIBUTED_ACK!=='CAPACITY_AND_STAGING_APPROVED'||__ENV.PROJECTHUB_PREFLIGHT_ACK!=='FIXTURE_PREFLIGHT_VERIFIED')))throw Error('Explicit HTTPS staging and capacity acknowledgement required');
if(!['smoke','distributed'].includes(profile))throw Error('Invalid profile');
const accounts=new SharedArray('private websocket synthetic sessions',()=>{
 const raw=open(fixture);
 if(profile==='distributed'){
  if(!__ENV.PREFLIGHT_FILE)throw Error('Bound preflight receipt required');
  const receipt=JSON.parse(open(__ENV.PREFLIGHT_FILE));
  if(receipt.valid!==true||receipt.offlineOnly!==true||receipt.targetOrigin!==origin||receipt.targetVus!==vus||receipt.identities!==vus||receipt.profile!=='ws'||receipt.holdMinutes+'m'!==(__ENV.HOLD||'30m')||crypto.sha256(raw,'hex')!==receipt.fixtureDigest)throw Error('Preflight receipt does not match fixture or approved workload');
 }
 const f=JSON.parse(raw);
 if(f.schemaVersion!==1||f.baseUrl!==origin||!Array.isArray(f.accounts)||f.accounts.length<vus||!Number.isFinite(Date.parse(f.expiresAt))||Date.parse(f.expiresAt)<=Date.now())throw Error('Expired/invalid or wrong-target fixture');
 const tokens=new Set();
 for(const a of f.accounts.slice(0,vus)){
   if(!a.accessToken||!a.refreshToken||!a.projectId||!a.deniedProjectId||a.projectId===a.deniedProjectId||!Number.isFinite(Date.parse(a.accessExpiresAt))||tokens.has(a.refreshToken))throw Error('Distinct rotating fixture sessions required');
   tokens.add(a.refreshToken);
 }
 return f.accounts;
});
const handshakes=new Rate('ws_authenticated'),refreshOk=new Rate('ws_refresh_ok'),isolation=new Rate('ws_isolation_ok');
let credentials;
const target=origin.replace(/^http/,'ws');
export const options={maxRedirects:0,systemTags:['status','method','name','scenario','check','error_code','expected_response','group'],scenarios:{connections:profile==='smoke'?{executor:'constant-vus',vus,duration:'15s'}:{executor:'ramping-vus',startVUs:0,stages:[{duration:'5m',target:Math.ceil(vus/10)},{duration:'10m',target:Math.ceil(vus/2)},{duration:'10m',target:vus},{duration:__ENV.HOLD||'30m',target:vus},{duration:'5m',target:0}],gracefulRampDown:'10s'}},thresholds:{ws_authenticated:['rate>0.995'],ws_isolation_ok:['rate==1'],checks:['rate>0.995']}};
export default function(){
 const actor=accounts[exec.vu.idInTest-1];
 if(!actor){exec.test.abort('Missing fixture for VU identity');return}
 if(!credentials)credentials={access:actor.accessToken,refresh:actor.refreshToken,expiry:Date.parse(actor.accessExpiresAt)};
 if(Date.now()>=credentials.expiry-60_000){
   const r=http.post(origin+'/api/v1/auth/refresh',JSON.stringify({refreshToken:credentials.refresh}),{headers:{'Content-Type':'application/json'},tags:{name:'ws-session-refresh'}});
   let data;try{data=r.json().data}catch{}
   const ok=r.status===200&&Boolean(data?.accessToken&&data?.refreshToken);
   refreshOk.add(ok);check(r,{'WS session refreshed':()=>ok});
   if(!ok){exec.test.abort('WS session refresh failed');return}
   credentials={access:data.accessToken,refresh:data.refreshToken,expiry:Date.now()+14*60_000-Math.random()*60_000};
 }
 if(exec.vu.iterationInScenario===0){
   const denied=http.get(origin+'/api/v1/tenant/workspaces/'+actor.deniedProjectId,{headers:{Authorization:'Bearer '+credentials.access},tags:{name:'ws-isolation-probe'},responseCallback:http.expectedStatuses(403,404)});
   let data;try{data=denied.json()?.data}catch{}
   const secure=[403,404].includes(denied.status)&&!data?.project;
   isolation.add(secure);check(denied,{'foreign tenant denied before WS':()=>secure});
   if(!secure){exec.test.abort('WS tenant isolation probe failed');return}
 }
 let connected=false;
 // Authorization header is accepted by the real WS hub; don't put tokens in URLs/metric labels.
 const response=ws.connect(target+'/api/v1/ws',{headers:{Authorization:'Bearer '+credentials.access},tags:{name:'authenticated-websocket'}},socket=>{
   socket.on('message',raw=>{try{if(JSON.parse(raw).event==='ws:connected')connected=true}catch{}});
   socket.setTimeout(()=>{if(!connected)socket.close()},5000);
   socket.setTimeout(()=>socket.close(),profile==='smoke'?5000:240000+Math.random()*60000);
 });
 const ok=response?.status===101&&connected;handshakes.add(ok);check(response,{'authenticated WS handshake':()=>ok});
 sleep(Math.random());
}
