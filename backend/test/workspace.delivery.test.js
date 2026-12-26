import test from 'node:test';
import assert from 'node:assert/strict';
process.env.DATABASE_URL||='postgresql://test:test@localhost:5432/test';
process.env.JWT_SECRET||='test-only-secret-with-32-characters';
const {wouldCycle,assertTaskDependencyTransition,assertReleaseReady}=await import('../src/module/tenant/workspace/delivery.js');
const {deliveryInputs}=await import('../src/module/tenant/workspace/delivery.routes.js');
const {qaInputs,qaEvidence,requireQaAccess}=await import('../src/module/tenant/qa/qa.routes.js');
const {randomUUID}=await import('node:crypto');
const scope={companyId:randomUUID(),projectId:randomUUID()},a=randomUUID(),b=randomUUID(),c=randomUUID();
test('dependency cycle detection: direct, transitive, self, unrelated and long graph',()=>{
 const edges=[{dependentId:a,prerequisiteId:b},{dependentId:b,prerequisiteId:c}];
 assert(wouldCycle(edges,c,a));assert(wouldCycle(edges,a,a));assert(!wouldCycle(edges,a,c));assert(!wouldCycle(edges,c,randomUUID()));
 const large=Array.from({length:4999},(_,i)=>({dependentId:String(i),prerequisiteId:String(i+1)}));assert(wouldCycle(large,'4999','0'));
});
test('dependency guards use the actual tenant/project and block both movement and reopening',async()=>{
 const calls=[];const db={deliveryDependency:{findFirst:async q=>{calls.push(q);return {prerequisiteId:b}}}};
 await assert.rejects(()=>assertTaskDependencyTransition(db,scope,a,'TODO','IN_PROGRESS'),{statusCode:409});
 await assert.rejects(()=>assertTaskDependencyTransition(db,scope,a,'COMPLETED','TODO'),{statusCode:409});
 assert.equal(calls[0].where.companyId,scope.companyId);assert.equal(calls[0].where.projectId,scope.projectId);assert.equal(calls[1].where.prerequisiteId,a);
 await assertTaskDependencyTransition(db,scope,a,'TODO','TODO');assert.equal(calls.length,2);
});
test('release plan uniqueness and GitHub PR URL validation reject unexpected data',()=>{
 assert(!deliveryInputs.release.safeParse({version:'1',taskIds:[a,a]}).success);
 assert(!deliveryInputs.review.safeParse({kind:'CODE',taskId:a,title:'Review',pullRequestUrl:'https://github.com.evil.example/x/y/pull/1'}).success);
 assert(!deliveryInputs.review.safeParse({kind:'CODE',taskId:a,title:'Review',pullRequestUrl:'https://github.com/x/y/pull/1?token=secret'}).success);
 assert(deliveryInputs.review.safeParse({kind:'CODE',taskId:a,title:'Review',pullRequestUrl:'https://github.com/x/y/pull/1'}).success);
 assert(!qaInputs.run.safeParse({testCaseIds:[a,a]}).success);
 assert(!qaInputs.execution.safeParse({testCaseId:a,result:'PASS',companyId:b}).success);
});
test('QA fails closed for unauthorized actor and read-only roles',async()=>{
 await assert.rejects(()=>requireQaAccess({}, {},scope.projectId,'canManageQa',async()=>null),{statusCode:404});
 await assert.rejects(()=>requireQaAccess({}, {},scope.projectId,'canManageQa',async()=>({canReadQa:true,canManageQa:false})),{statusCode:403});
});
test('completed QA run requires all recorded results passing and no invalid scope',async()=>{
 const db={testRun:{findFirst:async()=>({id:a,status:'COMPLETED'})},testExecution:{groupBy:async()=>[{result:'PASS',_count:{_all:2}},{result:'FAIL',_count:{_all:1}}],count:async()=>0}};
 assert.equal((await qaEvidence(db,scope,a)).ready,false);
 db.testExecution.groupBy=async()=>[{result:'PASS',_count:{_all:2}}];assert.equal((await qaEvidence(db,scope,a)).ready,true);
 db.testExecution.count=async()=>1;assert.equal((await qaEvidence(db,scope,a)).ready,false);
 db.testExecution.count=async()=>0;db.testExecution.groupBy=async()=>[];assert.equal((await qaEvidence(db,scope,a)).ready,false);
});
test('release requires every item reviewed, no unresolved bugs, and exact-run latest approved signoff',async()=>{
 const db={deliveryReleaseTask:{findMany:async()=>[{taskId:a,task:{status:'COMPLETED'}},{taskId:b,task:{status:'COMPLETED'}}]},deliveryDependency:{findFirst:async()=>null},deliveryReview:{findMany:async()=>[{taskId:a,kind:'CODE',status:'APPROVED'}]},testRun:{findFirst:async()=>({id:c,status:'COMPLETED'})},testExecution:{groupBy:async()=>[{result:'PASS',_count:{_all:2}}],count:async()=>0},defect:{count:async()=>0},qASignoff:{findFirst:async q=>{assert.equal(q.where.testRunId,c);assert.equal(q.where.companyId,scope.companyId);return {status:'REJECTED'}}}};
 const r={id:randomUUID(),qaRunId:c};
 await assert.rejects(()=>assertReleaseReady(db,scope,r),/Every release work item/);
 db.deliveryReview.findMany=async()=>[a,b].map(taskId=>({taskId,kind:'CODE',status:'APPROVED'}));
 await assert.rejects(()=>assertReleaseReady(db,scope,r),/QA signoff/);
 db.qASignoff.findFirst=async()=>({status:'APPROVED',signedAt:new Date()});await assertReleaseReady(db,scope,r);
 db.defect.count=async()=>1;await assert.rejects(()=>assertReleaseReady(db,scope,r),/unresolved/);
});

test('design links are restricted to known Figma URLs and exact version decisions',async()=>{const {designInputs}=await import('../src/module/tenant/design/design.routes.js');assert(designInputs.create.safeParse({name:'Prototype',prototypeUrl:'https://www.figma.com/design/Example123/Prototype'}).success);assert(!designInputs.create.safeParse({name:'Prototype',prototypeUrl:'https://figma.com.evil.example/design/123'}).success);assert(!designInputs.review.safeParse({status:'APPROVED'}).success);assert(!designInputs.review.safeParse({status:'REJECTED',versionId:a,expectedUpdatedAt:new Date().toISOString(),comment:''}).success)});
