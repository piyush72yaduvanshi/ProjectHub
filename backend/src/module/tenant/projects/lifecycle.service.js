/**
 * Centralized Project Lifecycle Transition Engine
 * Enforces: INTAKE -> QUOTATION -> STUDY -> DOCUMENTATION -> DESIGN -> VERIFICATION -> PUBLISHED -> EXECUTION -> QA -> DELIVERED
 */

import {assertReleaseReady} from '../workspace/delivery.js';
import {getWorkspaceAccess} from '../workspace/access.js';
import { prisma } from '../../../config/prisma.js';
import { createTenantAuditLog, createTenantNotification } from '../shared/tenant.helpers.js';

export const LIFECYCLE_STAGES = [
  'INTAKE',
  'QUOTATION',
  'STUDY',
  'DOCUMENTATION',
  'DESIGN',
  'VERIFICATION',
  'PUBLISHED',
  'EXECUTION',
  'QA',
  'DELIVERED',
];

const STAGE_INDEX = Object.fromEntries(LIFECYCLE_STAGES.map((s, i) => [s, i]));

const ALLOWED_BACKWARD_TRANSITIONS = {
  VERIFICATION: ['DOCUMENTATION', 'DESIGN'],
  QA: ['EXECUTION'],
  DESIGN: ['DOCUMENTATION'],
};

function makeErr(message, statusCode = 400, code = 'INVALID_STAGE_TRANSITION') {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

/**
 * Validate gate prerequisites before entering `toStage`.
 */
export async function validateStageGate(project, toStage, metadata = {}, db = prisma) {
  const fromIdx = STAGE_INDEX[project.stage];
  const toIdx = STAGE_INDEX[toStage];

  if (fromIdx === undefined || toIdx === undefined) {
    throw makeErr(`Unknown lifecycle stage: ${toStage}`);
  }
  if (project.stage === toStage) {
    throw makeErr(`Project is already in ${toStage} stage`, 409, 'STAGE_CONFLICT');
  }

  // Allow explicit backward revision transitions
  const allowedBack = ALLOWED_BACKWARD_TRANSITIONS[project.stage] || [];
  if (toIdx < fromIdx) {
    if (!allowedBack.includes(toStage)) {
      throw makeErr(
        `Cannot move backward from ${project.stage} to ${toStage}`,
        400,
        'INVALID_STAGE_TRANSITION'
      );
    }
    return { direction: 'BACKWARD' };
  }

  // Forward transitions must advance exactly one stage (no skipping mandatory stages)
  if (toIdx !== fromIdx + 1) {
    throw makeErr(
      `Cannot skip stages from ${project.stage} to ${toStage}. Next required stage is ${LIFECYCLE_STAGES[fromIdx + 1]}.`,
      400,
      'STAGE_SKIP_NOT_ALLOWED'
    );
  }

  // Gate checks per target stage
  if (toStage === 'QUOTATION') {
    if (!project.description && !project.clientId) {
      throw makeErr('Project must have a description/scope or client before entering QUOTATION', 400, 'GATE_REQUIREMENT_UNMET');
    }
  } else if (toStage === 'STUDY') {
    // Require an APPROVED quotation for this project or client
    const approvedQuotation = await db.quotation.findFirst({
      where: {
        companyId: project.companyId,
        status: 'APPROVED',
        OR: [
          ...(project.clientId ? [{ clientId: project.clientId }] : []),
          { metadata: { path: ['projectId'], equals: project.id } },
        ],
      },
      select: { id: true, quotationNo: true },
    });
    if (!approvedQuotation) {
      throw makeErr(
        'An APPROVED quotation is required before moving to STUDY stage',
        400,
        'QUOTATION_APPROVAL_REQUIRED'
      );
    }
  } else if (toStage === 'DOCUMENTATION') {
    const latestStudy=await db.projectEvent.findFirst({where:{companyId:project.companyId,projectId:project.id,eventType:'STUDY_SAVED'},orderBy:[{createdAt:'desc'},{id:'desc'}]});
    const approval=latestStudy&&await db.projectEvent.findFirst({where:{companyId:project.companyId,projectId:project.id,eventType:'STUDY_APPROVED',metadata:{path:['studyEventId'],equals:latestStudy.id},actorId:{not:latestStudy.actorId}},select:{id:true}});
    if (!approval) {
      throw makeErr(
        'Study approval is required before moving to DOCUMENTATION',
        400,
        'STUDY_APPROVAL_REQUIRED'
      );
    }
  } else if (toStage === 'DESIGN') {
    const verifiedDoc = await db.projectDocument.findFirst({
      where: {
        companyId: project.companyId,
        projectId: project.id,
        deletedAt: null,
        status: { in: ['VERIFIED', 'PUBLISHED', 'LOCKED'] },
      },
      select: { id: true },
    });
    if (!verifiedDoc) {
      throw makeErr(
        'Verified project documentation is required before moving to DESIGN',
        400,
        'DOCUMENT_APPROVAL_REQUIRED'
      );
    }
  } else if (toStage === 'VERIFICATION') {
    const approvedDesign = await db.design.findFirst({
      where: {
        companyId: project.companyId,
        projectId: project.id,
        status: 'APPROVED',
      },
      select: { id: true },
    });
    if (!approvedDesign) {
      throw makeErr(
        'At least one APPROVED design is required before moving to VERIFICATION',
        400,
        'DESIGN_APPROVAL_REQUIRED'
      );
    }
  } else if (toStage === 'PUBLISHED') {
    const doc=await db.projectDocument.findFirst({where:{companyId:project.companyId,projectId:project.id,deletedAt:null,status:'VERIFIED'},select:{id:true,currentVersionNumber:true}});
    const ver=doc&&await db.documentVersion.findFirst({where:{companyId:project.companyId,documentId:doc.id,versionNumber:doc.currentVersionNumber,status:'VERIFIED'},select:{id:true}});
    const approvedReview = ver&&await db.projectReview.findFirst({
      where: {
        companyId: project.companyId,
        projectId: project.id,
        status: 'APPROVED',type:'FINAL_VERIFICATION',documentVersionId:ver.id,requestedById:{not:null},
      },
      select: {id:true,reviewerId:true,requestedById:true},
    });
    if (!approvedReview||approvedReview.reviewerId===approvedReview.requestedById) {
      throw makeErr(
        'Verification approval is required before publishing the project',
        400,
        'VERIFICATION_APPROVAL_REQUIRED'
      );
    }
  } else if (toStage === 'EXECUTION') {
    if (project.stage !== 'PUBLISHED') {
      throw makeErr('Project must be PUBLISHED before EXECUTION', 400, 'PUBLICATION_REQUIRED');
    }
  } else if (toStage === 'QA') {
    const totalTasks = await db.task.count({
      where: { companyId: project.companyId, projectId: project.id, deletedAt: null, status: { not: 'CANCELLED' } },
    });
    const incompleteTasks = await db.task.count({
      where: {
        companyId: project.companyId,
        projectId: project.id,
        deletedAt: null,
        status: { notIn: ['COMPLETED', 'CANCELLED'] },
      },
    });
    if (totalTasks === 0 || incompleteTasks > 0) {
      throw makeErr(
        `All execution tasks must be COMPLETED before entering QA (${incompleteTasks} remaining)`,
        400,
        'EXECUTION_TASKS_INCOMPLETE'
      );
    }
  } else if (toStage === 'DELIVERED') {
    const scope={companyId:project.companyId,projectId:project.id};
    const release=await db.deliveryRelease.findFirst({where:{...scope,status:'RELEASED'},orderBy:[{releasedAt:'desc'},{id:'desc'}]});
    if(!release)throw makeErr('Record an approved release before closing the project',409,'RELEASE_REQUIRED');
    await assertReleaseReady(db,scope,release);
    if(await db.task.count({where:{...scope,deletedAt:null,status:{notIn:['COMPLETED','CANCELLED']}}}))throw makeErr('Complete outstanding project work before final closure',409,'UNFINISHED_WORK');

  }

  return { direction: 'FORWARD', metadata };
}

/** Publish exactly the currently verified version, in the lifecycle transaction. */
export async function publishVerifiedDocument(tx,project,actorUserId,now){
  const doc=await tx.projectDocument.findFirst({where:{companyId:project.companyId,projectId:project.id,deletedAt:null,status:{in:['VERIFIED','PUBLISHED','LOCKED']}},select:{id:true,currentVersionNumber:true}});
  if(!doc)throw makeErr('Verified current document required before publication',409,'DOCUMENT_APPROVAL_REQUIRED');
  const version=await tx.documentVersion.findFirst({where:{companyId:project.companyId,documentId:doc.id,versionNumber:doc.currentVersionNumber,status:{in:['VERIFIED','PUBLISHED']},verifiedAt:{not:null}},select:{id:true}});
  if(!version)throw makeErr('Current document version is not verified',409,'DOCUMENT_APPROVAL_REQUIRED');
  const changed=await tx.projectDocument.updateMany({where:{id:doc.id,companyId:project.companyId,projectId:project.id,currentVersionNumber:doc.currentVersionNumber,status:{in:['VERIFIED','PUBLISHED','LOCKED']}},data:{status:'PUBLISHED',publishedVersionId:version.id,publishedAt:now,publishedById:actorUserId}});
  if(changed.count!==1)throw makeErr('Document changed. Refresh and retry.',409,'CONCURRENCY_CONFLICT');
  const published=await tx.documentVersion.updateMany({where:{id:version.id,companyId:project.companyId,documentId:doc.id,status:{in:['VERIFIED','PUBLISHED']},verifiedAt:{not:null}},data:{status:'PUBLISHED',publishedAt:now}});
  if(published.count!==1)throw makeErr('Document version changed. Refresh and retry.',409,'CONCURRENCY_CONFLICT');
  return version.id;
}

/**
 * Atomically transition a project to `toStage`, recording immutable ProjectStageHistory,
 * ProjectEvent, AuditLog, and member Notifications.
 */
export async function transitionProjectStage({
  companyId,
  projectId,
  actorUserId,
  toStage,
  reason = '',
  metadata = {},
  context = {},
}) {
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findFirst({
      where: { id: projectId, companyId, deletedAt: null },
    });
    if (!project) {
      throw makeErr('Project not found', 404, 'NOT_FOUND');
    }
    if (project.status === 'ARCHIVED' || project.status === 'CANCELLED') {
      throw makeErr(`Cannot transition an ${project.status} project`, 409, 'PROJECT_INACTIVE');
    }

    const actorAccess=await getWorkspaceAccess(tx,{id:actorUserId,companyId},projectId);
    const required=toStage==='PUBLISHED'?'projects.publish':toStage==='DELIVERED'?'delivery.manage':'projects.transition';
    if(!actorAccess?.editable||!actorAccess.writable||!actorAccess.can(required))throw makeErr('Project edit scope and lifecycle permission required',403,'FORBIDDEN');
    if(toStage==='DELIVERED'){const access=await getWorkspaceAccess(tx,{id:actorUserId,companyId},projectId);if(!access?.canManageDelivery)throw makeErr('Project delivery permission and edit scope required',403,'FORBIDDEN');}
    await validateStageGate(project, toStage, metadata, tx);

    const now = new Date();
    if(toStage === 'PUBLISHED'){
      const versionId=await publishVerifiedDocument(tx,project,actorUserId,now);
      const review=await tx.projectReview.findFirst({where:{companyId,projectId,type:'FINAL_VERIFICATION',status:'APPROVED',documentVersionId:versionId,requestedById:{not:null}},select:{reviewerId:true,requestedById:true}});
      if(!review||review.reviewerId===review.requestedById)throw makeErr('Current published version requires independent final approval',409,'VERIFICATION_APPROVAL_REQUIRED');
    }
    const updatedCount = await tx.project.updateMany({
      where: { id: project.id, companyId, stage: project.stage,status:project.status,updatedAt:project.updatedAt },
      data: {
        stage: toStage,
        ...(toStage === 'DELIVERED' ? { status: 'COMPLETED', completedAt: now } : {}),
      },
    });
    if (updatedCount.count === 0) {
      throw makeErr('Concurrent stage modification detected. Please retry.', 409, 'CONCURRENCY_CONFLICT');
    }

    const updatedProject = await tx.project.findUnique({ where: { id: project.id } });

    const history = await tx.projectStageHistory.create({
      data: {
        companyId,
        projectId: project.id,
        fromStage: project.stage,
        toStage,
        changedById: actorUserId,
        reason: reason || null,
        metadata: metadata && Object.keys(metadata).length ? metadata : undefined,
      },
    });

    await tx.projectEvent.create({
      data: {
        companyId,
        projectId: project.id,
        actorId: actorUserId,
        eventType: toStage === 'PUBLISHED' ? 'PROJECT_PUBLISHED' : 'STAGE_TRANSITION',
        title: `Stage changed: ${project.stage} -> ${toStage}`,
        description: reason || null,
        entityType: 'Project',
        entityId: project.id,
        metadata: { fromStage: project.stage, toStage, reason },
      },
    });

    await createTenantAuditLog(
      {
        companyId,
        actorUserId,
        action: 'PROJECT_STAGE_CHANGED',
        entityType: 'Project',
        entityId: project.id,
        oldValues: { stage: project.stage },
        newValues: { stage: toStage, reason },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        requestId: context.requestId,
      },
      tx
    );

    const members = await tx.projectMember.findMany({
      where: { projectId: project.id, companyId, isActive: true },
      select: { userId: true },
    });
    for (const m of members) {
      if (m.userId !== actorUserId) {
        await createTenantNotification(
          {
            companyId,
            recipientId: m.userId,
            type: 'PROJECT_STAGE_CHANGED',
            priority: 'NORMAL',
            title: `Project ${project.code} moved to ${toStage}`,
            message: `${project.name} transitioned from ${project.stage} to ${toStage}.`,
            entityType: 'Project',
            entityId: project.id,
          },
          tx
        );
      }
    }

    return { project: updatedProject, history };
  }, {isolationLevel:'Serializable'});
}
