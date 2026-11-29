/**
 * Tenant Support Ticket Management Routes (/api/v1/tenant/support/*)
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { createTenantNotification, requireTenantPermission } from '../shared/tenant.helpers.js';

const SLA_HOURS_BY_PRIORITY = {
  CRITICAL: 4,
  HIGH: 24,
  MEDIUM: 48,
  LOW: 72,
};

function computeDefaultDueAt(priority) {
  const hours = SLA_HOURS_BY_PRIORITY[priority] || 48;
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply.code(status).send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message || fallback));
}

export default async function tenantSupportRoutes(fastify) {
  // Real-DB Support Dashboard
  fastify.get(
    '/dashboard',
    { preHandler: [fastify.authenticate, requireTenantPermission('support.read')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const now = new Date();
        const tickets = await prisma.supportTicket.findMany({
          where: { companyId },
          select: { id: true, status: true, priority: true, assigneeId: true, dueAt: true },
        });
        const open = tickets.filter((t) => !['RESOLVED', 'CLOSED'].includes(t.status)).length;
        const assigned = tickets.filter((t) => Boolean(t.assigneeId)).length;
        const highPriority = tickets.filter(
          (t) => ['HIGH', 'CRITICAL'].includes(t.priority) && !['RESOLVED', 'CLOSED'].includes(t.status)
        ).length;
        const resolved = tickets.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status)).length;
        const overdue = tickets.filter(
          (t) => t.dueAt && new Date(t.dueAt) < now && !['RESOLVED', 'CLOSED'].includes(t.status)
        ).length;

        return reply.code(200).send(
          successResponse(
            { summary: { total: tickets.length, open, assigned, highPriority, resolved, overdue } },
            'Support dashboard loaded'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load support dashboard');
      }
    }
  );

  // List support tickets with filters
  fastify.get(
    '/tickets',
    { preHandler: [fastify.authenticate, requireTenantPermission('support.read')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const status = req.query?.status ? String(req.query.status).toUpperCase() : undefined;
        const priority = req.query?.priority ? String(req.query.priority).toUpperCase() : undefined;
        const category = req.query?.category ? String(req.query.category).toUpperCase() : undefined;
        const search = req.query?.search ? String(req.query.search).trim() : '';

        const tickets = await prisma.supportTicket.findMany({
          where: {
            companyId,
            ...(status ? { status } : {}),
            ...(priority ? { priority } : {}),
            ...(category ? { category } : {}),
            ...(search
              ? {
                  OR: [
                    { ticketNumber: { contains: search, mode: 'insensitive' } },
                    { subject: { contains: search, mode: 'insensitive' } },
                    { description: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          orderBy: { createdAt: 'desc' },
          include: {
            comments: { orderBy: { createdAt: 'asc' } },
            history: { orderBy: { createdAt: 'desc' }, take: 20 },
          },
        });
        return reply.code(200).send(successResponse({ tickets }, 'Support tickets retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list tickets');
      }
    }
  );

  // Get single ticket details
  fastify.get(
    '/tickets/:id',
    { preHandler: [fastify.authenticate, requireTenantPermission('support.read')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const ticket = await prisma.supportTicket.findFirst({
          where: { id: req.params.id, companyId },
          include: {
            comments: { orderBy: { createdAt: 'asc' } },
            history: { orderBy: { createdAt: 'desc' } },
          },
        });
        if (!ticket) return reply.code(404).send(errorResponse('NOT_FOUND', 'Ticket not found'));
        return reply.code(200).send(successResponse({ ticket }, 'Support ticket retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to retrieve ticket');
      }
    }
  );

  // Create ticket
  fastify.post(
    '/tickets',
    { preHandler: [fastify.authenticate, requireTenantPermission('support.manage')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const {
          subject,
          description,
          category = 'GENERAL',
          priority = 'MEDIUM',
          severity = 'NORMAL',
          projectId = null,
          assigneeId = null,
          dueAt = null,
        } = req.body || {};
        if (!subject || !description) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'subject and description are required'));
        }
        const now = new Date();
        const ticketNumber = `TKT-${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;
        const resolvedDueAt = dueAt ? new Date(dueAt) : computeDefaultDueAt(priority);

        const ticket = await prisma.supportTicket.create({
          data: {
            companyId,
            ticketNumber,
            subject: String(subject).trim(),
            description: String(description).trim(),
            category: String(category).toUpperCase(),
            priority,
            severity,
            status: assigneeId ? 'ASSIGNED' : 'OPEN',
            projectId: projectId || null,
            reporterUserId: req.user.id,
            assigneeId: assigneeId || null,
            dueAt: resolvedDueAt,
            history: {
              create: {
                companyId,
                actorName: req.user.name,
                field: 'status',
                oldValue: null,
                newValue: assigneeId ? 'ASSIGNED' : 'OPEN',
              },
            },
          },
        });

        if (assigneeId) {
          await createTenantNotification({
            companyId,
            recipientId: assigneeId,
            type: 'SUPPORT_TICKET_ASSIGNED',
            priority: priority === 'CRITICAL' ? 'HIGH' : 'NORMAL',
            title: `Ticket ${ticketNumber} assigned`,
            message: subject,
            entityType: 'SupportTicket',
            entityId: ticket.id,
          });
        }

        return reply.code(201).send(successResponse({ ticket }, 'Support ticket created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create ticket');
      }
    }
  );

  // Update ticket status / priority / assignee
  fastify.patch(
    '/tickets/:id',
    { preHandler: [fastify.authenticate, requireTenantPermission('support.manage')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const existing = await prisma.supportTicket.findFirst({
          where: { id: req.params.id, companyId },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Ticket not found'));

        const { status, priority, assigneeId } = req.body || {};
        const now = new Date();

        const updated = await prisma.$transaction(async (tx) => {
          const saved = await tx.supportTicket.update({
            where: { id: existing.id },
            data: {
              ...(status ? { status } : {}),
              ...(priority ? { priority } : {}),
              ...(assigneeId !== undefined ? { assigneeId: assigneeId || null } : {}),
              ...(status === 'RESOLVED' ? { resolvedAt: now } : {}),
              ...(status === 'CLOSED' ? { closedAt: now } : {}),
            },
          });

          const historyEntries = [];
          if (status && status !== existing.status) {
            historyEntries.push({
              companyId,
              ticketId: existing.id,
              actorName: req.user.name,
              field: 'status',
              oldValue: existing.status,
              newValue: status,
            });
          }
          if (priority && priority !== existing.priority) {
            historyEntries.push({
              companyId,
              ticketId: existing.id,
              actorName: req.user.name,
              field: 'priority',
              oldValue: existing.priority,
              newValue: priority,
            });
          }
          if (assigneeId !== undefined && (assigneeId || null) !== existing.assigneeId) {
            historyEntries.push({
              companyId,
              ticketId: existing.id,
              actorName: req.user.name,
              field: 'assigneeId',
              oldValue: existing.assigneeId || 'unassigned',
              newValue: assigneeId || 'unassigned',
            });
          }
          if (historyEntries.length > 0) {
            await tx.supportTicketHistory.createMany({ data: historyEntries });
          }

          return saved;
        });

        if (assigneeId && assigneeId !== existing.assigneeId) {
          await createTenantNotification({
            companyId,
            recipientId: assigneeId,
            type: 'SUPPORT_TICKET_ASSIGNED',
            priority: 'NORMAL',
            title: `Ticket ${existing.ticketNumber} assigned to you`,
            message: existing.subject,
            entityType: 'SupportTicket',
            entityId: existing.id,
          }).catch(() => {});
        }

        return reply.code(200).send(successResponse({ ticket: updated }, 'Ticket updated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to update ticket');
      }
    }
  );

  // Add public reply or internal note
  fastify.post(
    '/tickets/:id/comments',
    { preHandler: [fastify.authenticate, requireTenantPermission('support.manage')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const { body, isInternal = false } = req.body || {};
        if (!body || !String(body).trim()) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Comment body required'));
        }
        const ticket = await prisma.supportTicket.findFirst({
          where: { id: req.params.id, companyId },
        });
        if (!ticket) return reply.code(404).send(errorResponse('NOT_FOUND', 'Ticket not found'));

        const comment = await prisma.supportTicketComment.create({
          data: {
            companyId,
            ticketId: ticket.id,
            authorUserId: req.user.id,
            authorName: req.user.name,
            body: String(body).trim(),
            isInternal: Boolean(isInternal),
          },
        });

        if (!isInternal && ticket.reporterUserId && ticket.reporterUserId !== req.user.id) {
          await createTenantNotification({
            companyId,
            recipientId: ticket.reporterUserId,
            type: 'SUPPORT_TICKET_REPLY',
            priority: 'NORMAL',
            title: `New reply on ${ticket.ticketNumber}`,
            message: String(body).trim().slice(0, 120),
            entityType: 'SupportTicket',
            entityId: ticket.id,
          }).catch(() => {});
        }

        return reply.code(201).send(successResponse({ comment }, 'Comment added'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to add ticket comment');
      }
    }
  );
}
