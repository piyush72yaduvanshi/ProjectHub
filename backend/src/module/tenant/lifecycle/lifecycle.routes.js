/**
 * Tenant Study, Documentation, Design, Verification & Publication Routes
 * /api/v1/tenant/*
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import {
  createTenantAuditLog,
  createTenantNotification,
  requireTenantPermission,
} from '../shared/tenant.helpers.js';
import { scopedProject } from '../workspace/legacy-access.js';
import { getWorkspaceAccess } from '../workspace/access.js';
import { loadPortalPolicy, portalProjectWhere } from '../workspace/portal.js';
import { transitionProjectStage } from '../projects/lifecycle.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || (['P2025','P2002','P2034'].includes(err.code)?409:500);
  return reply
    .code(status)
    .send(errorResponse(status===500?'INTERNAL_SERVER_ERROR':status===409?'CONFLICT':err.code||'REQUEST_FAILED', status===500?fallback:status===409&&!err.statusCode?'Record changed; refresh and retry':err.message||fallback));
}

export default async function tenantLifecycleRoutes(fastify) {
  // ─── STUDY & REQUIREMENT ANALYSIS ───────────────────────────────────────────
  fastify.get(
    '/projects/:projectId/study',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read'), scopedProject('projects.read')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const events = await prisma.projectEvent.findMany({
          where: {
            companyId: req.user.companyId,
            projectId,
            eventType: { in: ['STUDY_SAVED', 'STUDY_APPROVED'] },
          },
          orderBy: { createdAt: 'desc' },
          include: { actor: { select: { id: true, name: true, email: true } } },
        });
        const latest = events.find((e) => e.eventType === 'STUDY_SAVED') || null;
        const approved = latest && events.find((e) => e.eventType === 'STUDY_APPROVED' && e.metadata?.studyEventId===latest.id) || null;
        return reply
          .code(200)
          .send(successResponse({ study: latest?.metadata || null, history: events, approved }, 'Study retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load study');
      }
    }
  );

  fastify.put(
    '/projects/:projectId/study',
    { preHandler: [fastify.authenticate, requireTenantPermission('study.manage'), scopedProject('study.manage', {write:true})] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const project = await prisma.project.findFirst({
          where: { id: projectId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

        if(project.stage!=='STUDY')return reply.code(409).send(errorResponse('CONFLICT','Study can be edited only in STUDY stage'));
        const payload = {
          requirementsSummary: req.body?.requirementsSummary || '',
          technicalFeasibility: req.body?.technicalFeasibility || '',
          businessFeasibility: req.body?.businessFeasibility || '',
          risks: req.body?.risks || '',
          dependencies: req.body?.dependencies || '',
          constraints: req.body?.constraints || '',
          resourceEstimate: req.body?.resourceEstimate || '',
          timelineEstimate: req.body?.timelineEstimate || '',
          assumptions: req.body?.assumptions || '',
          openQuestions: req.body?.openQuestions || '',
          notes: req.body?.notes || '',
          updatedAt: new Date().toISOString(),
        };

        const event = await prisma.$transaction(async tx=>{
          const changed=await tx.project.updateMany({where:{id:projectId,companyId:req.user.companyId,stage:'STUDY',updatedAt:project.updatedAt},data:{updatedAt:new Date()}});
          if(changed.count!==1)throw Object.assign(new Error('Project changed; reload study'),{statusCode:409,code:'CONFLICT'});
          return tx.projectEvent.create({
          data: {
            companyId: req.user.companyId,
            projectId,
            actorId: req.user.id,
            eventType: 'STUDY_SAVED',
            title: 'Project study saved',
            entityType: 'Project',
            entityId: projectId,
            metadata: payload,
          },
        });});

        return reply.code(200).send(successResponse({ study: event.metadata }, 'Study saved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to save study');
      }
    }
  );

  fastify.post(
    '/projects/:projectId/study/approve',
    { preHandler: [fastify.authenticate, requireTenantPermission('study.approve'), scopedProject('study.approve', {write:true})] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const project = await prisma.project.findFirst({
          where: { id: projectId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

        const event = await prisma.$transaction(async (tx) => {
          const changed=await tx.project.updateMany({where:{id:projectId,companyId:req.user.companyId,stage:'STUDY',updatedAt:project.updatedAt},data:{updatedAt:new Date()}});
          if(changed.count!==1)throw Object.assign(new Error('Project changed; reload study'),{statusCode:409,code:'CONFLICT'});
          const latest=await tx.projectEvent.findFirst({where:{companyId:req.user.companyId,projectId,eventType:'STUDY_SAVED'},orderBy:[{createdAt:'desc'},{id:'desc'}]});
          if(!latest||project.stage!=='STUDY')throw Object.assign(new Error('A saved study in STUDY stage is required'),{statusCode:409,code:'CONFLICT'});
          if(latest.actorId===req.user.id)throw Object.assign(new Error('Study approval must be independent'),{statusCode:409,code:'CONFLICT'});
          const ev = await tx.projectEvent.create({
            data: {
              companyId: req.user.companyId,
              projectId,
              actorId: req.user.id,
              eventType: 'STUDY_APPROVED',
              title: 'Project study approved',
              entityType: 'Project',
              entityId: projectId,
              metadata: { studyEventId:latest.id, notes: req.body?.notes || 'Study approved', approvedAt: new Date().toISOString() },
            },
          });

          return ev;
        });

        return reply.code(200).send(successResponse({ approval: event }, 'Study approved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to approve study');
      }
    }
  );

  // ─── DOCUMENTATION & VERSIONING ─────────────────────────────────────────────
  fastify.get(
    '/projects/:projectId/documents',
    { preHandler: [fastify.authenticate, requireTenantPermission('documents.read'), scopedProject('documents.read')] },
    async (req, reply) => {
      try {
        const doc = await prisma.projectDocument.findFirst({
          where: { projectId: req.params.projectId, companyId: req.user.companyId, deletedAt: null },
          include: {
            versions: {
              orderBy: { versionNumber: 'desc' },
              include: {
                createdBy: { select: { id: true, name: true } },
                verifiedBy: { select: { id: true, name: true } },
              },
            },
          },
        });
        return reply.code(200).send(successResponse({ document: doc }, 'Document retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load documents');
      }
    }
  );

  // Create or add new version (never overwrites verified/published versions)
  fastify.post(
    '/projects/:projectId/documents/versions',
    { preHandler: [fastify.authenticate, requireTenantPermission('documents.manage'), scopedProject('documents.manage', {write:true})] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        if(!req.projectAccess.canReadDocs)return reply.code(403).send(errorResponse('FORBIDDEN','Document read permission required'));
        const { title = 'Project Specification', category = 'TECHNICAL_SPEC', changeSummary = '', content = '' } =
          req.body || {};

        const project = await prisma.project.findFirst({
          where: { id: projectId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

        const result = await prisma.$transaction(async (tx) => {
          let doc = await tx.projectDocument.findFirst({
            where: { projectId, companyId: req.user.companyId, deletedAt:null },
          });

          if (!doc) {
            doc = await tx.projectDocument.create({
              data: {
                companyId: req.user.companyId,
                projectId,
                title: String(title).trim(),
                status: 'DRAFT',
                currentVersionNumber: 1,
                createdById: req.user.id,
              },
            });
          } else {
            if(['PUBLISHED','LOCKED'].includes(doc.status))throw Object.assign(new Error('Published documents require an approved edit request'),{statusCode:409,code:'CONFLICT'});
            doc = await tx.projectDocument.update({
              where: { id: doc.id, companyId:req.user.companyId,currentVersionNumber:doc.currentVersionNumber,status:doc.status },
              data: {
                title: String(title).trim(),
                currentVersionNumber: doc.currentVersionNumber + 1,
                // If previously verified/published, editing requires re-review
                status: 'DRAFT',
              },
            });
          }

          const version = await tx.documentVersion.create({
            data: {
              companyId: req.user.companyId,
              documentId: doc.id,
              versionNumber: doc.currentVersionNumber,
              status: 'DRAFT',
              changeSummary: changeSummary || `v${doc.currentVersionNumber} (${category})`,
              compiledContent: { category, content },
              createdById: req.user.id,
            },
          });

          return { document: doc, version };
        });

        return reply.code(201).send(successResponse(result, 'Document version created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create document version');
      }
    }
  );

  fastify.post(
    '/projects/:projectId/documents/versions/:versionId/verify',
    { preHandler: [fastify.authenticate, requireTenantPermission('documents.approve'), scopedProject('documents.approve', {write:true})] },
    async (req, reply) => {
      try {
        const { projectId, versionId } = req.params;
        if(!req.projectAccess.canReadDocs)return reply.code(403).send(errorResponse('FORBIDDEN','Document read permission required'));
        const { decision = 'APPROVED' } = req.body || {};
        const version = await prisma.documentVersion.findFirst({
          where: { id: versionId, companyId: req.user.companyId, status: { in: ['DRAFT','READY_FOR_REVIEW','VERIFIED'] }, document: { projectId, companyId: req.user.companyId, deletedAt: null } },
          include: { document: { select: { currentVersionNumber: true } } },
        });
        if (!version) return reply.code(404).send(errorResponse('NOT_FOUND', 'Document version not found or immutable'));
        if (version.versionNumber !== version.document.currentVersionNumber) return reply.code(409).send(errorResponse('CONFLICT', 'Only the current version may be reviewed'));

        if (!['APPROVED','REJECTED'].includes(decision)) return reply.code(400).send(errorResponse('VALIDATION_ERROR','Invalid document review decision'));
        if(version.createdById===req.user.id)return reply.code(409).send(errorResponse('CONFLICT','Document review must be independent'));
        const isApproved = decision === 'APPROVED';
        const updated = await prisma.$transaction(async (tx) => {
          const ver = await tx.documentVersion.update({
            where: { id: versionId, companyId: req.user.companyId, status: { in: ['DRAFT','READY_FOR_REVIEW','VERIFIED'] } },
            data: {
              status: isApproved ? 'VERIFIED' : 'DRAFT',
              verifiedById: isApproved ? req.user.id : null,
              verifiedAt: isApproved ? new Date() : null,
            },
          });
          await tx.projectDocument.update({
            where: { id: version.documentId, companyId: req.user.companyId, currentVersionNumber: version.versionNumber, status: { in: ['DRAFT','IN_REVIEW','VERIFIED'] } },
            data: { status: isApproved ? 'VERIFIED' : 'DRAFT' },
          });
          await tx.auditLog.create({data:{companyId:req.user.companyId,actorUserId:req.user.id,action:'DOCUMENT_'+decision,entityType:'DocumentVersion',entityId:versionId,newValues:{versionNumber:version.versionNumber,status:ver.status}}});
          return ver;
        });

        return reply.code(200).send(successResponse({ version: updated }, 'Document review recorded'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to verify document');
      }
    }
  );

  // ─── VERIFICATION & APPROVAL INBOX ──────────────────────────────────────────
  fastify.get(
    '/approvals',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read')] },
    async (req, reply) => {
      try {
        const policy = await loadPortalPolicy(prisma,req.user);
        const projectWhere=portalProjectWhere(policy,'verification.review',{fullOnly:true});
        if(!projectWhere) return reply.code(200).send(successResponse({approvals:[]},'Approvals retrieved'));
        const reviews = await prisma.projectReview.findMany({
          where: { companyId: req.user.companyId, project:projectWhere, ...(policy.admin?{}:{reviewerId:req.user.id}) },
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            project: { select: { id: true, code: true, name: true, stage: true } },
            reviewer: { select: { id: true, name: true, email: true } },
          },
        });
        return reply.code(200).send(successResponse({ approvals: reviews.map(r=>({...r,canDecide:r.reviewerId===req.user.id&&Boolean(r.requestedById)&&r.requestedById!==req.user.id&&r.status==='PENDING'&&r.project.stage==='VERIFICATION'})) }, 'Approvals retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load approvals');
      }
    }
  );

  fastify.get('/projects/:projectId/reviewers',{preHandler:[fastify.authenticate,requireTenantPermission('projects.update'),scopedProject('projects.update',{write:true})]},async(req,reply)=>{
    const {projectId}=req.params,companyId=req.user.companyId;
    const users=await prisma.user.findMany({where:{companyId,deletedAt:null,status:'ACTIVE',id:{not:req.user.id},OR:[
      {id:req.projectAccess.project.ownerId},
      {memberships:{some:{companyId,role:{companyId,isActive:true,isSystem:true,slug:{in:['company-admin','admin']}}}}},
      {projectMemberships:{some:{companyId,projectId,isActive:true,leftAt:null,access:{in:['EDIT','ADMIN']}}}}
    ]},select:{id:true,companyId:true,name:true},orderBy:{name:'asc'},take:100});
    const candidates=await Promise.all(users.map(async u=>({u,a:await getWorkspaceAccess(prisma,u,projectId)})));
    return successResponse({reviewers:candidates.filter(({a})=>a?.editable&&a.writable&&a.can('verification.review')).map(({u})=>({id:u.id,name:u.name}))},'Eligible reviewers');
  });

  fastify.post(
    '/projects/:projectId/reviews',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.update'), scopedProject('projects.update', {write:true})] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const { reviewerId, type = 'FINAL_VERIFICATION', reason = 'Submitted for verification' } =
          req.body || {};

        const project = await prisma.project.findFirst({
          where: { id: projectId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

        if (!UUID_REGEX.test(reviewerId||'')||reviewerId===req.user.id||!['TECHNICAL_VERIFICATION','DESIGN_VERIFICATION','FINAL_VERIFICATION'].includes(type))
          return reply.code(400).send(errorResponse('VALIDATION_ERROR','Choose an independent reviewer and valid review type'));
        if(project.stage!=='VERIFICATION')return reply.code(409).send(errorResponse('CONFLICT','Reviews require verification stage'));
        const reviewer=await prisma.user.findFirst({where:{id:reviewerId,companyId:req.user.companyId,status:'ACTIVE',deletedAt:null},select:{id:true,companyId:true}});
        const reviewerAccess=reviewer&&await getWorkspaceAccess(prisma,reviewer,projectId);
        if(!reviewerAccess?.editable||!reviewerAccess.can('verification.review'))return reply.code(400).send(errorResponse('VALIDATION_ERROR','Reviewer must have project verification access'));
        const document=await prisma.projectDocument.findFirst({where:{projectId,companyId:req.user.companyId,deletedAt:null,status:'VERIFIED'},select:{id:true,currentVersionNumber:true}});
        const version=document&&await prisma.documentVersion.findFirst({where:{documentId:document.id,companyId:req.user.companyId,versionNumber:document.currentVersionNumber,status:'VERIFIED'},select:{id:true}});
        if(!version)return reply.code(409).send(errorResponse('CONFLICT','Verify the current document before requesting review'));
        const review = await prisma.projectReview.create({
          data: {
            companyId: req.user.companyId,
            projectId,
            reviewerId,
            requestedById:req.user.id,
            documentVersionId:version.id,
            type,
            status: 'PENDING',
            reason,
          },
        });

        await createTenantNotification({
          companyId: req.user.companyId,
          recipientId: reviewerId,
          type: 'VERIFICATION_REQUESTED',
          priority: 'HIGH',
          title: `Verification requested for ${project.code}`,
          message: reason,
          entityType: 'Project',
          entityId: projectId,
        });

        return reply.code(201).send(successResponse({ review }, 'Verification review requested'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to request verification');
      }
    }
  );

  fastify.patch(
    '/reviews/:reviewId',
    { preHandler: [fastify.authenticate, requireTenantPermission('verification.review')] },
    async (req, reply) => {
      try {
        const { reviewId } = req.params;
        const { status, reason = '' } = req.body || {};
        if (!['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'].includes(status)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid review decision'));
        }

        const existing = await prisma.projectReview.findFirst({
          where: { id: reviewId, companyId: req.user.companyId },
          include: { project: true },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Review not found'));

        const access=await getWorkspaceAccess(prisma,req.user,existing.projectId);
        if(!access?.editable||!access.writable||!access.can('verification.review')||existing.reviewerId!==req.user.id)
          return reply.code(404).send(errorResponse('NOT_FOUND','Review not found'));
        if(!existing.requestedById||existing.requestedById===req.user.id||existing.project.stage!=='VERIFICATION'||existing.status!=='PENDING')
          return reply.code(409).send(errorResponse('CONFLICT','Review is no longer eligible; request a new independent review'));
        const current=await prisma.projectDocument.findFirst({where:{companyId:req.user.companyId,projectId:existing.projectId,deletedAt:null,status:'VERIFIED'},select:{id:true,currentVersionNumber:true}});
        if(!current||!await prisma.documentVersion.findFirst({where:{id:existing.documentVersionId||'00000000-0000-0000-0000-000000000000',documentId:current.id,companyId:req.user.companyId,versionNumber:current.currentVersionNumber,status:'VERIFIED'},select:{id:true}}))
          return reply.code(409).send(errorResponse('CONFLICT','The requested document is no longer current'));
        const updated = await prisma.projectReview.update({
          where: { id: reviewId, companyId:req.user.companyId, reviewerId:req.user.id, status:'PENDING' },
          data: {
            status,
            reason: reason || existing.reason,
            reviewedAt: new Date(),
            reviewerId: req.user.id,
          },
        });

        await createTenantAuditLog({
          companyId: req.user.companyId,
          actorUserId: req.user.id,
          action: `VERIFICATION_${status}`,
          entityType: 'ProjectReview',
          entityId: reviewId,
          newValues: { status, reason },
        });

        return reply.code(200).send(successResponse({ review: updated }, 'Review decision recorded'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to update review');
      }
    }
  );

  // ─── PUBLISH STAGE ──────────────────────────────────────────────────────────
  fastify.post(
    '/projects/:projectId/publish',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.publish'), scopedProject('projects.publish', {write:true})] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const result = await transitionProjectStage({
          companyId: req.user.companyId,
          projectId,
          actorUserId: req.user.id,
          toStage: 'PUBLISHED',
          reason: req.body?.reason || 'Project verified and published',
          metadata: { publishedAt: new Date().toISOString(), publishedById: req.user.id },
        });

        return reply.code(200).send(successResponse(result, 'Project published successfully'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to publish project');
      }
    }
  );
}
