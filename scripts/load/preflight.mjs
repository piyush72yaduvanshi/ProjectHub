// Offline only: parses private synthetic staging fixture and approval metadata; never sends requests.
import {readFile,stat} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const targets=[100,1000,10000,25000,50000,100000];
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const requireValue=(ok,message)=>{if(!ok)throw Error(message)};
export function verifyOrigin(origin){
 try{let u=new URL(origin);return u.protocol==='https:'&&u.origin===origin&&!u.username&&!u.password&&!u.port&&u.hostname.includes('.')&&!u.hostname.endsWith('.example.invalid')}catch{return false}
}
function claims(token){
 requireValue(typeof token==='string'&&token.length<=8192,'Invalid synthetic session format');
 const p=token.split('.');requireValue(p.length===3,'Invalid synthetic session format');
 try{return JSON.parse(Buffer.from(p[1],'base64url').toString('utf8'))}catch{throw Error('Invalid synthetic session format')}
}
export function preflight(f,approval,now=Date.now()){
 const {targetOrigin,targetVus,holdMinutes,previousAcceptedVus,profile,approvalId,environment}=approval||{};
 requireValue(environment==='isolated-staging'&&verifyOrigin(targetOrigin)&&typeof approvalId==='string'&&approvalId.length>=8&&approvalId.length<=100,'Explicit isolated staging approval required');
 requireValue(targets.includes(targetVus)&&['http','ws'].includes(profile)&&Number.isInteger(holdMinutes)&&holdMinutes>0&&holdMinutes<=480,'Invalid approved workload');
 const i=targets.indexOf(targetVus);
 requireValue(i===0||(Number.isInteger(previousAcceptedVus)&&previousAcceptedVus>=targets[i-1]),'Prior lower capacity stage not accepted');
 if(targetVus===100000)requireValue(holdMinutes>=30,'Target requires at least 30 minutes of hold');
 const until=now+(holdMinutes+31)*60000;
 requireValue(f?.schemaVersion===1&&f.baseUrl===targetOrigin&&Array.isArray(f.accounts)&&f.accounts.length===targetVus&&Date.parse(f.expiresAt)>until,'Fixture must have exactly approved identities and cover ramp/hold');
 const users=new Set(),sessions=new Set(),accesses=new Set(),refreshes=new Set(),tasks=new Set(),projects=new Map(),tenantLabels=new Map(),companies=new Set();
 for(const a of f.accounts){
  const access=claims(a.accessToken),refresh=claims(a.refreshToken);
  requireValue(access.type==='tenant'&&refresh.type==='tenant_refresh'&&[access.userId,access.companyId,access.sessionId,a.projectId,a.deniedProjectId].every(v=>typeof v==='string'&&uuid.test(v)),'Invalid tenant-scoped claims or project');
  requireValue(['userId','companyId','sessionId'].every(k=>access[k]===refresh[k])&&Number.isFinite(access.exp)&&Number.isFinite(refresh.exp)&&access.exp>0&&refresh.exp*1000>until,'Token expiry or session mismatch');
  const expiry=Date.parse(a.accessExpiresAt);requireValue(Number.isFinite(expiry)&&expiry>0&&expiry<=access.exp*1000+1000,'Access expiry mismatch');
  requireValue(!users.has(access.userId)&&!sessions.has(access.sessionId)&&!accesses.has(a.accessToken)&&!refreshes.has(a.refreshToken),'Duplicate user/session/token');
  users.add(access.userId);sessions.add(access.sessionId);accesses.add(a.accessToken);refreshes.add(a.refreshToken);companies.add(access.companyId);
  requireValue(typeof a.tenant==='string'&&a.tenant.length>0&&(!tenantLabels.has(a.tenant)||tenantLabels.get(a.tenant)===access.companyId),'Tenant label mismatch');
  tenantLabels.set(a.tenant,access.companyId);
  requireValue(!projects.has(a.projectId)||projects.get(a.projectId)===access.companyId,'Project mapped to multiple companies');projects.set(a.projectId,access.companyId);
  if(profile==='http'){requireValue(uuid.test(a.taskId||'')&&!tasks.has(a.taskId),'HTTP mixed workload requires distinct tasks');tasks.add(a.taskId)}
 }
 requireValue(companies.size>=2&&tenantLabels.size===companies.size,'At least two different synthetic companies required');
 for(const a of f.accounts)requireValue(projects.has(a.deniedProjectId)&&projects.get(a.deniedProjectId)!==projects.get(a.projectId),'Denied project must belong to a distinct fixture company');
 return {valid:true,offlineOnly:true,identities:users.size,tenants:companies.size,projects:projects.size,targetVus,holdMinutes,profile};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [fixture,approval]=process.argv.slice(2);
  requireValue(fixture&&approval,'Supply private fixture and approved workload JSON paths');
  for(const path of [fixture,approval]){const info=await stat(path);requireValue(info.isFile()&&(info.mode&0o077)===0&&info.size<300*1024*1024,'Input must be a bounded private file (mode 0600)')}
  const raw=await readFile(fixture,'utf8'),approved=JSON.parse(await readFile(approval,'utf8'));
  const result=preflight(JSON.parse(raw),approved);
  console.log(JSON.stringify({...result,targetOrigin:approved.targetOrigin,fixtureDigest:createHash('sha256').update(raw).digest('hex')}));
 }catch(e){console.error('Offline preflight failed: '+(e instanceof SyntaxError?'Invalid JSON':e.message));process.exitCode=1}
}
