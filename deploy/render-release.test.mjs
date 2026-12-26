import test from 'node:test';import assert from 'node:assert/strict';import {renderRelease} from './render-release.mjs';
const image='registry.example.test/projecthub@sha256:'+'a'.repeat(64);
const c={environment:'staging',namespace:'projecthub-stage',origin:'https://stage.example.test',commit:'a'.repeat(40),apiImage:image,uiImage:image,migrationImage:image,ingressClass:'nginx',ingressNamespace:'ingress-nginx',ingressPodLabel:{key:'app',value:'ingress-nginx'},tlsSecret:'stage-tls',runtimeSecret:'runtime-secret',migrationSecret:'migration-secret',retentionSecret:'retention-secret',minReplicas:2,maxReplicas:10};
test('migration gated separately; runtime private, TLS, probes, HPA and no AI defaults',()=>{
 const app=renderRelease(c,'app');assert.equal(app.length,10);
 assert.ok(app.filter(x=>x.kind==='Service').every(s=>s.spec.type==='ClusterIP'));
 const api=app.find(x=>x.kind==='Deployment'&&x.metadata.name==='projecthub-api').spec.template.spec;
 assert.equal(api.securityContext.runAsNonRoot,true);assert.equal(api.automountServiceAccountToken,false);
 assert.equal(api.containers[0].env.find(x=>x.name==='PROJECTHUB_RAG_CORPUS').value,'false');
 assert.equal(api.containers[0].readinessProbe.httpGet.path,'/api/v1/health/ready');
 assert.equal(app.find(x=>x.kind==='Ingress').spec.tls[0].hosts[0],'stage.example.test');
 assert.equal(app.filter(x=>x.kind==='NetworkPolicy').length,2);
 assert.equal(renderRelease(c,'migration')[0].spec.template.spec.containers[0].env[0].valueFrom.secretKeyRef.name,c.migrationSecret);
 assert.equal(renderRelease(c,'retention')[0].spec.schedule,'*/5 * * * *');
 assert.ok(!JSON.stringify(app).includes('DATABASE_URL'));
});
test('reject insecure origin, mutable images and shared privileges',()=>{
 for(const bad of [{...c,origin:'http://stage.example.test'},{...c,apiImage:'projecthub:latest'},{...c,migrationSecret:c.runtimeSecret},{...c,maxReplicas:1000}])assert.throws(()=>renderRelease(bad,'app'));
});
