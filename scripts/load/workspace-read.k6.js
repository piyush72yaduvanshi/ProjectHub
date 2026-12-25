// Authorized synthetic staging only. No production or external AI requests.
import http from 'k6/http';
import {check,sleep} from 'k6';
import {SharedArray} from 'k6/data';
const target=__ENV.BASE_URL,fixture=__ENV.FIXTURE_FILE;
if(__ENV.PROJECTHUB_LOAD_ACK!=='AUTHORIZED_STAGING_ONLY'||!target||!fixture)throw Error('Explicit staging authorization, BASE_URL and synthetic FIXTURE_FILE required');
const users=new SharedArray('synthetic authorized accounts',()=>JSON.parse(open(fixture)));
const vus=Number(__ENV.VUS||10);
if(!Number.isInteger(vus)||vus<1||users.length<vus)throw Error('Provide one distinct synthetic account/token per virtual user');
export const options={scenarios:{board:{executor:'constant-vus',vus,duration:__ENV.DURATION||'1m'}},thresholds:{http_req_failed:['rate<0.005'],http_req_duration:['p(95)<350'],checks:['rate>0.995']}};
export default function(){
 const actor=users[__VU-1];
 const res=http.get(target.replace(/\/$/,'')+'/api/v1/tenant/workspaces/'+actor.projectId,{headers:{Authorization:'Bearer '+actor.accessToken},tags:{name:'workspace-board'}});
 check(res,{'authorized board response':r=>r.status===200&&r.json('data.project.id')===actor.projectId,'bounded response':r=>r.status===200&&r.json('data.tasks').length<=500});
 sleep(10+Math.random()*2);
}
