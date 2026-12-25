// Role dashboards are permission-derived, never authorized by a display name.
// Aggregate in PostgreSQL; no N+1 project/record fanout and no sensitive payloads.
export async function loadPortalPolicy(db,user,now=new Date()){
 if(!user?.companyId||!user?.id||user.scope==='PLATFORM')return null;
 const {id:userId,companyId}=user;
 const rows=await db.userRole.findMany({where:{companyId,userId,role:{companyId,isActive:true}},select:{role:{select:{id:true,name:true,slug:true,isSystem:true,permissions:{select:{permission:{select:{code:true}}}}}}}});
 const roles=rows.map(r=>r.role),admin=roles.some(r=>r.isSystem&&['company-admin','admin'].includes(r.slug));
 const permissions=new Set(roles.flatMap(r=>r.permissions.map(p=>p.permission.code)));
 return {companyId,userId,roles,admin,permissions,has:code=>admin||permissions.has(code),
  activeMember:{companyId,userId,isActive:true,leftAt:null},
  activeAssignment:{companyId,userId,isActive:true,AND:[{OR:[{startDate:null},{startDate:{lte:now}}]},{OR:[{endDate:null},{endDate:{gte:now}}]}]}};
}
export function portalProjectWhere(p,permission='projects.read',{fullOnly=false,task=false}={}){
 if(!p?.has('projects.read')||!p.has(permission))return null;
 const {companyId,userId,admin,activeMember,activeAssignment}=p;
 const deny={permissions:{none:{companyId,userId,effect:'DENY',permission:{code:{in:[...new Set(['projects.read',permission])]}}}}};
 const full={OR:[{ownerId:userId},{AND:[{members:{some:activeMember}},{assignments:{none:{...activeAssignment,accessLevel:{not:'FULL_ACCESS'}}}}]}]};
 const accessible={OR:[{ownerId:userId},{members:{some:activeMember}},{assignments:{some:activeAssignment}}]};
 const noOverview={OR:[{ownerId:userId},{assignments:{none:{...activeAssignment,accessLevel:'OVERVIEW_ONLY'}}}]};
 return {companyId,deletedAt:null,AND:[deny,...(!admin?[accessible,...(fullOnly?[full]:[]),...(task?[noOverview]:[])]:[])]};
}
export function portalTaskWhere(p){
 const project=portalProjectWhere(p,'tasks.read',{task:true});if(!project)return null;
 const full=portalProjectWhere(p,'tasks.read',{fullOnly:true,task:true});
 return {companyId:p.companyId,deletedAt:null,project,...(!p.admin?{OR:[{assignedToId:p.userId},{project:full}]}:{})};
}
const counts=async(model,where)=>Object.fromEntries((await model.groupBy({by:['status'],where,_count:{_all:true}})).map(r=>[r.status,r._count._all]));
export async function portalSummary(db,p,now=new Date()){
 const groups={},pending=[];
 const add=(name,promise)=>pending.push(Promise.resolve(promise).then(value=>{groups[name]=value}));
 const projectWhere=portalProjectWhere(p),taskWhere=portalTaskWhere(p);
 if(projectWhere)add('projects',counts(db.project,projectWhere));
 if(taskWhere){
  add('tasks',counts(db.task,taskWhere));
  add('myTasks',counts(db.task,{...taskWhere,assignedToId:p.userId}));
  add('overdue',db.task.count({where:{...taskWhere,dueDate:{lt:now},status:{notIn:['COMPLETED','CANCELLED']}}}));
  add('nextTasks',db.task.findMany({where:{...taskWhere,assignedToId:p.userId,status:{notIn:['COMPLETED','CANCELLED']}},select:{id:true,title:true,status:true,dueDate:true,priority:true,project:{select:{id:true,name:true}}},orderBy:[{dueDate:'asc'},{id:'asc'}],take:8}));
 }
 const scoped=permission=>portalProjectWhere(p,permission,{fullOnly:true});
 const qa=scoped('qa.read'),design=scoped('designs.read'),doc=scoped('documents.read');
 if(qa){
  add('testCases',counts(db.testCase,{companyId:p.companyId,project:qa,deletedAt:null}));
  add('defects',counts(db.defect,{companyId:p.companyId,project:qa}));
 }
 if(design)add('designs',counts(db.design,{companyId:p.companyId,project:design}));
 if(doc)add('documents',counts(db.projectDocument,{companyId:p.companyId,project:doc,deletedAt:null}));
 if(p.has('intake.read')){
  add('leads',counts(db.lead,{companyId:p.companyId,deletedAt:null}));
  add('leadFollowups',db.leadActivity.findMany({where:{companyId:p.companyId,activityType:'FOLLOW_UP',activityAt:{gte:now},lead:{companyId:p.companyId,deletedAt:null,status:{notIn:['LOST','CONVERTED']}}},select:{id:true,subject:true,activityAt:true,lead:{select:{id:true,title:true}}},orderBy:[{activityAt:'asc'},{id:'asc'}],take:8}));
 }
 if(p.has('quotations.read'))add('quotations',counts(db.quotation,{companyId:p.companyId}));
 if(p.has('finance.read'))add('ledger',db.projectLedgerEntry.groupBy({by:['kind','currency'],where:{companyId:p.companyId,project:{companyId:p.companyId,deletedAt:null,permissions:{none:{companyId:p.companyId,userId:p.userId,effect:'DENY',permission:{code:'finance.read'}}}}},_sum:{amount:true}}));
 if(p.has('users.read'))add('users',counts(db.user,{companyId:p.companyId,deletedAt:null}));
 if(p.has('teams.read'))add('teams',db.team.count({where:{companyId:p.companyId,isActive:true,deletedAt:null}}));
 await Promise.all(pending);
 return {roles:p.roles.map(({name,slug})=>({name,slug})),capabilities:{admin:p.admin,permissions:[...p.permissions]},groups,generatedAt:now.toISOString()};
}

// Only structured, already-authorized aggregates are supplied to this local assistant.
// Do not include task descriptions, contact details or free-text activity bodies.
const evidenceLabels={projects:'Projects delivery status',tasks:'Tasks work status',myTasks:'My assigned tasks',overdue:'Overdue tasks',testCases:'QA test cases',defects:'QA defects bugs',designs:'Design reviews assets',documents:'Project documents',leads:'Sales leads pipeline',quotations:'Sales quotations',users:'Company users',teams:'Company teams',ledger:'Finance ledger invoices payments expenses'};
export function portalEvidence(summary){
 return Object.entries(summary.groups).filter(([key])=>evidenceLabels[key]).map(([key,value])=>{
  const text=key==='ledger'?value.map(r=>r.kind+' '+r.currency+' '+String(r._sum.amount??0)).join('; '):typeof value==='number'?String(value):Object.entries(value).map(([status,count])=>status+': '+count).join('; ');
  return {type:'role-summary',id:'aggregate-'+key,title:evidenceLabels[key],text:'Authorized database snapshot: '+(text||'No records')+'. As of '+summary.generatedAt};
 });
}
