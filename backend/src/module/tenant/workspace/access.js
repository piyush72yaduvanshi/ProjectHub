// Single, fail-closed policy for the new board and project knowledge assistant.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid=value=>typeof value==='string'&&uuid.test(value);
const permissions=['projects.read','tasks.read','tasks.manage','documents.read','qa.read','qa.manage','qa.signoff','designs.read','designs.manage','designs.approve','delivery.manage','projects.update','projects.archive','projects.transition','projects.publish','study.manage','study.approve','documents.manage','documents.approve','verification.review','files.read','files.upload','files.delete','worklogs.approve','learning.review','integrations.github.read','capacity.manage','customers.share','automation.manage','chat.read','chat.send'];
export async function getWorkspaceAccess(db,user,projectId,now=new Date()){
  if(!user?.companyId||!isUuid(projectId)||user.scope==='PLATFORM')return null;
  const project=await db.project.findFirst({
    where:{id:projectId,companyId:user.companyId,deletedAt:null},
    select:{id:true,companyId:true,ownerId:true,name:true,code:true,stage:true,status:true,visibility:true,targetEndDate:true},
  });
  if(!project)return null;
  const roles=await db.userRole.findMany({where:{companyId:user.companyId,userId:user.id,role:{companyId:user.companyId,isActive:true}},select:{role:{select:{id:true,slug:true,isSystem:true}}}});
  const admin=roles.some(({role:r})=>r.isSystem&&['company-admin','admin'].includes(r.slug));
  const owner=project.ownerId===user.id;
  const [member,assignments,grants,denials]=await Promise.all([
    db.projectMember.findFirst({where:{companyId:user.companyId,projectId,userId:user.id,isActive:true,leftAt:null},select:{access:true}}),
    db.projectAssignment.findMany({where:{companyId:user.companyId,projectId,userId:user.id,isActive:true,AND:[{OR:[{startDate:null},{startDate:{lte:now}}]},{OR:[{endDate:null},{endDate:{gte:now}}]}]},select:{accessLevel:true}}),
    db.rolePermission.findMany({where:{roleId:{in:roles.map(({role:r})=>r.id)},permission:{code:{in:permissions}}},select:{permission:{select:{code:true}}}}),
    db.projectMemberPermission.findMany({where:{companyId:user.companyId,projectId,userId:user.id,effect:'DENY'},select:{permission:{select:{code:true}}}}),
  ]);
  const allowed=new Set(grants.map(g=>g.permission.code)), denied=new Set(denials.map(g=>g.permission.code));
  const can=permission=>!denied.has(permission)&&(admin||allowed.has(permission));
  // No implicit company-wide access: membership or active assignment required.
  if(!can('projects.read')||(!admin&&!owner&&!member&&!assignments.length))return null;
  const full=admin||owner||(Boolean(member)&&(!assignments.length||assignments.every(a=>a.accessLevel==='FULL_ACCESS')));
  const overviewOnly=!admin&&!owner&&assignments.some(a=>a.accessLevel==='OVERVIEW_ONLY');
  const editable=full&&(admin||owner||['EDIT','ADMIN'].includes(member?.access));
  const canReadTasks=!overviewOnly&&can('tasks.read');
  const writable=!['ARCHIVED','CANCELLED','COMPLETED'].includes(project.status)&&project.stage!=='DELIVERED';
  const canManageTasks=canReadTasks&&editable&&can('tasks.manage')&&writable;
  const canUpdateOwnTasks=!full&&!overviewOnly&&canReadTasks&&can('tasks.manage')&&writable&&member?.access!=='VIEW';
  return {project,admin,owner,can,editable,writable,scope:full?'project':overviewOnly?'overview':'assigned',canReadTasks,canManageTasks,canUpdateOwnTasks,
    canReadStudy:full,canLogWork:canManageTasks||canUpdateOwnTasks,canApproveWork:canManageTasks&&can("worklogs.approve"),canReadDocs:full&&can('documents.read'),canReadQa:full&&can('qa.read'),canReadDesigns:full&&can('designs.read'),canUseExternal:(admin||owner)&&full,
    canManageRules:canManageTasks&&can('automation.manage'),canPlanCapacity:full&&canReadTasks&&can("capacity.manage"),canShareCustomer:full&&editable&&can("customers.share"),canReadGitHub:full&&canReadTasks&&can('integrations.github.read'),canReadDelivery:full&&canReadTasks,canManageQa:editable&&writable&&can('qa.read')&&can('qa.manage'),canSignoffQa:editable&&writable&&can('qa.read')&&can('qa.signoff'),
    canManageDesigns:editable&&writable&&can('designs.read')&&can('designs.manage'),
    canApproveDesigns:editable&&writable&&can('designs.read')&&can('designs.approve'),
    canManageDelivery:editable&&writable&&canReadTasks&&can('qa.read')&&can('delivery.manage'),
    taskWhere:{companyId:user.companyId,projectId,deletedAt:null,...(!full?{assignedToId:user.id}:{})}};
}
export const publicCapabilities=a=>({scope:a.scope,canManageRules:a.canManageRules,canPlanCapacity:a.canPlanCapacity,canShareCustomer:a.canShareCustomer,canLogWork:a.canLogWork,canApproveWork:a.canApproveWork,canComment:a.editable&&a.writable,canTransition:a.editable&&a.writable&&a.can('projects.transition'),canPublish:a.editable&&a.writable&&a.can('projects.publish'),canManageStudy:a.editable&&a.writable&&a.can('study.manage'),canApproveStudy:a.editable&&a.writable&&a.can('study.approve'),canManageDocs:a.editable&&a.writable&&a.can('documents.manage')&&a.can('documents.read'),canApproveDocs:a.editable&&a.writable&&a.can('documents.approve')&&a.can('documents.read'),canRequestReview:a.editable&&a.writable&&a.can('projects.update'),canReadStudy:a.canReadStudy,canReadTasks:a.canReadTasks,canManageTasks:a.canManageTasks,canUpdateOwnTasks:a.canUpdateOwnTasks,canReadDocs:a.canReadDocs,canReadQa:a.canReadQa,canReadDesigns:a.canReadDesigns,canUseExternal:a.canUseExternal,canReadGitHub:a.canReadGitHub,canReadDelivery:a.canReadDelivery,canManageQa:a.canManageQa,canSignoffQa:a.canSignoffQa,canManageDesigns:a.canManageDesigns,canApproveDesigns:a.canApproveDesigns,canManageDelivery:a.canManageDelivery});
