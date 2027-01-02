import test from 'node:test';
import assert from 'node:assert/strict';
import {proposeAllocation,allocationDigest} from '../src/module/tenant/workspace/resource-allocation.js';
import {leaveInput,applyLeaveDecision} from '../src/module/tenant/workspace/leave.routes.js';
const stamp='2027-01-02T10:00:00.000Z';
const members=[
 {userId:'a',name:'A',availableMinutes:100,plannedMinutes:70,estimatedMinutes:10,unestimatedCount:0},
 {userId:'b',name:'B',availableMinutes:100,plannedMinutes:null,estimatedMinutes:0,unestimatedCount:1}
];
const tasks=[{id:'1',title:'Low',priority:'LOW',estimatedMinutes:60,updatedAt:stamp},{id:'2',title:'High',priority:'HIGH',estimatedMinutes:40,updatedAt:stamp},{id:'3',title:'Missing',priority:'MEDIUM',estimatedMinutes:null,updatedAt:stamp}];
test('allocator prioritizes tasks, honors explicit caps, refuses unknown demand and never splits or overbooks',()=>{
 const plan=proposeAllocation(members,tasks);
 assert.deepEqual(plan.assignments.map(a=>[a.taskId,a.userId]),[['2','a']]);
 assert.deepEqual(plan.unassigned.map(a=>a.reason),['ESTIMATE_REQUIRED','NO_CAPACITY']);
 assert.equal(plan.members[0].remainingMinutes,20);assert.equal(plan.members[1].remainingMinutes,0);
 assert.deepEqual(proposeAllocation([...members].reverse(),[...tasks].reverse()),plan);
 const scope={projectId:'p'},pattern={weekdays:[1]};
 const digest=allocationDigest(scope,pattern,members,tasks,plan);
 assert.equal(digest,allocationDigest(scope,pattern,[...members].reverse(),[...tasks].reverse(),plan));
 assert.notEqual(digest,allocationDigest(scope,pattern,[{...members[0],availableMinutes:99},members[1]],tasks,plan));
 assert.notEqual(digest,allocationDigest(scope,pattern,members,[{...tasks[0],updatedAt:'2027-01-02T10:01:00.000Z'},...tasks.slice(1)],plan));
});
test('leave interval rejects excessive duration and arbitrary personal fields',()=>{
 const base={requestId:'2f785be6-9513-49bb-91c5-2d6e98200934',startAt:stamp,endAt:'2027-01-03T10:00:00.000Z'};
 assert.ok(leaveInput.safeParse(base).success);
 assert.ok(!leaveInput.safeParse({...base,endAt:'2027-03-03T10:00:00.000Z'}).success);
 assert.ok(!leaveInput.safeParse({...base,reason:'private'}).success);
});
test('leave decision disallows self approval and stale or cross-scope records',async()=>{
 const a={project:{companyId:'c',id:'p'},canPlanCapacity:true,canManageTasks:true};
 const row={id:'l',status:'PENDING',userId:'requester',updatedAt:new Date(stamp)};
 let writes=0;
 const tx={projectLeaveRequest:{findFirst:async({where})=>{assert.equal(where.companyId,'c');assert.equal(where.projectId,'p');return where.id==='l'?row:null},updateMany:async()=>{writes++;return{count:1}}}};
 const p={action:'APPROVED',expectedUpdatedAt:new Date(stamp)};
 await assert.rejects(applyLeaveDecision(tx,a,{id:'requester'},'l',p),e=>e.statusCode===403);
 await assert.rejects(applyLeaveDecision(tx,a,{id:'manager'},'l',{...p,expectedUpdatedAt:new Date(0)}),e=>e.statusCode===409);
 await assert.rejects(applyLeaveDecision(tx,a,{id:'manager'},'foreign',p),e=>e.statusCode===404);
 assert.equal(writes,0);
});
