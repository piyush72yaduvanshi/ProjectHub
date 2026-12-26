import test from 'node:test';
import assert from 'node:assert/strict';
import {validateWorkInterval,decisionPatch,workLogWhere,workLogInput} from '../src/module/tenant/workspace/worklogs.routes.js';
import {redis} from '../src/config/redis.js';
const now=new Date('2026-12-26T10:00:00Z');
test('timesheets require bounded whole minutes, no future or retroactive unbounded entries',()=>{
 assert.equal(validateWorkInterval(new Date(+now-60*60000),now,now),60);
 for (const [start,end] of [[now,now],[new Date(+now-90*86400000-1000),now],[now,new Date(+now+60000)],[new Date(+now-721*60000),now],[new Date(+now-50000),now]])assert.throws(()=>validateWorkInterval(start,end,now));
 assert.equal(workLogInput.safeParse({taskId:'00000000-0000-4000-8000-000000000001',startedAt:now.toISOString(),endedAt:now.toISOString(),authorId:'forged'}).success,false);
});
test('approval requires explicit capability, independence and pending state',()=>{
 const row={status:'SUBMITTED',authorId:'owner'},member={id:'owner'},reviewer={id:'reviewer'};
 assert.throws(()=>decisionPatch(row,{canApproveWork:true},member,'APPROVE'),/independent/);
 assert.throws(()=>decisionPatch(row,{canApproveWork:false},reviewer,'APPROVE'),/independent/);
 assert.throws(()=>decisionPatch(row,{canApproveWork:true},reviewer,'REJECT'),/reason/);
 assert.equal(decisionPatch(row,{canApproveWork:true},reviewer,'APPROVE','ok',now).status,'APPROVED');
 assert.equal(decisionPatch(row,{},member,'WITHDRAW').status,'WITHDRAWN');
 assert.throws(()=>decisionPatch({...row,status:'APPROVED'},{canApproveWork:true},reviewer,'REJECT','no'),/no longer/);
});
test('work log queries retain tenant, project, task and own author scope',()=>{
 const access={project:{companyId:'c',id:'p'},taskWhere:{companyId:'c',projectId:'p',assignedToId:'u',deletedAt:null},canApproveWork:false};
 assert.deepEqual(workLogWhere(access,{id:'u'}),{companyId:'c',projectId:'p',task:access.taskWhere,authorId:'u'});
 assert.equal(workLogWhere({...access,canApproveWork:true},{id:'u'}).authorId,undefined);
 redis.disconnect();
});
