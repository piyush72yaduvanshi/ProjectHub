'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {normalizeOrigin, samePortal, safeExternal, allowedDownload, portalPartition, clipboardWriteOnly} = require('../src/security.cjs');
const origin = 'https://portal.example.test';
test('only canonical HTTPS origins are accepted', () => {
  assert.equal(normalizeOrigin(' https://PORTAL.example.test:443/ '), origin);
  for (const invalid of ['http://portal.example.test','http://127.0.0.1:4173','https://user:pw@portal.example.test','https://portal.example.test/a','https://portal.example.test?','https://portal.example.test#','https://portal.example.test\\evil','javascript:alert(1)','file:///etc/passwd','https:portal.example.test','https://por\ttal.example.test','https:///' , null, 'https://'+'a'.repeat(520)]) assert.throws(()=>normalizeOrigin(invalid));
});
test('loopback exception is explicit and narrow', () => {
  const opts={allowTestLoopback:true};
  assert.equal(normalizeOrigin('http://127.0.0.1:4173',opts),'http://127.0.0.1:4173');
  for (const value of ['http://localhost:4173','http://127.0.0.2:4173','http://127.0.0.1','http://192.168.1.2:4173']) assert.throws(()=>normalizeOrigin(value,opts));
});
test('navigation and downloads are isolated to the chosen origin',()=>{
  assert.equal(samePortal(origin+'/workspace?tab=board',origin),true);
  for (const value of ['http://portal.example.test','https://portal.example.test.evil.test','https://portal.example.test:444','https://portal.example.test@evil.test','file:///etc/passwd','blob:'+origin+'/identifier','projecthub-app://launcher/index.html']) assert.equal(samePortal(value, origin),false);
  assert.equal(allowedDownload('blob:'+origin+'/identifier',origin),true);
  assert.equal(allowedDownload(origin+'/export',origin),true);
  for(const v of ['blob:https://evil.test/x','https://evil.test/file','data:text/plain,hello','file:///tmp/file'])assert.equal(allowedDownload(v,origin),false);
});
test('external links and permissions fail closed',()=>{
  assert.equal(safeExternal('https://docs.example.test/page'),'https://docs.example.test/page');
  for(const v of ['http://docs.example.test','mailto:x@example.test','file:///tmp/a','https://a:b@example.test','javascript:alert(1)']) assert.equal(safeExternal(v),null);
  assert.equal(clipboardWriteOnly('clipboard-sanitized-write',origin,origin),true);
  for(const p of ['clipboard-read','media','geolocation','notifications','usb','serial'])assert.equal(clipboardWriteOnly(p,origin,origin),false);
  assert.equal(clipboardWriteOnly('clipboard-sanitized-write','https://other.example.test',origin),false);
});
test('server origin partitions are stable and distinct',()=>{
  assert.match(portalPartition(origin),/^persist:projecthub-[a-f0-9]{64}$/);
  assert.equal(portalPartition(origin),portalPartition(origin));
  assert.notEqual(portalPartition(origin),portalPartition('https://other.example.test'));
});
