/**
 * Tenant Users & Profile Routes (/api/v1/tenant/users/*)
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { sendSecurityAlertEmail } from '../../../utils/email.js';
import {
  createTenantAuditLog,
  createTenantNotification,
  requireTenantPermission,
} from '../shared/tenant.helpers.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const USER_STATUS_TRANSITIONS = {
  ACTIVE: ['SUSPENDED', 'INACTIVE'],
  SUSPENDED: ['ACTIVE', 'INACTIVE'],
  INACTIVE: ['ACTIVE'],
  INVITED: [],
  DELETED: [],
};

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply.code(status).send(
    errorResponse(err.code || 'INTERNAL_SERVER_ERROR', status === 500 ? fallback : err.message)
  );
}

export default async function tenantUserRoutes(fastify) {
  // Get own profile
  fastify.get('/me', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const user = await prisma.user.findFirst({
        where: { id: req.user.id, companyId: req.user.companyId, deletedAt: null },
        select: {
          id: true,
          companyId: true,
          name: true,
          email: true,
          phone: true,
          avatarUrl: true,
          status: true,
          scope: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
          company: { select: { id: true, name: true, slug: true, status: true } },
          manager: { select: { id: true, name: true, email: true } },
          memberships: { select: { role: { select: { id: true, name: true, slug: true } } } },
          teamMemberships: {
            where: { isActive: true },
            select: {
              team: {
                select: {
                  id: true,
                  name: true,
                  department: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      });
      const { memberships = [], teamMemberships = [], ...rest } = user;
      return reply.code(200).send(
        successResponse(
          {
            user: {
              ...rest,
              roles: memberships.map((m) => m.role),
              teams: teamMemberships.map((tm) => tm.team),
            },
          },
          'Profile retrieved successfully'
        )
      );
    } catch (err) {
      return handleErr(err, req, reply, 'Failed to load profile');
    }
  });

  // Update own permitted profile fields (never status, companyId, or roles)
  fastify.patch('/me', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const { name, phone, avatarUrl } = req.body || {};
      const updateData = {};

      if (name !== undefined) {
        const trimmed = String(name).trim();
        if (trimmed.length < 2 || trimmed.length > 100) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Name must be 2 to 100 characters'));
        }
        updateData.name = trimmed;
      }
      if (phone !== undefined) {
        updateData.phone = phone ? String(phone).trim() : null;
      }
      if (avatarUrl !== undefined) {
        updateData.avatarUrl = avatarUrl ? String(avatarUrl).trim() : null;
      }

      if (Object.keys(updateData).length === 0) {
        return reply
          .code(400)
          .send(errorResponse('VALIDATION_ERROR', 'No editable profile fields provided'));
      }

      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.user.findUnique({
          where: { id: req.user.id },
          select: { name: true, phone: true, avatarUrl: true },
        });
        const user = await tx.user.update({
          where: { id: req.user.id },
          data: updateData,
          select: {
            id: true,
            companyId: true,
            name: true,
            email: true,
            phone: true,
            avatarUrl: true,
            status: true,
            updatedAt: true,
          },
        });
        await createTenantAuditLog(
          {
            companyId: req.user.companyId,
            actorUserId: req.user.id,
            action: 'PROFILE_UPDATED',
            entityType: 'User',
            entityId: req.user.id,
            oldValues: existing,
            newValues: updateData,
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
            requestId: req.id,
          },
          tx
        );
        return user;
      });

      return reply.code(200).send(successResponse({ user: updated }, 'Profile updated successfully'));
    } catch (err) {
      return handleErr(err, req, reply, 'Failed to update profile');
    }
  });

  // Company-scoped user directory
  fastify.get(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('users.read')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const page = Math.max(1, parseInt(req.query?.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query?.limit, 10) || 10));
        const search = req.query?.search ? String(req.query.search).trim() : null;
        const status = req.query?.status ? String(req.query.status).toUpperCase() : null;
        const role = req.query?.role ? String(req.query.role).trim() : null;

        const where = {
          companyId,
          deletedAt: null,
          ...(status ? { status } : {}),
          ...(search
            ? {
                OR: [
                  { name: { contains: search, mode: 'insensitive' } },
                  { email: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
          ...(role
            ? {
                memberships: {
                  some: { role: { slug: { equals: role, mode: 'insensitive' } } },
                },
              }
            : {}),
        };

        const [rawUsers, total] = await Promise.all([
          prisma.user.findMany({
            where,
            skip: (page - 1) * limit,
            take: limit,
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              avatarUrl: true,
              status: true,
              lastLoginAt: true,
              createdAt: true,
              manager: { select: { id: true, name: true } },
              memberships: { select: { role: { select: { id: true, name: true, slug: true } } } },
              teamMemberships: {
                where: { isActive: true },
                select: {
                  team: {
                    select: {
                      id: true,
                      name: true,
                      department: { select: { id: true, name: true } },
                    },
                  },
                },
              },
            },
          }),
          prisma.user.count({ where }),
        ]);

        const users = rawUsers.map(({ memberships = [], teamMemberships = [], ...u }) => ({
          ...u,
          roles: memberships.map((m) => m.role),
          teams: teamMemberships.map((tm) => tm.team),
        }));

        return reply.code(200).send(
          successResponse(
            { users, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
            'Users retrieved successfully'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load company users');
      }
    }
  );

  // Admin-managed profile update (name, phone, managerId) within company
  fastify.patch(
    '/:userId',
    { preHandler: [fastify.authenticate, requireTenantPermission('users.update')] },
    async (req, reply) => {
      try {
        const { userId } = req.params;
        if (!UUID_REGEX.test(userId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid user ID'));
        }

        const { name, phone, managerId } = req.body || {};
        const updateData = {};
        if (name !== undefined) updateData.name = String(name).trim();
        if (phone !== undefined) updateData.phone = phone ? String(phone).trim() : null;
        if (managerId !== undefined) {
          if (managerId === userId) {
            return reply
              .code(400)
              .send(errorResponse('VALIDATION_ERROR', 'User cannot be their own manager'));
          }
          if (managerId) {
            const mgr = await prisma.user.findFirst({
              where: { id: managerId, companyId: req.user.companyId, deletedAt: null },
              select: { id: true },
            });
            if (!mgr) {
              return reply
                .code(400)
                .send(errorResponse('INVALID_MANAGER', 'Manager not found in this company'));
            }
          }
          updateData.managerId = managerId || null;
        }

        const updated = await prisma.$transaction(async (tx) => {
          const existing = await tx.user.findFirst({
            where: { id: userId, companyId: req.user.companyId, deletedAt: null },
            select: { id: true, name: true, phone: true, managerId: true },
          });
          if (!existing) {
            const err = new Error('User not found in this company');
            err.statusCode = 404;
            err.code = 'USER_NOT_FOUND';
            throw err;
          }

          const user = await tx.user.update({
            where: { id: userId },
            data: updateData,
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              managerId: true,
              status: true,
            },
          });

          await createTenantAuditLog(
            {
              companyId: req.user.companyId,
              actorUserId: req.user.id,
              action: 'USER_PROFILE_UPDATED',
              entityType: 'User',
              entityId: userId,
              oldValues: existing,
              newValues: updateData,
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );
          return user;
        });

        return reply.code(200).send(successResponse({ user: updated }, 'User updated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to update user');
      }
    }
  );

  // Change user status within company (Suspend / Deactivate / Reactivate)
  fastify.patch(
    '/:userId/status',
    { preHandler: [fastify.authenticate, requireTenantPermission('users.manage_status')] },
    async (req, reply) => {
      try {
        const { userId } = req.params;
        const { status: targetStatus, reason } = req.body || {};

        if (!UUID_REGEX.test(userId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid user ID'));
        }
        if (userId === req.user.id) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Cannot change your own account status'));
        }
        if (!['ACTIVE', 'SUSPENDED', 'INACTIVE'].includes(targetStatus)) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Invalid target user status'));
        }

        const updated = await prisma.$transaction(async (tx) => {
          const existing = await tx.user.findFirst({
            where: { id: userId, companyId: req.user.companyId, deletedAt: null },
            select: { id: true, status: true },
          });
          if (!existing) {
            const err = new Error('User not found in this company');
            err.statusCode = 404;
            err.code = 'USER_NOT_FOUND';
            throw err;
          }
          if (existing.status === targetStatus) {
            const err = new Error(`User is already ${targetStatus}`);
            err.statusCode = 409;
            err.code = 'STATUS_CONFLICT';
            throw err;
          }
          const allowed = USER_STATUS_TRANSITIONS[existing.status] || [];
          if (!allowed.includes(targetStatus)) {
            const err = new Error(
              `Invalid transition from ${existing.status} to ${targetStatus}`
            );
            err.statusCode = 400;
            err.code = 'INVALID_STATUS_TRANSITION';
            throw err;
          }

          await tx.user.updateMany({
            where: {
              id: userId,
              companyId: req.user.companyId,
              status: existing.status,
              deletedAt: null,
            },
            data: { status: targetStatus },
          });

          const now = new Date();
          if (targetStatus === 'SUSPENDED' || targetStatus === 'INACTIVE') {
            await Promise.all([
              tx.session.updateMany({
                where: { userId, revokedAt: null },
                data: { revokedAt: now },
              }),
              tx.userSession.updateMany({
                where: { userId, companyId: req.user.companyId, revokedAt: null },
                data: { revokedAt: now },
              }),
            ]);
          }

          const user = await tx.user.findUnique({
            where: { id: userId },
            select: { id: true, name: true, email: true, status: true, updatedAt: true },
          });

          await createTenantAuditLog(
            {
              companyId: req.user.companyId,
              actorUserId: req.user.id,
              action:
                targetStatus === 'SUSPENDED'
                  ? 'USER_SUSPENDED'
                  : targetStatus === 'INACTIVE'
                    ? 'USER_DEACTIVATED'
                    : 'USER_REACTIVATED',
              entityType: 'User',
              entityId: userId,
              oldValues: { status: existing.status },
              newValues: { status: targetStatus, ...(reason ? { reason } : {}) },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );

          await createTenantNotification(
            {
              companyId: req.user.companyId,
              recipientId: userId,
              type: 'ACCOUNT_STATUS_CHANGED',
              priority: 'HIGH',
              title: `Account ${targetStatus === 'ACTIVE' ? 'Reactivated' : targetStatus}`,
              message: `Your account status was updated to ${targetStatus}.`,
              entityType: 'User',
              entityId: userId,
            },
            tx
          );

          return user;
        });

        void sendSecurityAlertEmail({
          to: updated.email,
          userName: updated.name,
          title: `Account ${targetStatus === 'ACTIVE' ? 'Reactivated' : targetStatus}`,
          message: `Your workspace account status was updated to ${targetStatus}.`,
          idempotencyKey: `user-status:${updated.id}:${targetStatus}:${Date.now()}`,
        }).catch(() => {});

        return reply.code(200).send(successResponse({ user: updated }, 'User status updated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to update user status');
      }
    }
  );
}
