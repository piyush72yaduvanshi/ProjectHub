/**
 * Tenant Projects & Delivery Routes (/api/v1/tenant/projects/*)
 */

import crypto from 'crypto';
import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import {
  createTenantAuditLog,
  createTenantNotification,
  requireTenantPermission,
} from '../shared/tenant.helpers.js';
import { checkCompanyLimit } from '../../billing/subscriptionLimits.js';
import { scopedProject } from '../workspace/legacy-access.js';
import { publicCapabilities } from '../workspace/access.js';
import { loadPortalPolicy, portalProjectWhere, portalTaskWhere } from '../workspace/portal.js';
import { LIFECYCLE_STAGES, transitionProjectStage } from './lifecycle.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || (['P2025','P2002','P2034'].includes(err.code)?409:500);
  return reply
    .code(status)
    .send(errorResponse(status===500?'INTERNAL_SERVER_ERROR':status===409?'CONFLICT':err.code||'REQUEST_FAILED', status===500?fallback:status===409&&!err.statusCode?'Record changed; refresh and retry':err.message||fallback));
}

export async function generateProjectCode(companyId, db = prisma) {
  const year = new Date().getUTCFullYear();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const rand = crypto.randomInt(1000, 9999);
    const code = `PRJ-${year}-${rand}`;
    const exists = await db.project.findFirst({
      where: { companyId, code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  return `PRJ-${year}-${Date.now().toString().slice(-6)}`;
}

export default async function tenantProjectRoutes(fastify) {
  // Real-DB Project Dashboard
  fastify.get(
    '/dashboard',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const policy=await loadPortalPolicy(prisma,req.user);
        const projectWhere=portalProjectWhere(policy);
        if(!projectWhere)return reply.code(403).send(errorResponse('FORBIDDEN','Project access required'));
        const fullWhere=portalProjectWhere(policy,'projects.read',{fullOnly:true});
        const taskWhere=portalTaskWhere(policy);
        const now = new Date();
        const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

        const [
          projects,
          stageCountsRaw,
          recentEvents,
          upcomingDeadlines,
          myProjects,
          taskAgg,
        ] = await Promise.all([
          prisma.project.findMany({
            where: projectWhere,
            select: { id: true, status: true, stage: true, targetEndDate: true },
          }),
          prisma.project.groupBy({
            by: ['stage'],
            where: { ...projectWhere, status: { not: 'ARCHIVED' } },
            _count: { _all: true },
          }),
          prisma.projectEvent.findMany({
            where: { companyId, project:fullWhere, eventType:{in:['STAGE_TRANSITION','PROJECT_COMMENT','PROJECT_PUBLISHED']} },
            orderBy: { createdAt: 'desc' },
            take: 15,
            include: {
              project: { select: { id: true, code: true, name: true } },
              actor: { select: { id: true, name: true, email: true } },
            },
          }),
          prisma.project.findMany({
            where: {
              ...projectWhere,
              status: 'ACTIVE',
              targetEndDate: { gte: now, lte: sevenDays },
            },
            orderBy: { targetEndDate: 'asc' },
            take: 10,
            select: { id: true, code: true, name: true, stage: true, targetEndDate: true, priority: true },
          }),
          prisma.project.findMany({
            where: {
              ...projectWhere,
              OR: [
                { ownerId: req.user.id },
                { members: { some: { userId: req.user.id, isActive: true } } },
              ],
            },
            take: 10,
            orderBy: { updatedAt: 'desc' },
            select: { id: true, code: true, name: true, stage: true, status: true, priority: true, targetEndDate: true },
          }),
          taskWhere?prisma.task.groupBy({
            by: ['status'],
            where: taskWhere,
            _count: { _all: true },
          }):Promise.resolve([]),
        ]);

        const total = projects.length;
        const active = projects.filter((p) => p.status === 'ACTIVE').length;
        const pending = projects.filter((p) => p.status === 'ON_HOLD').length;
        const completed = projects.filter((p) => p.status === 'COMPLETED').length;
        const overdue = projects.filter(
          (p) => p.status === 'ACTIVE' && p.targetEndDate && new Date(p.targetEndDate) < now
        ).length;

        const byStage = Object.fromEntries(LIFECYCLE_STAGES.map((s) => [s, 0]));
        for (const row of stageCountsRaw) {
          byStage[row.stage] = row._count._all;
        }

        const totalTasks = taskAgg.reduce((sum, t) => sum + t._count._all, 0);
        const doneTasks = taskAgg
          .filter((t) => t.status === 'COMPLETED')
          .reduce((sum, t) => sum + t._count._all, 0);
        const overallProgress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

        return reply.code(200).send(
          successResponse(
            {
              summary: { total, active, pending, completed, overdue, overallProgress },
              byStage,
              recentActivity: recentEvents,
              upcomingDeadlines,
              assignedProjects: myProjects,
            },
            'Project dashboard loaded'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load project dashboard');
      }
    }
  );

  // List projects with search, filters, pagination, sorting
  fastify.get(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const page = Math.max(1, parseInt(req.query?.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query?.limit, 10) || 20));
        const search = req.query?.search ? String(req.query.search).trim() : '';
        const status = req.query?.status ? String(req.query.status).toUpperCase() : undefined;
        const stage = req.query?.stage ? String(req.query.stage).toUpperCase() : undefined;

        const policy=await loadPortalPolicy(prisma,req.user);
        const scope=portalProjectWhere(policy);
        if(!scope)return reply.code(403).send(errorResponse('FORBIDDEN','Project access required'));
        const where = {
          ...scope,
          ...(status ? { status } : {}),
          ...(stage ? { stage } : {}),
          ...(search
            ? {
                OR: [
                  { name: { contains: search, mode: 'insensitive' } },
                  { code: { contains: search, mode: 'insensitive' } },
                  
                ],
              }
            : {}),
        };

        const [projects, total] = await Promise.all([
          prisma.project.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * limit,
            take: limit,
            select: {
              id:true,name:true,code:true,stage:true,status:true,priority:true,startDate:true,targetEndDate:true,createdAt:true,updatedAt:true,visibility:true,
              owner:{select:{id:true,name:true}},client:{select:{id:true,name:true}},
            },
          }),
          prisma.project.count({ where }),
        ]);

        return reply.code(200).send(
          successResponse(
            {
              projects,
              pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
            },
            'Projects retrieved'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list projects');
      }
    }
  );

  // Create project (enforces MAX_PROJECTS limit)
  fastify.post(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.create')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const {
          name,
          description = '',
          priority = 3,
          visibility = 'COMPANY',
          clientId = null,
          ownerId = req.user.id,
          startDate = null,
          targetEndDate = null,
        } = req.body || {};

        if (!name || String(name).trim().length < 2) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Project name must be at least 2 characters'));
        }
        if (clientId && !UUID_REGEX.test(clientId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid clientId'));
        }
        if (ownerId && !UUID_REGEX.test(ownerId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid ownerId'));
        }

        const project = await prisma.$transaction(async (tx) => {
          const limitCheck = await checkCompanyLimit(companyId, 'MAX_PROJECTS', 1, tx);
          if (!limitCheck.allowed) {
            const err = new Error(
              `Project limit reached (${limitCheck.current}/${limitCheck.limit}) for plan ${limitCheck.planName || 'current plan'}.`
            );
            err.statusCode = 403;
            err.code = 'PLAN_LIMIT_EXCEEDED';
            throw err;
          }

          if (clientId) {
            const client = await tx.client.findFirst({ where: { id: clientId, companyId } });
            if (!client) {
              const err = new Error('Client not found in this company');
              err.statusCode = 404;
              err.code = 'NOT_FOUND';
              throw err;
            }
          }

          if(!await tx.user.findFirst({where:{id:ownerId,companyId,status:'ACTIVE',deletedAt:null},select:{id:true}}))
            throw Object.assign(new Error('Owner not found in this company'),{statusCode:404,code:'NOT_FOUND'});
          const code = await generateProjectCode(companyId, tx);
          const created = await tx.project.create({
            data: {
              companyId,
              clientId: clientId || null,
              name: String(name).trim(),
              code,
              description: description ? String(description).trim() : null,
              priority: Math.min(5, Math.max(1, Number(priority) || 3)),
              visibility,
              stage: 'INTAKE',
              status: 'ACTIVE',
              ownerId,
              createdById: req.user.id,
              startDate: startDate ? new Date(startDate) : null,
              targetEndDate: targetEndDate ? new Date(targetEndDate) : null,
            },
            include: {
              owner: { select: { id: true, name: true, email: true } },
              client: { select: { id: true, name: true } },
            },
          });

          await tx.projectMember.create({
            data: {
              companyId,
              projectId: created.id,
              userId: ownerId,
              access: 'ADMIN',
            },
          });

          await tx.projectStageHistory.create({
            data: {
              companyId,
              projectId: created.id,
              fromStage: null,
              toStage: 'INTAKE',
              changedById: req.user.id,
              reason: 'Project created',
            },
          });

          await tx.projectEvent.create({
            data: {
              companyId,
              projectId: created.id,
              actorId: req.user.id,
              eventType: 'PROJECT_CREATED',
              title: `Project ${created.code} created`,
              entityType: 'Project',
              entityId: created.id,
              metadata: { code: created.code, name: created.name },
            },
          });

          await createTenantAuditLog(
            {
              companyId,
              actorUserId: req.user.id,
              action: 'PROJECT_CREATED',
              entityType: 'Project',
              entityId: created.id,
              newValues: { code: created.code, name: created.name },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );

          return created;
        });

        return reply.code(201).send(successResponse({ project }, 'Project created successfully'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create project');
      }
    }
  );

  // Get full project details + computed task progress
  fastify.get(
    '/:id',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read'), scopedProject('projects.read',{param:'id',full:false})] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid project ID'));
        }

        const access=req.projectAccess;
        if(access.scope!=='project') return reply.code(200).send(successResponse({project:access.project,metrics:{},capabilities:publicCapabilities(access),stages:LIFECYCLE_STAGES},'Project details retrieved'));
        const project = await prisma.project.findFirst({
          where: { id, companyId: req.user.companyId, deletedAt: null },
          include: {
            owner: { select: { id: true, name: true, email: true } },
            createdBy: { select: { id: true, name: true, email: true } },
            client: {select:{id:true,name:true}},
            members: {
              where: { isActive: true,leftAt:null,companyId:req.user.companyId },
              include: { user: { select: { id: true, name: true, email: true, status: true } } },
            },
            stageHistory: {
              orderBy: { changedAt: 'asc' },
              include: { changedBy: { select: { id: true, name: true, email: true } } },
            },
            projectEvents: {
              where:{eventType:{in:['PROJECT_COMMENT','STAGE_TRANSITION','PROJECT_PUBLISHED']}},
              orderBy: { createdAt: 'desc' },
              take: 30,
              include: { actor: { select: { id: true, name: true, email: true } } },
            },
            reviews: access.can('verification.review')||access.can('projects.update')?{
              orderBy: { createdAt: 'desc' },
              include: { reviewer: { select: { id: true, name: true, email: true } } },
            }:false,
            qaSignoffs: access.canReadQa?{
              orderBy: { createdAt: 'desc' },
              include: {
                requestedBy: { select: { id: true, name: true } },
                reviewedBy: { select: { id: true, name: true } },
              },
            }:false,
          },
        });

        if (!project) {
          return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));
        }

        const [taskTotal, taskDone, openDefects, docCount, designCount] = await Promise.all([
          access.canReadTasks?prisma.task.count({
            where: { ...access.taskWhere,status: { not: 'CANCELLED' } },
          }):0,
          access.canReadTasks?prisma.task.count({
            where: { ...access.taskWhere,status: 'COMPLETED' },
          }):0,
          access.canReadQa?prisma.defect.count({
            where: { projectId: id, companyId: req.user.companyId, status: { notIn: ['VERIFIED', 'CLOSED'] } },
          }):0,
          access.canReadDocs?prisma.projectDocument.count({
            where: { projectId: id, companyId: req.user.companyId, deletedAt: null },
          }):0,
          access.canReadDesigns?prisma.design.count({
            where: { projectId: id, companyId: req.user.companyId },
          }):0,
        ]);

        const progressPercent = taskTotal > 0 ? Math.round((taskDone / taskTotal) * 100) : 0;

        return reply.code(200).send(
          successResponse(
            {
              project,
              capabilities:publicCapabilities(access),
              metrics: {
                taskTotal,
                taskDone,
                progressPercent,
                openDefects,
                docCount,
                designCount,
              },
              stages: LIFECYCLE_STAGES,
            },
            'Project details retrieved'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load project details');
      }
    }
  );

  // Edit project details
  fastify.patch(
    '/:id',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.update'), scopedProject('projects.update',{param:'id',write:true})] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        if (!UUID_REGEX.test(id)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid project ID'));
        }

        const existing = await prisma.project.findFirst({
          where: { id, companyId: req.user.companyId, deletedAt: null },
        });
        if (!existing) {
          return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));
        }

        const { name, description, priority, status, visibility, startDate, targetEndDate, ownerId, clientId } =
          req.body || {};

        if((ownerId!==undefined||clientId!==undefined||visibility!==undefined)&&!req.projectAccess.admin&&!req.projectAccess.owner)
          return reply.code(403).send(errorResponse('FORBIDDEN','Only the project owner or administrator may change ownership, client or visibility'));
        if(ownerId!==undefined&&(!UUID_REGEX.test(ownerId||'')||!await prisma.user.findFirst({where:{id:ownerId,companyId:req.user.companyId,status:'ACTIVE',deletedAt:null},select:{id:true}})))
          return reply.code(400).send(errorResponse('VALIDATION_ERROR','Invalid project owner'));
        if(clientId!==undefined&&clientId!==null&&(!UUID_REGEX.test(clientId||'')||!await prisma.client.findFirst({where:{id:clientId,companyId:req.user.companyId},select:{id:true}})))
          return reply.code(400).send(errorResponse('VALIDATION_ERROR','Invalid project client'));
        if(status==='COMPLETED')return reply.code(409).send(errorResponse('CONFLICT','Use the verified delivery workflow to complete a project'));
        const updated = await prisma.project.update({
          where: { id,companyId:req.user.companyId,updatedAt:existing.updatedAt },
          data: {
            ...(name !== undefined ? { name: String(name).trim() } : {}),
            ...(description !== undefined ? { description: description ? String(description).trim() : null } : {}),
            ...(priority !== undefined ? { priority: Math.min(5, Math.max(1, Number(priority))) } : {}),
            ...(status && ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'].includes(status) ? { status } : {}),
            ...(visibility ? { visibility } : {}),
            ...(startDate !== undefined ? { startDate: startDate ? new Date(startDate) : null } : {}),
            ...(targetEndDate !== undefined ? { targetEndDate: targetEndDate ? new Date(targetEndDate) : null } : {}),
            ...(ownerId && UUID_REGEX.test(ownerId) ? { ownerId } : {}),
            ...(clientId !== undefined ? { clientId: clientId || null } : {}),
          },
        });

        await createTenantAuditLog({
          companyId: req.user.companyId,
          actorUserId: req.user.id,
          action: 'PROJECT_UPDATED',
          entityType: 'Project',
          entityId: id,
          newValues: req.body,
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
          requestId: req.id,
        });

        return reply.code(200).send(successResponse({ project: updated }, 'Project updated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to update project');
      }
    }
  );

  // Archive / Restore project
  fastify.post(
    '/:id/archive',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.archive'), scopedProject('projects.archive',{param:'id',write:true,ownerOnly:true,allowClosed:true})] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const existing = await prisma.project.findFirst({
          where: { id, companyId: req.user.companyId, deletedAt: null },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));
        const updated = await prisma.project.update({ where: { id }, data: { status: 'ARCHIVED' } });
        await createTenantAuditLog({
          companyId: req.user.companyId,
          actorUserId: req.user.id,
          action: 'PROJECT_ARCHIVED',
          entityType: 'Project',
          entityId: id,
        });
        return reply.code(200).send(successResponse({ project: updated }, 'Project archived'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to archive project');
      }
    }
  );

  fastify.post(
    '/:id/restore',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.archive'), scopedProject('projects.archive',{param:'id',write:true,ownerOnly:true,allowClosed:true})] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const existing = await prisma.project.findFirst({
          where: { id, companyId: req.user.companyId, deletedAt: null },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));
        const updated = await prisma.project.update({ where: { id }, data: { status: 'ACTIVE' } });
        await createTenantAuditLog({
          companyId: req.user.companyId,
          actorUserId: req.user.id,
          action: 'PROJECT_RESTORED',
          entityType: 'Project',
          entityId: id,
        });
        return reply.code(200).send(successResponse({ project: updated }, 'Project restored'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to restore project');
      }
    }
  );

  // Add / Remove project member
  fastify.post(
    '/:id/members',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.update'), scopedProject('projects.update',{param:'id',write:true,ownerOnly:true})] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const { userId, access = 'EDIT' } = req.body || {};
        if (!UUID_REGEX.test(id) || !UUID_REGEX.test(userId || '') || !['VIEW','EDIT','ADMIN'].includes(access)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Valid project and user ID required'));
        }
        const [project, user] = await Promise.all([
          prisma.project.findFirst({ where: { id, companyId: req.user.companyId, deletedAt: null } }),
          prisma.user.findFirst({ where: { id: userId, companyId: req.user.companyId, deletedAt: null,status:'ACTIVE' } }),
        ]);
        if (!project || !user) {
          return reply.code(404).send(errorResponse('NOT_FOUND', 'Project or user not found'));
        }

        const member = await prisma.projectMember.upsert({
          where: { projectId_userId: { projectId: id, userId } },
          update: { access, isActive: true, leftAt: null },
          create: { companyId: req.user.companyId, projectId: id, userId, access },
          include: { user: { select: { id: true, name: true, email: true } } },
        });

        await createTenantNotification({
          companyId: req.user.companyId,
          recipientId: userId,
          type: 'PROJECT_MEMBER_ADDED',
          priority: 'NORMAL',
          title: `Added to ${project.name}`,
          message: `You were added to project ${project.code} with ${access} access.`,
          entityType: 'Project',
          entityId: id,
        });

        return reply.code(200).send(successResponse({ member }, 'Project member saved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to add project member');
      }
    }
  );

  // Centralized Lifecycle Stage Transition
  fastify.post(
    '/:id/transition',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.transition'), scopedProject('projects.transition',{param:'id',write:true})] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const { toStage, reason = '', metadata = {} } = req.body || {};
        if (!UUID_REGEX.test(id) || !toStage) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Valid project ID and toStage required'));
        }

        const result = await transitionProjectStage({
          companyId: req.user.companyId,
          projectId: id,
          actorUserId: req.user.id,
          toStage: String(toStage).toUpperCase(),
          reason,
          metadata,
          context: {
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
            requestId: req.id,
          },
        });

        return reply.code(200).send(successResponse(result, `Project transitioned to ${toStage}`));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to transition project stage');
      }
    }
  );

  // Final Delivery & Handover (QA -> DELIVERED)
  fastify.post(
    '/:id/delivery',
    { preHandler: [fastify.authenticate, requireTenantPermission('delivery.manage'), scopedProject('delivery.manage',{param:'id',write:true})] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const { closureNotes = '', customerAcknowledgement = false, handoverSummary = '' } = req.body || {};

        const result = await transitionProjectStage({
          companyId: req.user.companyId,
          projectId: id,
          actorUserId: req.user.id,
          toStage: 'DELIVERED',
          reason: closureNotes || 'Final project delivery completed',
          metadata: {
            handoverSummary,
            customerAcknowledgement: Boolean(customerAcknowledgement),
            deliveredById: req.user.id,
            deliveredAt: new Date().toISOString(),
          },
          context: {
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
            requestId: req.id,
          },
        });

        return reply.code(200).send(successResponse(result, 'Project delivered and closed'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to deliver project');
      }
    }
  );

  // Project Comments
  fastify.post(
    '/:id/comments',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read'), scopedProject('projects.read',{param:'id',full:true,write:true})] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const message = String(req.body?.message || '').trim();
        if (!message) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Comment message is required'));
        }
        const project = await prisma.project.findFirst({
          where: { id, companyId: req.user.companyId, deletedAt: null },
          select: { id: true },
        });
        if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

        const event = await prisma.projectEvent.create({
          data: {
            companyId: req.user.companyId,
            projectId: id,
            actorId: req.user.id,
            eventType: 'PROJECT_COMMENT',
            title: 'Project comment',
            description: message,
            entityType: 'Project',
            entityId: id,
            metadata: { message },
          },
          include: { actor: { select: { id: true, name: true, email: true } } },
        });

        return reply.code(201).send(successResponse({ comment: event }, 'Comment added'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to add comment');
      }
    }
  );
}
