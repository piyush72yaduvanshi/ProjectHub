/**
 * Tenant Clients & Project Intake Routes
 * /api/v1/tenant/clients & /api/v1/tenant/intake
 */

import { z } from 'zod';
import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { createTenantAuditLog, requireTenantPermission } from '../shared/tenant.helpers.js';
import { checkCompanyLimit } from '../../billing/subscriptionLimits.js';
import { generateProjectCode } from '../projects/projects.routes.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply
    .code(status)
    .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message || fallback));
}

export async function tenantClientRoutes(fastify) {
  fastify.get(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('intake.read')] },
    async (req, reply) => {
      try {
        const clients = await prisma.client.findMany({
          where: { companyId: req.user.companyId, deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: { _count: { select: { projects: true, leads: true, quotations: true } } },
        });
        return reply.code(200).send(successResponse({ clients }, 'Clients retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list clients');
      }
    }
  );

  fastify.post(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('intake.manage')] },
    async (req, reply) => {
      try {
        const { name, email, phone, website, industry } = req.body || {};
        if (!name || String(name).trim().length < 2) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Client name is required'));
        }
        const client = await prisma.client.create({
          data: {
            companyId: req.user.companyId,
            name: String(name).trim(),
            email: email ? String(email).trim().toLowerCase() : null,
            phone: phone ? String(phone).trim() : null,
            website: website ? String(website).trim() : null,
            notes: industry ? `Industry: ${String(industry).trim()}` : null,
            createdById: req.user.id,
          },
        });
        return reply.code(201).send(successResponse({ client }, 'Client created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create client');
      }
    }
  );
}

export async function tenantIntakeRoutes(fastify) {
  fastify.get(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('intake.read')] },
    async (req, reply) => {
      try {
        const status = req.query?.status ? String(req.query.status).toUpperCase() : undefined;
        const leads = await prisma.lead.findMany({
          where: {
            companyId: req.user.companyId,
            deletedAt: null,
            ...(status ? { status } : {}),
          },
          orderBy: { createdAt: 'desc' },
          include: {
            client: { select: { id: true, name: true, email: true } },
            assignedTo: { select: { id: true, name: true, email: true } },
            projects: { where:{companyId:req.user.companyId,deletedAt:null},select: { id: true, code: true, name: true } },
            activities: { where:{companyId:req.user.companyId},orderBy: { activityAt: 'desc' }, take: 5 },
          },
        });
        return reply.code(200).send(successResponse({ intakes: leads }, 'Intake requests retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list intake requests');
      }
    }
  );

  fastify.post(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('intake.manage')] },
    async (req, reply) => {
      try {
        const {
          title,
          description,
          clientId,
          estimatedValue,
          currency = 'INR',
          expectedCloseDate,
          assignedToId,
          source = 'INTERNAL_INTAKE',
        } = req.body || {};

        if (!title || String(title).trim().length < 2) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Intake title is required'));
        }

        if(clientId&&(!UUID_REGEX.test(clientId)||!await prisma.client.findFirst({where:{id:clientId,companyId:req.user.companyId,deletedAt:null},select:{id:true}})))return reply.code(404).send(errorResponse('NOT_FOUND','Client unavailable'));
        if(assignedToId&&(!UUID_REGEX.test(assignedToId)||!await prisma.user.findFirst({where:{id:assignedToId,companyId:req.user.companyId,deletedAt:null,status:'ACTIVE'},select:{id:true}})))return reply.code(404).send(errorResponse('NOT_FOUND','Assignee unavailable'));
        const intake = await prisma.lead.create({
          data: {
            companyId: req.user.companyId,
            clientId: clientId && UUID_REGEX.test(clientId) ? clientId : null,
            title: String(title).trim(),
            description: description ? String(description).trim() : null,
            source,
            status: 'NEW',
            estimatedValue: estimatedValue != null ? Number(estimatedValue) : null,
            currency,
            expectedCloseDate: expectedCloseDate ? new Date(expectedCloseDate) : null,
            assignedToId: assignedToId && UUID_REGEX.test(assignedToId) ? assignedToId : null,
            createdById: req.user.id,
          },
          include: { client: { select: { id: true, name: true } } },
        });

        await prisma.leadActivity.create({
          data: {
            companyId: req.user.companyId,
            leadId: intake.id,
            activityType: 'NOTE',
            subject: 'Intake Created',
            notes: 'Project intake request submitted.',
            createdById: req.user.id,
          },
        });

        return reply.code(201).send(successResponse({ intake }, 'Intake request created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create intake request');
      }
    }
  );

  // Lead activity timeline and follow-up scheduling. Never accept company or actor IDs.
  fastify.post('/:id/activities',{preHandler:[fastify.authenticate,requireTenantPermission('intake.manage')]},async(req,reply)=>{
    const parsed=z.object({activityType:z.enum(['NOTE','CALL','EMAIL','MEETING','FOLLOW_UP']),subject:z.string().trim().min(2).max(160),notes:z.string().trim().max(2000).optional(),activityAt:z.string().datetime({offset:true}).optional()}).strict().safeParse(req.body);
    if(!UUID_REGEX.test(req.params.id)||!parsed.success)return reply.code(400).send(errorResponse('VALIDATION_ERROR','Valid lead activity fields required'));
    const {activityAt,...fields}=parsed.data, date=activityAt?new Date(activityAt):new Date();
    if(fields.activityType==='FOLLOW_UP'&&(!activityAt||date<=new Date()||date.getTime()>Date.now()+366*86400000))return reply.code(400).send(errorResponse('VALIDATION_ERROR','Choose a future follow-up within one year'));
    try{
      const activity=await prisma.$transaction(async tx=>{
        const lead=await tx.lead.findFirst({where:{id:req.params.id,companyId:req.user.companyId,deletedAt:null},select:{id:true,status:true}});
        if(!lead)throw Object.assign(Error('Lead unavailable'),{statusCode:404});
        if(fields.activityType==='FOLLOW_UP'&&['LOST','CONVERTED'].includes(lead.status))throw Object.assign(Error('Closed leads cannot be scheduled'),{statusCode:409});
        const item=await tx.leadActivity.create({data:{companyId:req.user.companyId,leadId:lead.id,createdById:req.user.id,activityAt:date,...fields}});
        await createTenantAuditLog({companyId:req.user.companyId,actorUserId:req.user.id,action:'LEAD_ACTIVITY_CREATED',entityType:'Lead',entityId:lead.id,newValues:{activityId:item.id,type:item.activityType}},tx);
        return item;
      });
      return reply.code(201).send(successResponse({activity}));
    }catch(e){return reply.code(e.statusCode||500).send(errorResponse('ACTIVITY_ERROR',e.statusCode?e.message:'Unable to save lead activity'))}
  });

  // Review intake (QUALIFIED / WON / LOST)
  fastify.patch(
    '/:id/review',
    { preHandler: [fastify.authenticate, requireTenantPermission('intake.manage')] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const { status, notes = '', lostReason = '' } = req.body || {};
        if (!UUID_REGEX.test(id) || !['CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'].includes(status)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Valid intake ID and review status required'));
        }

        const existing = await prisma.lead.findFirst({
          where: { id, companyId: req.user.companyId, deletedAt: null },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Intake request not found'));
        if (existing.status === 'CONVERTED') {
          return reply.code(409).send(errorResponse('ALREADY_CONVERTED', 'Converted intake cannot be re-reviewed'));
        }

        const updated = await prisma.$transaction(async (tx) => {
          const lead = await tx.lead.update({
            where: { id },
            data: {
              status,
              ...(status === 'LOST' ? { lostAt: new Date(), lostReason: lostReason || notes || 'Rejected' } : {}),
            },
          });

          await tx.leadActivity.create({
            data: {
              companyId: req.user.companyId,
              leadId: id,
              activityType: 'STATUS_CHANGE',
              subject: `Intake reviewed: ${status}`,
              notes: notes || lostReason || null,
              createdById: req.user.id,
            },
          });

          return lead;
        });

        return reply.code(200).send(successResponse({ intake: updated }, 'Intake reviewed'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to review intake');
      }
    }
  );

  // Convert approved intake into a Project (atomic, prevents duplicate conversion)
  fastify.post(
    '/:id/convert',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.create')] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const companyId = req.user.companyId;
        if (!UUID_REGEX.test(id)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid intake ID'));
        }

        const result = await prisma.$transaction(async (tx) => {
          const intake = await tx.lead.findFirst({
            where: { id, companyId, deletedAt: null },
          });
          if (!intake) {
            const err = new Error('Intake request not found');
            err.statusCode = 404;
            err.code = 'NOT_FOUND';
            throw err;
          }
          if (intake.status === 'CONVERTED' || intake.convertedAt) {
            const err = new Error('This intake has already been converted to a project');
            err.statusCode = 409;
            err.code = 'DUPLICATE_CONVERSION';
            throw err;
          }
          if (!['QUALIFIED', 'PROPOSAL', 'WON'].includes(intake.status)) {
            const err = new Error('Intake must be approved (QUALIFIED or WON) before conversion');
            err.statusCode = 400;
            err.code = 'INTAKE_NOT_APPROVED';
            throw err;
          }

          const limitCheck = await checkCompanyLimit(companyId, 'MAX_PROJECTS', 1, tx);
          if (!limitCheck.allowed) {
            const err = new Error(`Project limit reached (${limitCheck.current}/${limitCheck.limit}).`);
            err.statusCode = 403;
            err.code = 'PLAN_LIMIT_EXCEEDED';
            throw err;
          }

          const code = await generateProjectCode(companyId, tx);
          const project = await tx.project.create({
            data: {
              companyId,
              clientId: intake.clientId,
              leadId: intake.id,
              name: req.body?.name || intake.title,
              code,
              description: intake.description,
              stage: 'INTAKE',
              status: 'ACTIVE',
              priority: Number(req.body?.priority) || 3,
              ownerId: req.user.id,
              createdById: req.user.id,
              targetEndDate: intake.expectedCloseDate,
            },
          });

          await tx.projectMember.create({
            data: { companyId, projectId: project.id, userId: req.user.id, access: 'ADMIN' },
          });

          await tx.projectStageHistory.create({
            data: {
              companyId,
              projectId: project.id,
              fromStage: null,
              toStage: 'INTAKE',
              changedById: req.user.id,
              reason: `Converted from intake ${intake.id}`,
            },
          });

          const updatedIntake = await tx.lead.update({
            where: { id: intake.id },
            data: { status: 'CONVERTED', convertedAt: new Date() },
          });

          await createTenantAuditLog(
            {
              companyId,
              actorUserId: req.user.id,
              action: 'INTAKE_CONVERTED_TO_PROJECT',
              entityType: 'Project',
              entityId: project.id,
              newValues: { intakeId: intake.id, projectCode: project.code },
            },
            tx
          );

          return { intake: updatedIntake, project };
        });

        return reply.code(201).send(successResponse(result, 'Intake converted to project'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to convert intake');
      }
    }
  );
}
