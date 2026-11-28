/**
 * Tenant Roles & Permissions Routes (/api/v1/tenant/roles/*)
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import {
  createTenantAuditLog,
  createTenantNotification,
  requireTenantPermission,
} from '../shared/tenant.helpers.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toSlug(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply.code(status).send(
    errorResponse(err.code || 'INTERNAL_SERVER_ERROR', status === 500 ? fallback : err.message)
  );
}

export default async function tenantRoleRoutes(fastify) {
  // List all system Permissions
  fastify.get(
    '/permissions',
    { preHandler: [fastify.authenticate, requireTenantPermission('roles.read')] },
    async (req, reply) => {
      try {
        const permissions = await prisma.permission.findMany({
          orderBy: [{ module: 'asc' }, { action: 'asc' }],
          select: { id: true, code: true, module: true, action: true, description: true },
        });
        return reply
          .code(200)
          .send(successResponse({ permissions }, 'Permissions retrieved successfully'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load permissions');
      }
    }
  );

  // List company roles with permissions and user counts
  fastify.get(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('roles.read')] },
    async (req, reply) => {
      try {
        const roles = await prisma.role.findMany({
          where: { companyId: req.user.companyId },
          orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            isSystem: true,
            isActive: true,
            createdAt: true,
            permissions: {
              select: {
                permission: { select: { id: true, code: true, module: true, action: true } },
              },
            },
            _count: { select: { users: true } },
          },
        });

        const formatted = roles.map(({ permissions = [], _count, ...r }) => ({
          ...r,
          userCount: _count.users,
          permissions: permissions.map((p) => p.permission),
        }));

        return reply.code(200).send(successResponse({ roles: formatted }, 'Roles retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load roles');
      }
    }
  );

  // Create custom role (never isSystem)
  fastify.post(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('roles.manage')] },
    async (req, reply) => {
      try {
        const { name, description, permissionIds = [] } = req.body || {};
        const trimmedName = String(name || '').trim();
        if (trimmedName.length < 2 || trimmedName.length > 80) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Role name must be 2 to 80 characters'));
        }

        const slug = toSlug(trimmedName);
        if (!slug || slug === 'super-admin' || slug === 'platform-admin') {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Reserved or invalid role name'));
        }

        const uniquePermIds = [...new Set(permissionIds)];
        const role = await prisma.$transaction(async (tx) => {
          const existing = await tx.role.findUnique({
            where: { companyId_slug: { companyId: req.user.companyId, slug } },
            select: { id: true },
          });
          if (existing) {
            const err = new Error('A role with this name already exists');
            err.statusCode = 409;
            err.code = 'DUPLICATE_ENTRY';
            throw err;
          }

          if (uniquePermIds.length > 0) {
            const validPerms = await tx.permission.findMany({
              where: { id: { in: uniquePermIds } },
              select: { id: true },
            });
            if (validPerms.length !== uniquePermIds.length) {
              const err = new Error('One or more permission IDs are invalid');
              err.statusCode = 400;
              err.code = 'INVALID_PERMISSION';
              throw err;
            }
          }

          const created = await tx.role.create({
            data: {
              companyId: req.user.companyId,
              name: trimmedName,
              slug,
              description: description ? String(description).trim() : null,
              isSystem: false,
              isActive: true,
            },
            select: { id: true, name: true, slug: true, description: true, isSystem: true, isActive: true },
          });

          if (uniquePermIds.length > 0) {
            await tx.rolePermission.createMany({
              data: uniquePermIds.map((permissionId) => ({ roleId: created.id, permissionId })),
              skipDuplicates: true,
            });
          }

          await createTenantAuditLog(
            {
              companyId: req.user.companyId,
              actorUserId: req.user.id,
              action: 'ROLE_CREATED',
              entityType: 'Role',
              entityId: created.id,
              newValues: { name: created.name, permissionIds: uniquePermIds },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );

          return created;
        });

        return reply.code(201).send(successResponse({ role }, 'Role created successfully'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create role');
      }
    }
  );

  // Update custom role & permissions (system roles cannot be renamed or deactivated)
  fastify.patch(
    '/:roleId',
    { preHandler: [fastify.authenticate, requireTenantPermission('roles.manage')] },
    async (req, reply) => {
      try {
        const { roleId } = req.params;
        if (!UUID_REGEX.test(roleId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid role ID'));
        }

        const { name, description, isActive, permissionIds } = req.body || {};

        const updated = await prisma.$transaction(async (tx) => {
          const existing = await tx.role.findFirst({
            where: { id: roleId, companyId: req.user.companyId },
            select: { id: true, name: true, slug: true, isSystem: true, isActive: true },
          });
          if (!existing) {
            const err = new Error('Role not found');
            err.statusCode = 404;
            err.code = 'ROLE_NOT_FOUND';
            throw err;
          }

          if (existing.isSystem && (name !== undefined || isActive === false)) {
            const err = new Error('System roles cannot be renamed or deactivated');
            err.statusCode = 400;
            err.code = 'SYSTEM_ROLE_PROTECTED';
            throw err;
          }

          const updateData = {};
          if (name !== undefined) updateData.name = String(name).trim();
          if (description !== undefined) updateData.description = description ? String(description).trim() : null;
          if (isActive !== undefined) updateData.isActive = Boolean(isActive);

          const role =
            Object.keys(updateData).length > 0
              ? await tx.role.update({
                  where: { id: roleId },
                  data: updateData,
                  select: { id: true, name: true, slug: true, description: true, isSystem: true, isActive: true },
                })
              : existing;

          if (Array.isArray(permissionIds)) {
            const uniquePermIds = [...new Set(permissionIds)];
            if (uniquePermIds.length > 0) {
              const valid = await tx.permission.findMany({
                where: { id: { in: uniquePermIds } },
                select: { id: true },
              });
              if (valid.length !== uniquePermIds.length) {
                const err = new Error('One or more permission IDs are invalid');
                err.statusCode = 400;
                err.code = 'INVALID_PERMISSION';
                throw err;
              }
            }
            await tx.rolePermission.deleteMany({ where: { roleId } });
            if (uniquePermIds.length > 0) {
              await tx.rolePermission.createMany({
                data: uniquePermIds.map((permissionId) => ({ roleId, permissionId })),
                skipDuplicates: true,
              });
            }
          }

          await createTenantAuditLog(
            {
              companyId: req.user.companyId,
              actorUserId: req.user.id,
              action: 'ROLE_UPDATED',
              entityType: 'Role',
              entityId: roleId,
              oldValues: { name: existing.name, isActive: existing.isActive },
              newValues: { ...updateData, ...(Array.isArray(permissionIds) ? { permissionIds } : {}) },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );

          return role;
        });

        return reply.code(200).send(successResponse({ role: updated }, 'Role updated successfully'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to update role');
      }
    }
  );

  // Assign/update roles for a company user (protects last company-admin)
  fastify.patch(
    '/assign/:userId',
    { preHandler: [fastify.authenticate, requireTenantPermission('roles.assign')] },
    async (req, reply) => {
      try {
        const { userId } = req.params;
        const { roleIds } = req.body || {};

        if (!UUID_REGEX.test(userId) || !Array.isArray(roleIds) || roleIds.length === 0) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Valid userId and non-empty roleIds are required'));
        }

        const uniqueRoleIds = [...new Set(roleIds)];
        const companyId = req.user.companyId;

        const updatedRoles = await prisma.$transaction(async (tx) => {
          const targetUser = await tx.user.findFirst({
            where: { id: userId, companyId, deletedAt: null },
            select: {
              id: true,
              memberships: { select: { role: { select: { id: true, name: true, slug: true } } } },
            },
          });
          if (!targetUser) {
            const err = new Error('User not found in this company');
            err.statusCode = 404;
            err.code = 'USER_NOT_FOUND';
            throw err;
          }

          const validRoles = await tx.role.findMany({
            where: { id: { in: uniqueRoleIds }, companyId, isActive: true },
            select: { id: true, name: true, slug: true },
          });
          if (validRoles.length !== uniqueRoleIds.length) {
            const err = new Error('One or more roles are invalid or inactive');
            err.statusCode = 400;
            err.code = 'INVALID_ROLE';
            throw err;
          }

          const hadAdmin = targetUser.memberships.some((m) => m.role.slug === 'company-admin');
          const willHaveAdmin = validRoles.some((r) => r.slug === 'company-admin');

          if (hadAdmin && !willHaveAdmin) {
            const adminCount = await tx.userRole.count({
              where: {
                companyId,
                role: { slug: 'company-admin' },
                user: { status: 'ACTIVE', deletedAt: null },
              },
            });
            if (adminCount <= 1) {
              const err = new Error('Cannot remove the last active Company Admin');
              err.statusCode = 400;
              err.code = 'LAST_ADMIN_PROTECTED';
              throw err;
            }
          }

          await tx.userRole.deleteMany({ where: { userId, companyId } });
          await tx.userRole.createMany({
            data: uniqueRoleIds.map((roleId) => ({ userId, companyId, roleId })),
            skipDuplicates: true,
          });

          await createTenantAuditLog(
            {
              companyId,
              actorUserId: req.user.id,
              action: 'USER_ROLES_UPDATED',
              entityType: 'User',
              entityId: userId,
              oldValues: { roles: targetUser.memberships.map((m) => m.role.slug) },
              newValues: { roles: validRoles.map((r) => r.slug) },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );

          await createTenantNotification(
            {
              companyId,
              recipientId: userId,
              type: 'ROLE_CHANGED',
              title: 'Your Roles Were Updated',
              message: `Assigned roles: ${validRoles.map((r) => r.name).join(', ')}`,
              entityType: 'User',
              entityId: userId,
            },
            tx
          );

          return validRoles;
        });

        return reply
          .code(200)
          .send(successResponse({ roles: updatedRoles }, 'User roles updated successfully'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to assign user roles');
      }
    }
  );
}
