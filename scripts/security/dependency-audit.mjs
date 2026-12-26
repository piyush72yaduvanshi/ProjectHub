import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export function classify(report){
 if(report?.error||!report?.metadata?.vulnerabilities)throw Error('Audit report unavailable');
 const counts=report.metadata.vulnerabilities;
 for(const k of ['info','low','moderate','high','critical'])if(!Number.isInteger(counts[k])||counts[k]<0)throw Error('Invalid audit counts');
 const blockers=Object.entries(report.vulnerabilities||{}).filter(([_,v])=>['high','critical'].includes(v.severity)).map(([name,v])=>({name:/^[a-z0-9@/_.-]+$/i.test(name)?name:'invalid-package-name',severity:v.severity}));
 return {counts,blockers,passed:counts.high===0&&counts.critical===0};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let passed=true;
 for(const dir of ['backend','frontend']){
  try{
   const cmd=spawnSync('npm',['audit','--omit=dev','--json','--audit-level=high'],{cwd:dir,encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024});
   if(cmd.error||cmd.signal||!cmd.stdout)throw Error('Audit process unavailable');
   const result=classify(JSON.parse(cmd.stdout));
   console.log(JSON.stringify({package:dir,...result}));if(!result.passed||cmd.status!==0)passed=false;
  }catch{console.error(dir+': dependency vulnerability scan unavailable (not a pass)');passed=false}
 }
 if(!passed)process.exitCode=1;
}
