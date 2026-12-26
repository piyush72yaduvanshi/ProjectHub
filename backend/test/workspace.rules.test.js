import test from 'node:test';
import assert from 'node:assert/strict';
process.env.DATABASE_URL||='postgresql://fake:fake@localhost:5432/fake';
process.env.JWT_SECRET||='test-only-key-1234567890';
const {ruleInput,ruleRecipients,applyTaskRules}=await import('../src/module/tenant/workspace/task-rules.js');
const {redis}=await import('../src/config/redis.js');redis.disconnect();
test('rule schema is bounded, typed, versioned and prohibits arbitrary actions',()=>{
 const valid={status:'BLOCKED',notifyOwner:true,notifyAssignee:false,expectedVersion:null};
 assert.ok(ruleInput.safeParse(valid).success);
 for(const p of [{...valid,status:'IN_PROGRESS'},{...valid,notifyOwner:'true'},{...valid,expectedVersion:0},{...valid,url:'http://example.invalid'},{...valid,actions:[]}])assert.equal(ruleInput.safeParse(p).success,false);
 assert.deepEqual(ruleRecipients({notifyOwner:true,notifyAssignee:true},'a','a'),['a']);
});
test('event matches real status change; active membership and live task read required',async()=>{
 const a={project:{companyId:'tenant',id:'project',ownerId:'owner'}},actor={id:'actor'},old={status:'IN_PROGRESS'},saved={id:'task',status:'BLOCKED',assignedToId:'assignee'};
 const notifications=[],audits=[],reads=[];
 const tx={
  projectTaskRule:{findFirst:async({where})=>{reads.push(where);return{id:'rule',notifyOwner:true,notifyAssignee:true}}},
  user:{findFirst:async({where})=>{assert.equal(where.companyId,'tenant');return where.id==='owner'?null:{id:where.id,companyId:where.companyId}}},
  notification:{create:async({data})=>{notifications.push(data);return{id:'notice'}}},notificationDelivery:{create:async()=>({})},auditLog:{create:async({data})=>{audits.push(data);return{id:'audit'}}}
 };
 assert.equal(await applyTaskRules(tx,a,actor,old,old),0);assert.equal(reads.length,0);
 assert.equal(await applyTaskRules(tx,a,actor,old,saved,{access:async()=>({canReadTasks:false})}),0);
 assert.equal(notifications.length,0);
 assert.equal(await applyTaskRules(tx,a,actor,old,saved,{access:async()=>({canReadTasks:true,scope:'assigned'})}),1);
 assert.equal(notifications[0].recipientId,'assignee');assert.equal(notifications[0].companyId,'tenant');
 assert.equal(audits.at(-1).newValues.delivered,1);
});
