// Offline renderer only. Never contacts the cluster, creates secrets or deploys resources.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {verifySignedLaunchEvidence} from '../scripts/release/launch-gate.mjs';
const dns=/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const image=/^[a-z0-9][a-z0-9./:_-]*@sha256:[a-f0-9]{64}$/;
function valid(ok,msg){if(!ok)throw Error(msg)}
export function renderRelease(c,phase,approval){
 valid(c&&['staging','production'].includes(c.environment)&&dns.test(c.namespace||'')&&dns.test(c.ingressClass||'')&&dns.test(c.ingressNamespace||'')&&dns.test(c.tlsSecret||''),'Explicit reviewed environment, namespace, ingress and TLS secret required');
 valid(['migration','app','retention'].includes(phase)&&/^[a-f0-9]{40}$/.test(c.commit||''),'Explicit phase and full commit required');
 valid([c.apiImage,c.uiImage,c.migrationImage].every(x=>typeof x==='string'&&image.test(x)&&!x.includes('example.invalid')),'Release image digest required for every image');
 valid([c.runtimeSecret,c.migrationSecret,c.retentionSecret].every(x=>dns.test(x||''))&&new Set([c.runtimeSecret,c.migrationSecret,c.retentionSecret]).size===3,'Separate provisioned secrets required');
 let origin;try{origin=new URL(c.origin)}catch{throw Error('Invalid application HTTPS origin')}
 valid(origin.protocol==='https:'&&origin.origin===c.origin&&!origin.port&&!origin.username&&!origin.password&&origin.hostname.includes('.')&&!origin.hostname.endsWith('.invalid'),'Application HTTPS origin required');
 valid(Number.isInteger(c.minReplicas)&&c.minReplicas>=2&&c.minReplicas<=10&&Number.isInteger(c.maxReplicas)&&c.maxReplicas>=c.minReplicas&&c.maxReplicas<=40,'Reviewed bounded replica range required');
 // Rendering a production manifest is fail closed; the operator must still verify real
 // evidence and admission controls. The trusted reviewer key is not taken from JSON config.
 if(c.environment==='production')verifySignedLaunchEvidence(c,approval);
 valid(c.enableExternalAI===undefined||typeof c.enableExternalAI==='boolean','Explicit boolean AI option required');
 valid(!c.enableExternalAI||c.environment==='production','Staging external AI must use a separately reviewed synthetic test deployment');
 const aiEnabled=c.enableExternalAI===true?'true':'false';
 const ns=c.namespace,revision=c.commit.slice(0,12),meta=(name,labels={})=>({name,namespace:ns,labels:{'app.kubernetes.io/part-of':'projecthub',...labels},annotations:{'projecthub/revision':c.commit}});
 const sc={allowPrivilegeEscalation:false,capabilities:{drop:['ALL']},readOnlyRootFilesystem:true};
 const podSC={runAsNonRoot:true,runAsUser:1000,seccompProfile:{type:'RuntimeDefault'}};
 const secretEnv=(name,key)=>({name,valueFrom:{secretKeyRef:{name:key,key:'url'}}});
 const basePod={automountServiceAccountToken:false,securityContext:podSC};
 const tmp={name:'tmp',emptyDir:{sizeLimit:'64Mi'}};
 const mount={name:'tmp',mountPath:'/tmp'};
 const nodeContainer={securityContext:sc,volumeMounts:[mount],resources:{requests:{cpu:'250m',memory:'256Mi'},limits:{cpu:'1',memory:'512Mi'}}};
 if(phase==='migration')return [{apiVersion:'batch/v1',kind:'Job',metadata:meta('projecthub-migrate-'+revision),spec:{backoffLimit:0,activeDeadlineSeconds:900,ttlSecondsAfterFinished:86400,template:{spec:{...basePod,restartPolicy:'Never',volumes:[tmp],containers:[{...nodeContainer,name:'migration',image:c.migrationImage,command:['./node_modules/.bin/prisma','migrate','deploy'],env:[secretEnv('DATABASE_URL',c.migrationSecret)]}]}}}}];
 if(phase==='retention')return [{apiVersion:'batch/v1',kind:'CronJob',metadata:meta('projecthub-vector-retention'),spec:{schedule:'*/5 * * * *',concurrencyPolicy:'Forbid',startingDeadlineSeconds:180,successfulJobsHistoryLimit:2,failedJobsHistoryLimit:3,jobTemplate:{spec:{backoffLimit:1,activeDeadlineSeconds:240,template:{spec:{...basePod,restartPolicy:'Never',volumes:[tmp],containers:[{...nodeContainer,name:'retention',image:c.apiImage,command:['node','scripts/vector-retention.mjs'],env:[{name:'PROJECTHUB_VECTOR_RETENTION_ACK',value:'APPROVED_RETENTION_JOB'},secretEnv('VECTOR_RETENTION_DATABASE_URL',c.retentionSecret)]}]}}}}}}];
 const api='projecthub-api',ui='projecthub-ui',label=name=>({'app.kubernetes.io/name':name}),env=(name,value)=>({name,value});
 const deployment=(name,replicas,spec)=>({apiVersion:'apps/v1',kind:'Deployment',metadata:meta(name,label(name)),spec:{replicas,selector:{matchLabels:label(name)},strategy:{type:'RollingUpdate',rollingUpdate:{maxUnavailable:0,maxSurge:1}},template:{metadata:{labels:label(name),annotations:{'projecthub/revision':c.commit}},spec:{automountServiceAccountToken:false,terminationGracePeriodSeconds:60,...spec}}}});
 const apiPod=deployment(api,c.minReplicas,{securityContext:podSC,volumes:[tmp],containers:[{...nodeContainer,name:'api',image:c.apiImage,ports:[{name:'http',containerPort:5000}],envFrom:[{secretRef:{name:c.runtimeSecret}}],env:[env('NODE_ENV','production'),env('APP_URL',origin.origin),env('CORS_ORIGIN',origin.origin),env('TRUST_PROXY_HOPS','1'),env('PROJECTHUB_AI_EXTERNAL',aiEnabled),env('PROJECTHUB_RAG_EXTERNAL',aiEnabled),env('PROJECTHUB_RAG_EMBEDDINGS',aiEnabled),env('PROJECTHUB_RAG_VECTOR_CACHE',aiEnabled),env('PROJECTHUB_RAG_CORPUS',aiEnabled)],startupProbe:{httpGet:{path:'/api/v1/health/live',port:'http'},periodSeconds:5,failureThreshold:36},livenessProbe:{httpGet:{path:'/api/v1/health/live',port:'http'},periodSeconds:10},readinessProbe:{httpGet:{path:'/api/v1/health/ready',port:'http'},periodSeconds:10,timeoutSeconds:5}}]});
 // Existing nginx image uses root master to bind port 80 and switch to unprivileged workers.
 // The API uses a nonroot read-only filesystem; nginx root master limitation is documented.
 const uiPod=deployment(ui,2,{securityContext:{seccompProfile:{type:'RuntimeDefault'}},containers:[{name:'ui',image:c.uiImage,ports:[{name:'http',containerPort:80}],securityContext:{allowPrivilegeEscalation:false,capabilities:{drop:['ALL'],add:['NET_BIND_SERVICE','SETGID','SETUID','CHOWN','DAC_OVERRIDE']}},resources:{requests:{cpu:'100m',memory:'64Mi'},limits:{cpu:'500m',memory:'256Mi'}},readinessProbe:{httpGet:{path:'/',port:'http'},periodSeconds:10},livenessProbe:{httpGet:{path:'/',port:'http'},periodSeconds:20}}]});
 const service=(name,port)=>({apiVersion:'v1',kind:'Service',metadata:meta(name,label(name)),spec:{type:'ClusterIP',selector:label(name),ports:[{name:'http',port,targetPort:'http'}]}});
 const path=(prefix,name,port)=>({path:prefix,pathType:'Prefix',backend:{service:{name,port:{number:port}}}});
 const ingress={apiVersion:'networking.k8s.io/v1',kind:'Ingress',metadata:meta('projecthub'),spec:{ingressClassName:c.ingressClass,tls:[{hosts:[origin.hostname],secretName:c.tlsSecret}],rules:[{host:origin.hostname,http:{paths:[path('/api/v1',api,5000),path('/',ui,80)]}}]}};
 const hpa={apiVersion:'autoscaling/v2',kind:'HorizontalPodAutoscaler',metadata:meta(api),spec:{scaleTargetRef:{apiVersion:'apps/v1',kind:'Deployment',name:api},minReplicas:c.minReplicas,maxReplicas:c.maxReplicas,metrics:[{type:'Resource',resource:{name:'cpu',target:{type:'Utilization',averageUtilization:70}}}]}};
 const pdb=name=>({apiVersion:'policy/v1',kind:'PodDisruptionBudget',metadata:meta(name),spec:{minAvailable:1,selector:{matchLabels:label(name)}}});
 // Explicit namespace + pod selector: API is reachable only from reviewed ingress controller pods.
 valid(c.ingressPodLabel&&typeof c.ingressPodLabel.key==='string'&&typeof c.ingressPodLabel.value==='string'&&c.ingressPodLabel.key.length>0&&c.ingressPodLabel.value.length>0,'Ingress-controller pod label required');
 const policy=(name,port)=>({apiVersion:'networking.k8s.io/v1',kind:'NetworkPolicy',metadata:meta(name),spec:{podSelector:{matchLabels:label(name)},policyTypes:['Ingress'],ingress:[{from:[{namespaceSelector:{matchLabels:{'kubernetes.io/metadata.name':c.ingressNamespace}},podSelector:{matchLabels:{[c.ingressPodLabel.key]:c.ingressPodLabel.value}}}],ports:[{protocol:'TCP',port}]}]}});
 return [apiPod,uiPod,service(api,5000),service(ui,80),ingress,hpa,pdb(api),pdb(ui),policy(api,5000),policy(ui,80)];
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const [phase,path,evidence,signature,key]=process.argv.slice(2),config=JSON.parse(await readFile(path,'utf8'));const approval=config.environment==='production'?{evidenceBytes:await readFile(evidence),signature:await readFile(signature),reviewerPublicKey:await readFile(key)}:undefined;console.log(JSON.stringify({apiVersion:'v1',kind:'List',items:renderRelease(config,phase,approval)},null,2))}
 catch(e){console.error('Release render refused: '+e.message);process.exitCode=1}
}
