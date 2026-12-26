import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {distributedRateLimit} from '../src/plugins/observability.js';
import {redis} from '../src/config/redis.js';

test('production rate limiter shares atomic expiry script and hashes raw identity',async()=>{
 const calls=[];
 const client={eval:async(...args)=>{calls.push(args);return calls.length}};
 assert.equal(await distributedRateLimit(client,'auth:192.0.2.1',1),true);
 assert.equal(await distributedRateLimit(client,'auth:192.0.2.1',1),false);
 assert.equal(calls[0][2],calls[1][2]);
 assert.ok(!calls[0][2].includes('192.0.2.1'));
 assert.match(calls[0][0],/PEXPIRE/);
 await assert.rejects(()=>distributedRateLimit({eval:async()=>{throw Error('offline')}},'auth:local',1),/offline/);
 redis.disconnect();
});
test('production configuration rejects insecure defaults and accepts explicit synthetic configuration',()=>{
 const env={...process.env,NODE_ENV:'production',DATABASE_URL:'postgresql://ci:synthetic-db-secret@localhost:5432/test',JWT_SECRET:'ci-test-long-unique-jwt-secret-for-test-only',MINIO_ROOT_PASSWORD:'synthetic-ci-storage-credential',REDIS_URL:'redis://:synthetic-ci-cache-credential@localhost:6379',APP_URL:'https://app.example.invalid',CORS_ORIGIN:'https://app.example.invalid'};
 const run=overrides=>spawnSync(process.execPath,['--input-type=module','-e',"import './src/config/env.js'"],{cwd:new URL('..',import.meta.url),env:{...env,...overrides},encoding:'utf8'});
 assert.equal(run({}).status,0);
 for(const override of [{CORS_ORIGIN:'*'},{APP_URL:'http://localhost:5173'},{REDIS_URL:''},{JWT_SECRET:'REPLACE_WITH_64_CHAR_HEX_JWT_SECRET'},{DATABASE_URL:'postgresql://ci:projecthub_secret_password@localhost:5432/test'}])assert.equal(run(override).status,1);
});
