/**
 * Tenant Invitations Routes
 * Protected: /api/v1/tenant/invitations/*
 * Public accept: /api/v1/invitations/accept
 */

import bcrypt from 'bcryptjs';
import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { sendInvitationEmail } from '../../../utils/email.js';
import { checkCompanyLimit } from '../../billing/subscriptionLimits.js';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  signTenantAccessToken,
  signTenantRefreshToken,
  createTenantAuditLog,
  createTenantNotification,
  requireTenantPermission,
} from '../shared/tenant.helpers.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply.code(status).send(
    errorResponse(err.code || 'INTERNAL_SERVER_ERROR', status === 500 ? fallback : err.message)
  );
}

async function createSingleInvitation(companyId, invitedById, input, context = {}) {
  const email = String(input?.email || '').trim().toLowerCase();
  const name = input?.name ? String(input.name).trim() : null;
  const roleId = input?.roleId || null;
  const managerId = input?.managerId || null;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const err = new Error('Invalid email format');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  if (roleId && !UUID_REGEX.test(roleId)) {
    const err = new Error('Invalid roleId format');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  if (managerId && !UUID_REGEX.test(managerId)) {
    const err = new Error('Invalid managerId format');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  return await prisma.$transaction(async (tx) => {
    const userLimit = await checkCompanyLimit(companyId, 'MAX_USERS', 1, tx);
    if (!userLimit.allowed) {
      const err = new Error(
        `User limit reached (${userLimit.current}/${userLimit.limit}) for plan ${userLimit.planName || 'current plan'}. Upgrade your subscription to invite more users.`
      );
      err.statusCode = 403;
      err.code = 'PLAN_LIMIT_EXCEEDED';
      throw err;
    }

    const existingUser = await tx.user.findFirst({
      where: { companyId, email, deletedAt: null },
      select: { id: true, status: true },
    });
    if (existingUser) {
      const err = new Error('A user with this email already belongs to this company');
      err.statusCode = 409;
      err.code = 'DUPLICATE_ENTRY';
      throw err;
    }

    const existingInvite = await tx.invitation.findFirst({
      where: {
        companyId,
        email,
        status: 'PENDING',
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (existingInvite) {
      const err = new Error('An active pending invitation already exists for this email');
      err.statusCode = 409;
      err.code = 'DUPLICATE_INVITATION';
      throw err;
    }

    if (roleId) {
      const role = await tx.role.findFirst({
        where: { id: roleId, companyId, isActive: true },
        select: { id: true },
      });
      if (!role) {
        const err = new Error('Selected role is invalid or does not belong to this company');
        err.statusCode = 400;
        err.code = 'INVALID_ROLE';
        throw err;
      }
    }

    if (managerId) {
      const manager = await tx.user.findFirst({
        where: { id: managerId, companyId, deletedAt: null },
        select: { id: true },
      });
      if (!manager) {
        const err = new Error('Selected manager does not belong to this company');
        err.statusCode = 400;
        err.code = 'INVALID_MANAGER';
        throw err;
      }
    }

    const { plainToken, tokenHash } = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invitation = await tx.invitation.create({
      data: {
        companyId,
        email,
        name,
        tokenHash,
        roleId,
        managerId,
        status: 'PENDING',
        expiresAt,
        invitedById,
      },
      select: {
        id: true,
        companyId: true,
        email: true,
        name: true,
        roleId: true,
        managerId: true,
        status: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    await createTenantAuditLog(
      {
        companyId,
        actorUserId: invitedById,
        action: 'USER_INVITED',
        entityType: 'Invitation',
        entityId: invitation.id,
        newValues: { email, name, roleId, managerId },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        requestId: context.requestId,
      },
      tx
    );

    return {
      invitation,
      plainToken,
    };
  });

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { name: true },
  });

  void sendInvitationEmail({
    to: result.invitation.email,
    inviteeName: result.invitation.name,
    companyName: company?.name || 'ProjectHub Workspace',
    inviteToken: result.plainToken,
    expiresAt: result.invitation.expiresAt,
    idempotencyKey: `invite:${result.invitation.id}`,
  }).catch(() => {});

  return {
    invitation: result.invitation,
    ...(process.env.NODE_ENV !== 'production' ? { devInviteToken: result.plainToken } : {}),
  };
}

export default async function tenantInvitationRoutes(fastify) {
  // List company invitations
  fastify.get(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('users.read')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const page = Math.max(1, parseInt(req.query?.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query?.limit, 10) || 20));
        const status = req.query?.status ? String(req.query.status).toUpperCase() : undefined;
        const search = req.query?.search ? String(req.query.search).trim() : undefined;

        const where = {
          companyId,
          ...(status ? { status } : {}),
          ...(search
            ? {
                OR: [
                  { email: { contains: search, mode: 'insensitive' } },
                  { name: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        };

        const [invitations, total] = await Promise.all([
          prisma.invitation.findMany({
            where,
            skip: (page - 1) * limit,
            take: limit,
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              email: true,
              name: true,
              roleId: true,
              managerId: true,
              status: true,
              expiresAt: true,
              acceptedAt: true,
              createdAt: true,
              invitedBy: { select: { id: true, name: true, email: true } },
            },
          }),
          prisma.invitation.count({ where }),
        ]);

        return reply.code(200).send(
          successResponse(
            {
              invitations,
              pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
            },
            'Invitations retrieved successfully'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list invitations');
      }
    }
  );

  // Invite single user
  fastify.post(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('users.invite')] },
    async (req, reply) => {
      try {
        const result = await createSingleInvitation(req.user.companyId, req.user.id, req.body, {
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
          requestId: req.id,
        });
        return reply.code(201).send(successResponse(result, 'Invitation sent successfully'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create invitation');
      }
    }
  );

  // Bulk invite users
  fastify.post(
    '/bulk',
    { preHandler: [fastify.authenticate, requireTenantPermission('users.invite')] },
    async (req, reply) => {
      try {
        const items = req.body?.invitations;
        if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
          return reply.code(400).send(
            errorResponse('VALIDATION_ERROR', 'invitations must be an array of 1 to 50 items')
          );
        }

        const results = [];
        for (const item of items) {
          try {
            const created = await createSingleInvitation(
              req.user.companyId,
              req.user.id,
              item,
              { ipAddress: req.ip, userAgent: req.headers['user-agent'], requestId: req.id }
            );
            results.push({ email: item.email, status: 'INVITED', invitation: created.invitation });
          } catch (e) {
            results.push({ email: item.email, status: 'SKIPPED', reason: e.message });
          }
        }

        return reply.code(200).send(successResponse({ results }, 'Bulk invitation processed'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to process bulk invitations');
      }
    }
  );

  // Resend pending invitation
  fastify.post(
    '/:invitationId/resend',
    { preHandler: [fastify.authenticate, requireTenantPermission('users.invite')] },
    async (req, reply) => {
      try {
        const { invitationId } = req.params;
        if (!UUID_REGEX.test(invitationId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid invitation ID'));
        }

        const existing = await prisma.invitation.findFirst({
          where: { id: invitationId, companyId: req.user.companyId },
          select: { id: true, status: true },
        });
        if (!existing) {
          return reply.code(404).send(errorResponse('INVITATION_NOT_FOUND', 'Invitation not found'));
        }
        if (existing.status !== 'PENDING') {
          return reply
            .code(409)
            .send(errorResponse('STATUS_CONFLICT', `Cannot resend ${existing.status} invitation`));
        }

        const { plainToken, tokenHash } = generateOpaqueToken();
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        const updated = await prisma.invitation.update({
          where: { id: invitationId },
          data: { tokenHash, expiresAt },
          select: { id: true, email: true, status: true, expiresAt: true },
        });

        return reply.code(200).send(
          successResponse(
            {
              invitation: updated,
              ...(process.env.NODE_ENV !== 'production' ? { devInviteToken: plainToken } : {}),
            },
            'Invitation resent successfully'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to resend invitation');
      }
    }
  );

  // Revoke pending invitation
  fastify.delete(
    '/:invitationId',
    { preHandler: [fastify.authenticate, requireTenantPermission('users.invite')] },
    async (req, reply) => {
      try {
        const { invitationId } = req.params;
        if (!UUID_REGEX.test(invitationId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid invitation ID'));
        }

        const updated = await prisma.$transaction(async (tx) => {
          const existing = await tx.invitation.findFirst({
            where: { id: invitationId, companyId: req.user.companyId },
            select: { id: true, email: true, status: true },
          });
          if (!existing) {
            const err = new Error('Invitation not found');
            err.statusCode = 404;
            err.code = 'INVITATION_NOT_FOUND';
            throw err;
          }
          if (existing.status !== 'PENDING') {
            const err = new Error(`Cannot revoke ${existing.status} invitation`);
            err.statusCode = 409;
            err.code = 'STATUS_CONFLICT';
            throw err;
          }

          const inv = await tx.invitation.update({
            where: { id: invitationId },
            data: { status: 'REVOKED' },
            select: { id: true, email: true, status: true },
          });

          await createTenantAuditLog(
            {
              companyId: req.user.companyId,
              actorUserId: req.user.id,
              action: 'INVITATION_REVOKED',
              entityType: 'Invitation',
              entityId: invitationId,
              oldValues: { status: 'PENDING' },
              newValues: { status: 'REVOKED' },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );
          return inv;
        });

        return reply.code(200).send(successResponse({ invitation: updated }, 'Invitation revoked'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to revoke invitation');
      }
    }
  );
}

/**
 * Public invitation acceptance route (/api/v1/invitations/accept)
 */
export async function publicInvitationRoutes(fastify) {
  fastify.post('/accept', async (req, reply) => {
    try {
      const { token, name, password } = req.body || {};
      if (!token || !password || String(password).length < 8) {
        return reply.code(400).send(
          errorResponse('VALIDATION_ERROR', 'Valid token and password (min 8 chars) are required')
        );
      }

      const tokenHash = hashOpaqueToken(token);
      const now = new Date();
      const passwordHash = await bcrypt.hash(password, 10);

      const result = await prisma.$transaction(async (tx) => {
        const invitation = await tx.invitation.findFirst({
          where: { tokenHash },
          select: {
            id: true,
            companyId: true,
            email: true,
            name: true,
            roleId: true,
            managerId: true,
            status: true,
            expiresAt: true,
            invitedById: true,
            company: { select: { id: true, name: true, slug: true, status: true } },
          },
        });

        if (!invitation) {
          const err = new Error('Invalid invitation token');
          err.statusCode = 400;
          err.code = 'INVALID_INVITATION_TOKEN';
          throw err;
        }
        if (invitation.status !== 'PENDING') {
          const err = new Error(`Invitation has already been ${invitation.status.toLowerCase()}`);
          err.statusCode = 409;
          err.code = 'INVITATION_ALREADY_USED';
          throw err;
        }
        if (invitation.expiresAt <= now) {
          await tx.invitation.update({
            where: { id: invitation.id },
            data: { status: 'EXPIRED' },
          });
          const err = new Error('Invitation has expired');
          err.statusCode = 400;
          err.code = 'INVITATION_EXPIRED';
          throw err;
        }

        const marked = await tx.invitation.updateMany({
          where: { id: invitation.id, status: 'PENDING' },
          data: { status: 'ACCEPTED', acceptedAt: now },
        });
        if (marked.count === 0) {
          const err = new Error('Invitation has already been accepted');
          err.statusCode = 409;
          err.code = 'INVITATION_ALREADY_USED';
          throw err;
        }

        const user = await tx.user.create({
          data: {
            companyId: invitation.companyId,
            name: (name && String(name).trim()) || invitation.name || invitation.email.split('@')[0],
            email: invitation.email,
            passwordHash,
            managerId: invitation.managerId,
            status: 'ACTIVE',
            scope: 'TENANT',
            emailVerifiedAt: now,
            lastLoginAt: now,
          },
          select: {
            id: true,
            companyId: true,
            name: true,
            email: true,
            status: true,
            scope: true,
          },
        });

        let assignedRoles = [];
        if (invitation.roleId) {
          const role = await tx.role.findFirst({
            where: { id: invitation.roleId, companyId: invitation.companyId, isActive: true },
            select: { id: true, name: true, slug: true },
          });
          if (role) {
            await tx.userRole.create({
              data: { userId: user.id, companyId: invitation.companyId, roleId: role.id },
            });
            assignedRoles = [role];
          }
        }

        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        const { tokenHash: tempHash } = generateOpaqueToken();
        const session = await tx.session.create({
          data: {
            userId: user.id,
            refreshTokenHash: tempHash,
            ipAddress: req.ip || null,
            userAgent: req.headers['user-agent'] || null,
            expiresAt,
          },
          select: { id: true, expiresAt: true },
        });

        const refreshToken = signTenantRefreshToken({
          userId: user.id,
          companyId: invitation.companyId,
          sessionId: session.id,
        });
        const rtHash = hashOpaqueToken(refreshToken);
        await tx.session.update({ where: { id: session.id }, data: { refreshTokenHash: rtHash } });
        await tx.userSession.create({
          data: {
            id: session.id,
            userId: user.id,
            companyId: invitation.companyId,
            refreshTokenHash: rtHash,
            ipAddress: req.ip || null,
            userAgent: req.headers['user-agent'] || null,
            expiresAt,
            lastUsedAt: now,
          },
        });

        const accessToken = signTenantAccessToken({
          userId: user.id,
          companyId: invitation.companyId,
          sessionId: session.id,
        });

        await createTenantAuditLog(
          {
            companyId: invitation.companyId,
            actorUserId: user.id,
            action: 'INVITATION_ACCEPTED',
            entityType: 'Invitation',
            entityId: invitation.id,
            newValues: { userId: user.id, email: user.email },
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
            requestId: req.id,
          },
          tx
        );

        await createTenantNotification(
          {
            companyId: invitation.companyId,
            recipientId: invitation.invitedById,
            type: 'INVITATION_ACCEPTED',
            title: 'Invitation Accepted',
            message: `${user.name} (${user.email}) accepted your workspace invitation.`,
            entityType: 'User',
            entityId: user.id,
          },
          tx
        );

        return {
          user: { ...user, company: invitation.company, roles: assignedRoles },
          accessToken,
          refreshToken,
          session,
        };
      });

      return reply.code(200).send(successResponse(result, 'Invitation accepted successfully'));
    } catch (err) {
      return handleErr(err, req, reply, 'Failed to accept invitation');
    }
  });
}
