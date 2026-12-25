/**
 * Tenant Authentication Routes (/api/v1/auth/*)
 */

import jwt from 'jsonwebtoken';
import { env } from '../../../config/env.js';
import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import * as tenantAuthService from './auth.service.js';

function handleAuthError(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply.code(status).send(
    errorResponse(err.code || 'INTERNAL_SERVER_ERROR', status === 500 ? fallback : err.message)
  );
}

export default async function tenantAuthRoutes(fastify) {
  fastify.post('/signup', async (req, reply) => {
    try {
      const result = await tenantAuthService.signupWorkspace(req.body, {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });
      return reply.code(201).send(successResponse(result, 'Workspace created successfully'));
    } catch (err) {
      return handleAuthError(err, req, reply, 'Failed to create workspace');
    }
  });

  fastify.post('/login', async (req, reply) => {
    try {
      const { email, password } = req.body || {};
      const result = await tenantAuthService.loginTenantUser(email, password, {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });
      return reply.code(200).send(successResponse(result, 'Login successful'));
    } catch (err) {
      return handleAuthError(err, req, reply, 'Login failed');
    }
  });

  fastify.post('/refresh', async (req, reply) => {
    try {
      const { refreshToken } = req.body || {};
      const result = await tenantAuthService.refreshTenantSession(refreshToken, {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
      return reply.code(200).send(successResponse(result, 'Token refreshed'));
    } catch (err) {
      return handleAuthError(err, req, reply, 'Failed to refresh token');
    }
  });

  fastify.post('/logout', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const token = req.headers.authorization?.split(' ')[1];
      const decoded = token ? jwt.verify(token, env.JWT_SECRET) : {};
      await tenantAuthService.logoutTenantSession(req.user.id, decoded?.sessionId);
      return reply.code(200).send(successResponse({ loggedOut: true }, 'Logged out successfully'));
    } catch (err) {
      return handleAuthError(err, req, reply, 'Logout failed');
    }
  });

  fastify.get('/me', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.user.id },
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
          company: { select: { id: true, name: true, slug: true, status: true } },
          memberships: {
            where:{role:{isActive:true}},
            select: {
              companyId:true,
              role: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  companyId:true,
                  isSystem:true,
                  isActive:true,
                  permissions: { select: { permission: { select: { code: true } } } },
                },
              },
            },
          },
        },
      });
      const memberships=(user?.memberships||[]).filter(m=>m.companyId===user.companyId&&m.role?.companyId===user.companyId&&m.role.isActive);
      const roles = memberships.map((m) => ({
        id: m.role.id,
        name: m.role.name,
        slug: m.role.slug,
        isSystem:m.role.isSystem,
      }));
      const permissions = [
        ...new Set(
          memberships.flatMap((m) =>
            (m.role.permissions || []).map((p) => p.permission.code)
          )
        ),
      ];
      const { memberships: _m, ...safeUser } = user;
      return reply.code(200).send(
        successResponse({ user: { ...safeUser, roles, permissions } }, 'Profile retrieved')
      );
    } catch (err) {
      return handleAuthError(err, req, reply, 'Failed to retrieve profile');
    }
  });

  fastify.post('/forgot-password', async (req, reply) => {
    try {
      const result = await tenantAuthService.requestPasswordReset(req.body?.email, {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });
      return reply.code(200).send(successResponse(result, result.message));
    } catch (err) {
      return handleAuthError(err, req, reply, 'Failed to process password reset request');
    }
  });

  fastify.post('/reset-password', async (req, reply) => {
    try {
      const { token, newPassword } = req.body || {};
      const result = await tenantAuthService.resetPasswordWithToken(token, newPassword, {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });
      return reply.code(200).send(successResponse(result, 'Password reset successfully'));
    } catch (err) {
      return handleAuthError(err, req, reply, 'Failed to reset password');
    }
  });

  fastify.post('/change-password', { preHandler: [fastify.authenticate] }, async (req, reply) => {
    try {
      const token = req.headers.authorization?.split(' ')[1];
      const decoded = token ? jwt.verify(token, env.JWT_SECRET) : {};
      const { currentPassword, newPassword } = req.body || {};
      const result = await tenantAuthService.changeAuthenticatedPassword(
        req.user.id,
        decoded?.sessionId,
        currentPassword,
        newPassword,
        {
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
          requestId: req.id,
        }
      );
      return reply.code(200).send(successResponse(result, 'Password changed successfully'));
    } catch (err) {
      return handleAuthError(err, req, reply, 'Failed to change password');
    }
  });
}
