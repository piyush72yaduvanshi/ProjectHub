'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {readSettings,writeSettings,deleteSettings}=require('../src/settings.cjs');
test('settings persist only normalized origin, safely replace and clear',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ph-settings-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const file=path.join(dir,'desktop-settings.json');
  assert.equal(await readSettings(dir),null);
  const expected={version:1,origin:'https://workspace.example.test'};
  assert.deepEqual(await writeSettings(dir,'https://WORKSPACE.example.test/'),expected);
  assert.deepEqual(await readSettings(dir),expected);
  if(process.platform!=='win32')assert.equal((await fs.stat(file)).mode&0o777,0o600);
  await assert.rejects(writeSettings(dir,'http://untrusted.example.test'));
  assert.deepEqual(await readSettings(dir),expected);
  await writeSettings(dir,'https://other.example.test');
  assert.deepEqual(await fs.readdir(dir),['desktop-settings.json']);
  await deleteSettings(dir);assert.equal(await readSettings(dir),null);
});
test('settings rejects malformed, extra, oversize and insecure stored data',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ph-settings-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const file=path.join(dir,'desktop-settings.json');
  for (const value of ['{',JSON.stringify({version:2,origin:'https://example.test'}),JSON.stringify({version:1,origin:'https://example.test',token:'no'}),JSON.stringify({version:1,origin:'http://example.test'}),'x'.repeat(4097)]) {
    await fs.writeFile(file,value);await assert.rejects(readSettings(dir));
  }
});
