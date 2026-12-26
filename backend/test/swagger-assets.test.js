import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import swagger from '@fastify/swagger';
import ui from '@fastify/swagger-ui';
test('Swagger UI route and local assets load with reviewed patched glob override',async()=>{
 const app=Fastify();
 try{
  await app.register(swagger,{openapi:{info:{title:'Synthetic',version:'1.0.0'}}});
  await app.register(ui,{routePrefix:'/docs'});
  await app.ready();
  assert.equal((await app.inject({url:'/docs/'})).statusCode,200);
  const asset=await app.inject({url:'/docs/static/swagger-ui-bundle.js'});
  assert.equal(asset.statusCode,200);
  assert.ok(asset.body.length>1000);
  const spec=await app.inject({url:'/docs/json'});assert.equal(spec.statusCode,200);
  assert.equal(spec.json().info.title,'Synthetic');
 }finally{await app.close()}
});
