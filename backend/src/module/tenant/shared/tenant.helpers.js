/**
 * Tenant Shared Helpers
 * Audit logging, in-app notifications, JWT/token helpers, and RBAC permission guards
 */

import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../../config/env.js';
import { prisma } from '../../../config/prisma.js';
import { emitToUser } from '../../realtime/wsHub.js';

/**
 * Generate cryptographically secure random token (hex) and its SHA-256 hash
 */
export function generateOpaqueToken() {
  const plainToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashOpaqueToken(plainToken);
  return { plainToken, tokenHash };
}

/**
 * Deterministic SHA-256 hash for opaque tokens (refresh, reset, invitation)
 */
export function hashOpaqueToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

/**
 * Sign short-lived tenant JWT access token bound to sessionId
 */
export function signTenantAccessToken({ userId, companyId, sessionId }) {
  return jwt.sign(
    {
      userId,
      companyId,
      sessionId,
      type: 'tenant',
    },
    env.JWT_SECRET,
    { expiresIn: '15m' }
  );
}

/**
 * Sign long-lived tenant refresh token bound to sessionId
 */
export function signTenantRefreshToken({ userId, companyId, sessionId }) {
  return jwt.sign(
    {
      userId,
      companyId,
      sessionId,
      type: 'tenant_refresh',
    },
    env.JWT_SECRET,
    { expiresIn: '30d', jwtid: crypto.randomUUID() }
  );
}

/**
 * Verify tenant refresh token
 */
export function verifyTenantRefreshToken(token) {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  if (!decoded?.userId || decoded.type !== 'tenant_refresh') {
    throw new Error('Invalid refresh token');
  }
  return decoded;
}

/**
 * Write a tenant-scoped AuditLog entry
 */
export async function createTenantAuditLog(data, tx = prisma) {
  return await tx.auditLog.create({
    data: {
      companyId: data.companyId,
      actorUserId: data.actorUserId || null,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId || null,
      oldValues: data.oldValues || null,
      newValues: data.newValues || null,
      ipAddress: data.ipAddress || null,
      userAgent: data.userAgent || null,
      requestId: data.requestId || null,
    },
    select: {
      id: true,
      action: true,
      entityType: true,
      createdAt: true,
    },
  });
}

/**
 * Create an in-app Notification + NotificationDelivery record
 */
export async function createTenantNotification(
  {
    companyId,
    recipientId,
    type,
    priority = 'NORMAL',
    title,
    message,
    entityType = null,
    entityId = null,
    deepLink = null,
  },
  tx = prisma
) {
  const notification = await tx.notification.create({
    data: {
      companyId,
      recipientId,
      type,
      priority,
      title,
      message,
      entityType,
      entityId,
      deepLink,
    },
    select: {
      id: true,
      type: true,
      title: true,
      createdAt: true,
    },
  });

  await tx.notificationDelivery.create({
    data: {
      companyId,
      notificationId: notification.id,
      channel: 'IN_APP',
      status: 'SENT',
      sentAt: new Date(),
    },
  });

  if (!tx) {
    emitToUser(companyId, recipientId, 'notification:new', { notification });
  }

  return notification;
}

/**
 * Fastify preHandler factory: require tenant user to belong to a company and hold
 * either the 'company-admin' system role OR the specified permission code.
 */
export function requireTenantPermission(permissionCode) {
  return async (request, reply) => {
    const user = request.user;
    if (!user || !user.companyId || user.scope === 'PLATFORM') {
      return reply.code(403).send({
        success: false,
        code: 'FORBIDDEN',
        message: 'Company context is required',
      });
    }

    const userRoles = user.roles || [];
    const isCompanyAdmin = userRoles.some(
      (r) => r.isSystem === true && ['company-admin','admin'].includes(r.slug)
    );
    if (isCompanyAdmin) {
      return;
    }

    if (!permissionCode) {
      return reply.code(403).send({
        success: false,
        code: 'FORBIDDEN',
        message: 'Insufficient permissions',
      });
    }

    const roleIds = userRoles.map((r) => r.id);
    if (roleIds.length === 0) {
      return reply.code(403).send({
        success: false,
        code: 'FORBIDDEN',
        message: `Missing required permission: ${permissionCode}`,
      });
    }

    const match = await prisma.rolePermission.findFirst({
      where: {
        roleId: { in: roleIds },
        role: { companyId: user.companyId, isActive: true },
        permission: { code: permissionCode },
      },
      select: { roleId: true },
    });

    if (!match) {
      return reply.code(403).send({
        success: false,
        code: 'FORBIDDEN',
        message: `Missing required permission: ${permissionCode}`,
      });
    }
  };
}
