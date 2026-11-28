/**
 * Tenant Calendar & Scheduling Routes (/api/v1/tenant/calendar/*)
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { createTenantNotification, requireTenantPermission } from '../shared/tenant.helpers.js';

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply.code(status).send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message || fallback));
}

export default async function tenantCalendarRoutes(fastify) {
  // List calendar events (including synced task due dates without duplicating source events)
  fastify.get(
    '/events',
    { preHandler: [fastify.authenticate, requireTenantPermission('calendar.read')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const scope = req.query?.scope ? String(req.query.scope).toUpperCase() : undefined;

        const [events, dueTasks] = await Promise.all([
          prisma.calendarEvent.findMany({
            where: {
              companyId,
              isCancelled: false,
              ...(scope ? { scope } : {}),
              OR: [
                { scope: { in: ['TEAM', 'PROJECT'] } },
                { ownerId: req.user.id },
                { participants: { some: { userId: req.user.id } } },
              ],
            },
            orderBy: { startAt: 'asc' },
            include: { participants: true },
          }),
          prisma.task.findMany({
            where: {
              companyId,
              deletedAt: null,
              dueDate: { not: null },
              status: { notIn: ['COMPLETED', 'CANCELLED'] },
            },
            take: 30,
            select: { id: true, title: true, dueDate: true, projectId: true },
          }),
        ]);

        const taskDeadlines = dueTasks.map((t) => ({
          id: `task-${t.id}`,
          title: `Task Due: ${t.title}`,
          eventType: 'TASK_DEADLINE',
          scope: 'PROJECT',
          projectId: t.projectId,
          startAt: t.dueDate,
          endAt: t.dueDate,
          timezone: 'UTC',
          readOnlySource: true,
        }));

        return reply.code(200).send(
          successResponse({ events: [...events, ...taskDeadlines] }, 'Calendar events retrieved')
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load calendar events');
      }
    }
  );

  // Create calendar event (with overlap conflict detection)
  fastify.post(
    '/events',
    { preHandler: [fastify.authenticate, requireTenantPermission('calendar.manage')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const {
          title,
          description = '',
          eventType = 'MEETING',
          scope = 'PERSONAL',
          projectId = null,
          teamId = null,
          startAt,
          endAt,
          timezone = 'UTC',
          location = '',
          participantIds = [],
        } = req.body || {};

        if (!title || !startAt || !endAt) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'title, startAt, and endAt are required'));
        }
        const start = new Date(startAt);
        const end = new Date(endAt);
        if (end < start) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'endAt must be after startAt'));
        }

        const overlappingCount = await prisma.calendarEvent.count({
          where: {
            companyId,
            ownerId: req.user.id,
            isCancelled: false,
            startAt: { lt: end },
            endAt: { gt: start },
          },
        });

        const uniqueParticipants = Array.from(new Set([req.user.id, ...(Array.isArray(participantIds) ? participantIds : [])]));

        const event = await prisma.calendarEvent.create({
          data: {
            companyId,
            ownerId: req.user.id,
            title: String(title).trim(),
            description: description || null,
            eventType,
            scope,
            projectId: projectId || null,
            teamId: teamId || null,
            startAt: start,
            endAt: end,
            timezone,
            location: location || null,
            participants: {
              create: uniqueParticipants.map((uid) => ({ userId: uid })),
            },
          },
          include: { participants: true },
        });

        for (const uid of uniqueParticipants) {
          if (uid !== req.user.id) {
            await createTenantNotification({
              companyId,
              recipientId: uid,
              type: 'CALENDAR_INVITE',
              priority: 'NORMAL',
              title: `Calendar invite: ${event.title}`,
              message: `Scheduled for ${start.toISOString()} (${timezone})`,
              entityType: 'CalendarEvent',
              entityId: event.id,
            });
          }
        }

        return reply.code(201).send(
          successResponse({ event, hasConflict: overlappingCount > 0 }, 'Calendar event created')
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create calendar event');
      }
    }
  );

  // Cancel event
  fastify.post(
    '/events/:id/cancel',
    { preHandler: [fastify.authenticate, requireTenantPermission('calendar.manage')] },
    async (req, reply) => {
      try {
        const existing = await prisma.calendarEvent.findFirst({
          where: { id: req.params.id, companyId: req.user.companyId },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Event not found'));
        const updated = await prisma.calendarEvent.update({
          where: { id: existing.id },
          data: { isCancelled: true },
        });
        return reply.code(200).send(successResponse({ event: updated }, 'Event cancelled'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to cancel event');
      }
    }
  );
}
