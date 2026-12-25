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
import { transitionProjectStage } from '../projects/lifecycle.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply
    .code(status)
    .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message || fallback));
}

export default async function tenantLifecycleRoutes(fastify) {
  // ─── STUDY & REQUIREMENT ANALYSIS ───────────────────────────────────────────
  fastify.get(
    '/projects/:projectId/study',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read')] },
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
        const approved = events.find((e) => e.eventType === 'STUDY_APPROVED') || null;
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
    { preHandler: [fastify.authenticate, requireTenantPermission('study.manage')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const project = await prisma.project.findFirst({
          where: { id: projectId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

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

        const event = await prisma.projectEvent.create({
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
        });

        return reply.code(200).send(successResponse({ study: event.metadata }, 'Study saved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to save study');
      }
    }
  );

  fastify.post(
    '/projects/:projectId/study/approve',
    { preHandler: [fastify.authenticate, requireTenantPermission('study.approve')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const project = await prisma.project.findFirst({
          where: { id: projectId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

        const event = await prisma.$transaction(async (tx) => {
          const ev = await tx.projectEvent.create({
            data: {
              companyId: req.user.companyId,
              projectId,
              actorId: req.user.id,
              eventType: 'STUDY_APPROVED',
              title: 'Project study approved',
              entityType: 'Project',
              entityId: projectId,
              metadata: { notes: req.body?.notes || 'Study approved', approvedAt: new Date().toISOString() },
            },
          });

          await tx.projectReview.create({
            data: {
              companyId: req.user.companyId,
              projectId,
              reviewerId: req.user.id,
              type: 'FINAL_VERIFICATION',
              status: 'APPROVED',
              reason: `STUDY: ${req.body?.notes || 'Study approved'}`,
              reviewedAt: new Date(),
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
    { preHandler: [fastify.authenticate, requireTenantPermission('documents.read')] },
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
    { preHandler: [fastify.authenticate, requireTenantPermission('documents.manage')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const { title = 'Project Specification', category = 'TECHNICAL_SPEC', changeSummary = '', content = '' } =
          req.body || {};

        const project = await prisma.project.findFirst({
          where: { id: projectId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

        const result = await prisma.$transaction(async (tx) => {
          let doc = await tx.projectDocument.findFirst({
            where: { projectId, companyId: req.user.companyId },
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
            doc = await tx.projectDocument.update({
              where: { id: doc.id },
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
    { preHandler: [fastify.authenticate, requireTenantPermission('documents.approve')] },
    async (req, reply) => {
      try {
        const { projectId, versionId } = req.params;
        const { decision = 'APPROVED' } = req.body || {};
        const version = await prisma.documentVersion.findFirst({
          where: { id: versionId, companyId: req.user.companyId, status: { in: ['DRAFT','READY_FOR_REVIEW','VERIFIED'] }, document: { projectId, companyId: req.user.companyId, deletedAt: null } },
          include: { document: { select: { currentVersionNumber: true } } },
        });
        if (!version) return reply.code(404).send(errorResponse('NOT_FOUND', 'Document version not found or immutable'));
        if (version.versionNumber !== version.document.currentVersionNumber) return reply.code(409).send(errorResponse('CONFLICT', 'Only the current version may be reviewed'));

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
          return ver;
        });

        return reply.code(200).send(successResponse({ version: updated }, 'Document review recorded'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to verify document');
      }
    }
  );

  // ─── DESIGN MANAGEMENT ──────────────────────────────────────────────────────
  fastify.get(
    '/projects/:projectId/designs',
    { preHandler: [fastify.authenticate, requireTenantPermission('designs.read')] },
    async (req, reply) => {
      try {
        const designs = await prisma.design.findMany({
          where: { projectId: req.params.projectId, companyId: req.user.companyId },
          orderBy: { createdAt: 'desc' },
          include: {
            createdBy: { select: { id: true, name: true } },
            versions: { orderBy: { versionNumber: 'desc' } },
            feedback: { orderBy: { createdAt: 'desc' }, include: { author: { select: { id: true, name: true } } } },
          },
        });
        return reply.code(200).send(successResponse({ designs }, 'Designs retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load designs');
      }
    }
  );

  fastify.post(
    '/projects/:projectId/designs',
    { preHandler: [fastify.authenticate, requireTenantPermission('designs.manage')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const { name, description = '', category = 'UI_UX', fileId = null } = req.body || {};
        if (!name || String(name).trim().length < 2) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Design name is required'));
        }

        const design = await prisma.$transaction(async (tx) => {
          const created = await tx.design.create({
            data: {
              companyId: req.user.companyId,
              projectId,
              name: String(name).trim(),
              description: `[${category}] ${description}`.trim(),
              status: 'DRAFT',
              createdById: req.user.id,
            },
          });

          if (fileId && UUID_REGEX.test(fileId)) {
            await tx.designVersion.create({
              data: {
                companyId: req.user.companyId,
                designId: created.id,
                versionNumber: 1,
                fileId,
                notes: 'Initial design version',
                createdById: req.user.id,
              },
            });
          }

          return created;
        });

        return reply.code(201).send(successResponse({ design }, 'Design created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create design');
      }
    }
  );

  fastify.post(
    '/designs/:designId/review',
    { preHandler: [fastify.authenticate, requireTenantPermission('designs.approve')] },
    async (req, reply) => {
      try {
        const { designId } = req.params;
        const { status = 'APPROVED', comment = '' } = req.body || {};
        if (!['APPROVED', 'REJECTED', 'IN_REVIEW'].includes(status)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid design review status'));
        }

        const design = await prisma.design.findFirst({
          where: { id: designId, companyId: req.user.companyId },
        });
        if (!design) return reply.code(404).send(errorResponse('NOT_FOUND', 'Design not found'));

        const updated = await prisma.$transaction(async (tx) => {
          const d = await tx.design.update({ where: { id: designId }, data: { status } });
          if (comment) {
            await tx.designFeedback.create({
              data: {
                companyId: req.user.companyId,
                designId,
                authorId: req.user.id,
                message: comment,
                status: status === 'APPROVED' ? 'RESOLVED' : 'OPEN',
              },
            });
          }
          return d;
        });

        return reply.code(200).send(successResponse({ design: updated }, 'Design review saved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to review design');
      }
    }
  );

  // ─── VERIFICATION & APPROVAL INBOX ──────────────────────────────────────────
  fastify.get(
    '/approvals',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read')] },
    async (req, reply) => {
      try {
        const reviews = await prisma.projectReview.findMany({
          where: { companyId: req.user.companyId },
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            project: { select: { id: true, code: true, name: true, stage: true } },
            reviewer: { select: { id: true, name: true, email: true } },
          },
        });
        return reply.code(200).send(successResponse({ approvals: reviews }, 'Approvals retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load approvals');
      }
    }
  );

  fastify.post(
    '/projects/:projectId/reviews',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.update')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const { reviewerId = req.user.id, type = 'FINAL_VERIFICATION', reason = 'Submitted for verification' } =
          req.body || {};

        const project = await prisma.project.findFirst({
          where: { id: projectId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

        const review = await prisma.projectReview.create({
          data: {
            companyId: req.user.companyId,
            projectId,
            reviewerId,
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

        const updated = await prisma.projectReview.update({
          where: { id: reviewId },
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
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.publish')] },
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
