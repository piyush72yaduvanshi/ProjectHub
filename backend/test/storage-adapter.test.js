import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
process.env.NODE_ENV='test';
process.env.DATABASE_URL ||= 'postgresql://isolated:isolated@127.0.0.1:5432/isolated';
process.env.JWT_SECRET='isolated-storage-adapter-test-secret';
const {createStorageAdapter}=await import('../src/config/minio.js');

test('storage adapter preserves content type, exact body length, streams and object operations',async()=>{
 const calls=[], body=Readable.from(['file']);
 const adapter=createStorageAdapter({send:async command=>{
  calls.push(command);
  if(command.constructor.name==='GetObjectCommand')return {Body:body};
  if(command.constructor.name==='ListBucketsCommand')return {Buckets:[{Name:'docs'}]};
  return {};
 }});
 assert.equal(await adapter.bucketExists('docs'),true);
 await adapter.makeBucket('docs');
 assert.deepEqual(await adapter.listBuckets(),[{Name:'docs'}]);
 await adapter.putObject('docs','tenant/file',Buffer.from('file'),4,{'Content-Type':'text/plain'});
 assert.equal(await adapter.getObject('docs','tenant/file'),body);
 await adapter.removeObject('docs','tenant/file');
 assert.equal(calls[3].input.ContentType,'text/plain');assert.equal(calls[3].input.ContentLength,4);
 assert.deepEqual(calls.map(c=>c.constructor.name),['HeadBucketCommand','CreateBucketCommand','ListBucketsCommand','PutObjectCommand','GetObjectCommand','DeleteObjectCommand']);
 await assert.rejects(adapter.putObject('docs','tenant/file',Buffer.from('file'),5));
});

test('only missing bucket is treated as absent; authorization failures propagate',async()=>{
 const missing=createStorageAdapter({send:async()=>{throw Object.assign(new Error('missing'),{$metadata:{httpStatusCode:404}})}});
 assert.equal(await missing.bucketExists('docs'),false);
 const denied=createStorageAdapter({send:async()=>{throw Object.assign(new Error('denied'),{$metadata:{httpStatusCode:403}})}});
 await assert.rejects(denied.bucketExists('docs'),/denied/);
});
