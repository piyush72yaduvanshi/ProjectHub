/**
 * Super Admin Platform Support Desk Routes (/api/v1/admin/support/*)
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { createTenantNotification } from '../../tenant/shared/tenant.helpers.js';

export default async function adminSupportRoutes(fastify) {
  fastify.get('/summary', { preHandler: [fastify.requireAdmin] }, async (_req, reply) => {
    const now = new Date();
    const tickets = await prisma.supportTicket.findMany({
      select: { id: true, status: true, priority: true, dueAt: true },
    });
    const open = tickets.filter((t) => !['RESOLVED', 'CLOSED'].includes(t.status)).length;
    const highPriority = tickets.filter(
      (t) => ['HIGH', 'CRITICAL'].includes(t.priority) && !['RESOLVED', 'CLOSED'].includes(t.status)
    ).length;
    const overdue = tickets.filter(
      (t) => t.dueAt && new Date(t.dueAt) < now && !['RESOLVED', 'CLOSED'].includes(t.status)
    ).length;
    const resolved = tickets.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status)).length;

    return reply.code(200).send(
      successResponse(
        { summary: { total: tickets.length, open, highPriority, overdue, resolved } },
        'Admin support summary retrieved'
      )
    );
  });

  fastify.get('/tickets', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    const status = req.query?.status ? String(req.query.status).toUpperCase() : undefined;
    const priority = req.query?.priority ? String(req.query.priority).toUpperCase() : undefined;
    const companyId = req.query?.companyId || undefined;
    const search = req.query?.search ? String(req.query.search).trim() : '';

    const tickets = await prisma.supportTicket.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(priority ? { priority } : {}),
        ...(companyId ? { companyId } : {}),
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
      take: 100,
      include: {
        comments: { orderBy: { createdAt: 'asc' } },
        history: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });

    const companyIds = [...new Set(tickets.map((t) => t.companyId).filter(Boolean))];
    const companies = companyIds.length
      ? await prisma.company.findMany({
          where: { id: { in: companyIds } },
          select: { id: true, name: true, slug: true },
        })
      : [];
    const companyMap = new Map(companies.map((c) => [c.id, c]));
    const enriched = tickets.map((t) => ({
      ...t,
      company: companyMap.get(t.companyId) || null,
    }));

    return reply.code(200).send(successResponse({ tickets: enriched }, 'Platform support tickets retrieved'));
  });

  fastify.patch('/tickets/:id', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    const existing = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Ticket not found'));

    const { status, priority } = req.body || {};
    const now = new Date();
    const actorName = `Platform Admin (${req.admin?.name || 'Admin'})`;

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.supportTicket.update({
        where: { id: existing.id },
        data: {
          ...(status ? { status } : {}),
          ...(priority ? { priority } : {}),
          ...(status === 'RESOLVED' ? { resolvedAt: now } : {}),
          ...(status === 'CLOSED' ? { closedAt: now } : {}),
        },
      });

      const entries = [];
      if (status && status !== existing.status) {
        entries.push({
          companyId: existing.companyId,
          ticketId: existing.id,
          actorName,
          field: 'status',
          oldValue: existing.status,
          newValue: status,
        });
      }
      if (priority && priority !== existing.priority) {
        entries.push({
          companyId: existing.companyId,
          ticketId: existing.id,
          actorName,
          field: 'priority',
          oldValue: existing.priority,
          newValue: priority,
        });
      }
      if (entries.length > 0) {
        await tx.supportTicketHistory.createMany({ data: entries });
      }
      return saved;
    });

    return reply.code(200).send(successResponse({ ticket: updated }, 'Ticket updated'));
  });

  fastify.post('/tickets/:id/comments', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    const { body, isInternal = false } = req.body || {};
    if (!body || !String(body).trim()) {
      return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Comment body required'));
    }
    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket) return reply.code(404).send(errorResponse('NOT_FOUND', 'Ticket not found'));

    const comment = await prisma.supportTicketComment.create({
      data: {
        companyId: ticket.companyId,
        ticketId: ticket.id,
        authorName: `Platform Support (${req.admin?.name || 'Admin'})`,
        body: String(body).trim(),
        isInternal: Boolean(isInternal),
      },
    });

    if (!isInternal && ticket.reporterUserId) {
      await createTenantNotification({
        companyId: ticket.companyId,
        recipientId: ticket.reporterUserId,
        type: 'SUPPORT_TICKET_REPLY',
        priority: 'NORMAL',
        title: `Platform Support replied on ${ticket.ticketNumber}`,
        message: String(body).trim().slice(0, 120),
        entityType: 'SupportTicket',
        entityId: ticket.id,
      }).catch(() => {});
    }

    return reply.code(201).send(successResponse({ comment }, 'Comment added'));
  });
}
