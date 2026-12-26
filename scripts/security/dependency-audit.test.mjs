import test from 'node:test';import assert from 'node:assert/strict';import {classify} from './dependency-audit.mjs';
const report={metadata:{vulnerabilities:{info:0,low:0,moderate:1,high:0,critical:0}},vulnerabilities:{}};
test('audit fail closed on unavailable or critical findings',()=>{assert.equal(classify(report).passed,true);assert.equal(classify({...report,metadata:{vulnerabilities:{...report.metadata.vulnerabilities,critical:1}}}).passed,false);assert.throws(()=>classify({error:'registry down'}));assert.throws(()=>classify({metadata:{vulnerabilities:{}}}))});
