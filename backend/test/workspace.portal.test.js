import test from 'node:test';
import assert from 'node:assert/strict';
import {loadPortalPolicy,portalProjectWhere,portalTaskWhere,portalSummary,portalEvidence} from '../src/module/tenant/workspace/portal.js';
const actor={id:'u1',companyId:'tenant-a',scope:'TENANT'};
const role=(slug,perms,isSystem=false)=>({role:{id:slug,name:slug,slug,isSystem,permissions:perms.map(code=>({permission:{code}}))}});
const roleDb=roles=>({userRole:{findMany:async({where})=>{assert.deepEqual(where,{companyId:actor.companyId,userId:actor.id,role:{companyId:actor.companyId,isActive:true}});return roles}}});
test('portal role labels cannot grant admin or project access; non-project BDE still has summary',async()=>{
 const db=roleDb([role('admin',['intake.read'])]);
 db.lead={groupBy:async({where})=>{assert.deepEqual(where,{companyId:actor.companyId,deletedAt:null});return [{status:'NEW',_count:{_all:2}}]}};
 db.leadActivity={findMany:async({where,take})=>{assert.equal(where.companyId,actor.companyId);assert.equal(where.lead.companyId,actor.companyId);assert.equal(take,8);return []}};
 const p=await loadPortalPolicy(db,actor);
 assert.equal(p.admin,false);assert.equal(portalProjectWhere(p),null);assert.equal(portalTaskWhere(p),null);
 const summary=await portalSummary(db,p);
 assert.deepEqual(summary.groups,{leads:{NEW:2},leadFollowups:[]});
 assert.equal(await loadPortalPolicy(db,{...actor,scope:'PLATFORM'}),null);
});
test('contributor scope combines tenant, project membership, DENY, overview exclusion and assigned/full task criteria',async()=>{
 const p=await loadPortalPolicy(roleDb([role('backend-developer',['projects.read','tasks.read','qa.read'])]),actor);
 const project=portalProjectWhere(p,'qa.read',{fullOnly:true});
 assert.equal(project.companyId,actor.companyId);
 assert.deepEqual(project.AND[0].permissions.none.permission.code.in,['projects.read','qa.read']);
 assert.ok(project.AND[1].OR[1].members.some.isActive);
 assert.ok(project.AND[2].OR[1].AND[1].assignments.none.accessLevel.not==='FULL_ACCESS');
 const tasks=portalTaskWhere(p);
 assert.equal(tasks.companyId,actor.companyId);assert.equal(tasks.OR[0].assignedToId,actor.id);
 assert.equal(tasks.project.AND[2].OR[1].assignments.none.accessLevel,'OVERVIEW_ONLY');
 assert.equal(portalProjectWhere(p,'designs.read'),null);
});
test('summary uses tenant-scoped aggregate and limited assigned-task projection; no unauthorized modules touched',async()=>{
 const db=roleDb([role('developer',['projects.read','tasks.read'])]);const p=await loadPortalPolicy(db,actor);
 db.project={groupBy:async({where})=>{assert.equal(where.companyId,actor.companyId);return [{status:'ACTIVE',_count:{_all:1}}]}};
 db.task={groupBy:async({where})=>{assert.equal(where.companyId,actor.companyId);assert.ok(where.project.AND[0].permissions.none);return [{status:'TODO',_count:{_all:1}}]},count:async({where})=>{assert.equal(where.companyId,actor.companyId);return 1},findMany:async({where,select,take})=>{assert.equal(where.assignedToId,actor.id);assert.equal(take,8);assert.equal(select.description,undefined);return []}};
 const result=await portalSummary(db,p);assert.deepEqual(result.groups.tasks,{TODO:1});assert.equal(result.groups.overdue,1);assert.equal(result.groups.defects,undefined);assert.equal(result.groups.quotations,undefined);
});

test('role assistant evidence includes only authorized structured metrics, not activity text',()=>{
 const records=portalEvidence({generatedAt:'2026-12-25T00:00:00Z',groups:{leads:{NEW:2},leadFollowups:[{subject:'private activity'}],ledger:[{kind:'INVOICE',currency:'INR',_sum:{amount:'10.20'}}]}});
 assert.deepEqual(records.map(r=>r.id),['aggregate-leads','aggregate-ledger']);
 assert.match(records[0].text,/NEW: 2/);assert.match(records[1].text,/INR 10.20/);assert.ok(!JSON.stringify(records).includes('private activity'));
});
