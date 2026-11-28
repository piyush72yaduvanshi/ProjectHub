/**
 * Tenant Self-Service Sessions & Notifications Routes
 * /api/v1/tenant/sessions/* & /api/v1/tenant/notifications/*
 */

import jwt from 'jsonwebtoken';
import { env } from '../../../config/env.js';
import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { createTenantAuditLog } from '../shared/tenant.helpers.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function tenantSessionRoutes(fastify) {
  // List active sessions for the authenticated user
  fastify.get('/', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const token = req.headers.authorization?.split(' ')[1];
      const decoded = token ? jwt.verify(token, env.JWT_SECRET) : {};
      const currentSessionId = decoded?.sessionId || null;

      const sessions = await prisma.session.findMany({
        where: {
          userId: req.user.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          ipAddress: true,
          userAgent: true,
          expiresAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      return reply.code(200).send(
        successResponse(
          {
            sessions: sessions.map((s) => ({
              ...s,
              isCurrent: s.id === currentSessionId,
            })),
          },
          'Active sessions retrieved'
        )
      );
    } catch (err) {
      req.log.error({ err }, 'Failed to list sessions');
      return reply.code(500).send(errorResponse('INTERNAL_SERVER_ERROR', 'Failed to load sessions'));
    }
  });

  // Revoke a specific session owned by authenticated user
  fastify.delete('/:sessionId', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const { sessionId } = req.params;
      if (!UUID_REGEX.test(sessionId)) {
        return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid session ID'));
      }

      const existing = await prisma.session.findFirst({
        where: { id: sessionId, userId: req.user.id, revokedAt: null },
        select: { id: true },
      });
      if (!existing) {
        return reply.code(404).send(errorResponse('SESSION_NOT_FOUND', 'Active session not found'));
      }

      const now = new Date();
      await prisma.$transaction([
        prisma.session.update({ where: { id: sessionId }, data: { revokedAt: now } }),
        prisma.userSession.updateMany({
          where: { id: sessionId, userId: req.user.id, revokedAt: null },
          data: { revokedAt: now },
        }),
      ]);

      if (req.user.companyId) {
        await createTenantAuditLog({
          companyId: req.user.companyId,
          actorUserId: req.user.id,
          action: 'SESSION_REVOKED',
          entityType: 'Session',
          entityId: sessionId,
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
          requestId: req.id,
        });
      }

      return reply.code(200).send(successResponse({ revoked: true }, 'Session revoked'));
    } catch (err) {
      req.log.error({ err }, 'Failed to revoke session');
      return reply.code(500).send(errorResponse('INTERNAL_SERVER_ERROR', 'Failed to revoke session'));
    }
  });

  // Revoke all other active sessions
  fastify.post('/revoke-others', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const token = req.headers.authorization?.split(' ')[1];
      const decoded = token ? jwt.verify(token, env.JWT_SECRET) : {};
      const currentSessionId = decoded?.sessionId || null;
      const now = new Date();

      const [res] = await prisma.$transaction([
        prisma.session.updateMany({
          where: {
            userId: req.user.id,
            revokedAt: null,
            ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
          },
          data: { revokedAt: now },
        }),
        prisma.userSession.updateMany({
          where: {
            userId: req.user.id,
            revokedAt: null,
            ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
          },
          data: { revokedAt: now },
        }),
      ]);

      return reply.code(200).send(
        successResponse({ revokedCount: res.count }, 'Other sessions revoked')
      );
    } catch (err) {
      req.log.error({ err }, 'Failed to revoke other sessions');
      return reply
        .code(500)
        .send(errorResponse('INTERNAL_SERVER_ERROR', 'Failed to revoke other sessions'));
    }
  });
}

export async function tenantNotificationRoutes(fastify) {
  fastify.get('/', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const notifications = await prisma.notification.findMany({
        where: { recipientId: req.user.id, companyId: req.user.companyId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          type: true,
          priority: true,
          title: true,
          message: true,
          readAt: true,
          createdAt: true,
        },
      });
      return reply
        .code(200)
        .send(successResponse({ notifications }, 'Notifications retrieved'));
    } catch (err) {
      req.log.error({ err }, 'Failed to load notifications');
      return reply
        .code(500)
        .send(errorResponse('INTERNAL_SERVER_ERROR', 'Failed to load notifications'));
    }
  });

  fastify.patch('/:id/read', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid notification ID'));
      }
      await prisma.notification.updateMany({
        where: { id, recipientId: req.user.id, companyId: req.user.companyId, readAt: null },
        data: { readAt: new Date() },
      });
      return reply.code(200).send(successResponse({ read: true }, 'Notification marked as read'));
    } catch (err) {
      req.log.error({ err }, 'Failed to mark notification read');
      return reply
        .code(500)
        .send(errorResponse('INTERNAL_SERVER_ERROR', 'Failed to update notification'));
    }
  });

  fastify.post('/read-all', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const res = await prisma.notification.updateMany({
        where: { recipientId: req.user.id, companyId: req.user.companyId, readAt: null },
        data: { readAt: new Date() },
      });
      return reply.code(200).send(successResponse({ markedCount: res.count }, 'All notifications marked as read'));
    } catch (err) {
      req.log.error({ err }, 'Failed to mark all notifications read');
      return reply.code(500).send(errorResponse('INTERNAL_SERVER_ERROR', 'Failed to update notifications'));
    }
  });

  fastify.get('/preferences', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const record = await prisma.userPreference.findUnique({ where: { userId: req.user.id } });
      const prefs = record?.preferences && typeof record.preferences === 'object' ? record.preferences : {};
      return reply.code(200).send(
        successResponse(
          {
            preferences: {
              emailNotifications: prefs.emailNotifications ?? true,
              inAppNotifications: prefs.inAppNotifications ?? true,
              digestEnabled: prefs.digestEnabled ?? false,
            },
          },
          'Notification preferences retrieved'
        )
      );
    } catch (err) {
      req.log.error({ err }, 'Failed to load preferences');
      return reply.code(500).send(errorResponse('INTERNAL_SERVER_ERROR', 'Failed to load preferences'));
    }
  });

  fastify.patch('/preferences', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const { emailNotifications, inAppNotifications, digestEnabled } = req.body || {};
      const existing = await prisma.userPreference.findUnique({ where: { userId: req.user.id } });
      const current = existing?.preferences && typeof existing.preferences === 'object' ? existing.preferences : {};
      const nextPrefs = {
        emailNotifications: emailNotifications !== undefined ? Boolean(emailNotifications) : (current.emailNotifications ?? true),
        inAppNotifications: inAppNotifications !== undefined ? Boolean(inAppNotifications) : (current.inAppNotifications ?? true),
        digestEnabled: digestEnabled !== undefined ? Boolean(digestEnabled) : (current.digestEnabled ?? false),
      };
      await prisma.userPreference.upsert({
        where: { userId: req.user.id },
        update: { preferences: nextPrefs },
        create: {
          userId: req.user.id,
          preferences: nextPrefs,
        },
      });
      return reply.code(200).send(successResponse({ preferences: nextPrefs }, 'Preferences updated'));
    } catch (err) {
      req.log.error({ err }, 'Failed to update preferences');
      return reply.code(500).send(errorResponse('INTERNAL_SERVER_ERROR', 'Failed to update preferences'));
    }
  });
}
