import fp from 'fastify-plugin';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';

const RESTRICTED_COMPANY_STATUSES = new Set(['SUSPENDED', 'ARCHIVED', 'CANCELLED']);

const USER_STATUS_ERRORS = {
  SUSPENDED: {
    statusCode: 403,
    code: 'ACCOUNT_SUSPENDED',
    message: 'Your user account has been suspended',
  },
  INACTIVE: {
    statusCode: 403,
    code: 'ACCOUNT_INACTIVE',
    message: 'Your user account has been deactivated',
  },
  INVITED: {
    statusCode: 403,
    code: 'ACCOUNT_INVITED',
    message: 'Account invitation has not been accepted yet',
  },
  DELETED: {
    statusCode: 401,
    code: 'UNAUTHORIZED',
    message: 'User account is no longer active',
  },
};

export default fp(async (fastify) => {
  fastify.decorate('authenticate', async (request, reply) => {
    try {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.code(401).send({
          success: false,
          code: 'UNAUTHORIZED',
          message: 'Missing or malformed Authorization header',
        });
      }

      const token = authHeader.split(' ')[1];
      if (!token) {
        return reply.code(401).send({
          success: false,
          code: 'UNAUTHORIZED',
          message: 'No token provided',
        });
      }

      let decoded;
      try {
        decoded = jwt.verify(token, env.JWT_SECRET);
      } catch {
        return reply.code(401).send({
          success: false,
          code: 'INVALID_TOKEN',
          message: 'Invalid or expired token',
        });
      }

      // Reject platform admin tokens on tenant endpoints
      if (!decoded?.userId || (decoded.type && decoded.type !== 'tenant') || (decoded.type === 'tenant' && !decoded.sessionId)) {
        return reply.code(401).send({
          success: false,
          code: 'INVALID_TOKEN',
          message: 'Invalid tenant access token',
        });
      }

      const user = await prisma.user.findFirst({
        where: {
          id: decoded.userId,
          deletedAt: null,
        },
        select: {
          id: true,
          companyId: true,
          email: true,
          name: true,
          status: true,
          scope: true,
          company: {
            select: {
              id: true,
              status: true,
              deletedAt: true,
            },
          },
          memberships: {
            where: { role: { isActive: true } },
            select: {
              companyId: true,
              role: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  companyId: true,
                  isSystem: true,
                  isActive: true,
                },
              },
            },
          },
        },
      });

      if (!user) {
        return reply.code(401).send({
          success: false,
          code: 'UNAUTHORIZED',
          message: 'User not found or deleted',
        });
      }

      if(decoded.companyId && decoded.companyId !== user.companyId) return reply.code(401).send({success:false,code:'INVALID_TOKEN',message:'Invalid tenant context'});

      // Enforce UserStatus enum (only ACTIVE users may authenticate)
      if (user.status !== 'ACTIVE') {
        const errInfo = USER_STATUS_ERRORS[user.status] || {
          statusCode: 403,
          code: 'ACCOUNT_RESTRICTED',
          message: 'User account is not active',
        };
        return reply.code(errInfo.statusCode).send({
          success: false,
          code: errInfo.code,
          message: errInfo.message,
        });
      }

      // Enforce tenant company status if user belongs to a company
      if (user.companyId) {
        if (
          !user.company ||
          user.company.deletedAt !== null ||
          RESTRICTED_COMPANY_STATUSES.has(user.company.status)
        ) {
          return reply.code(403).send({
            success: false,
            code: 'COMPANY_ACCESS_RESTRICTED',
            message: 'Company access is currently restricted',
          });
        }
      }

      // If token is bound to a sessionId, verify that the session is still active (not revoked or expired)
      if (decoded.sessionId) {
        const now = new Date();
        const [activeSession, activeUserSession] = await Promise.all([
          prisma.session.findFirst({
            where: {
              id: decoded.sessionId,
              userId: user.id,
              revokedAt: null,
              expiresAt: { gt: now },
            },
            select: { id: true },
          }),
          prisma.userSession.findFirst({
            where: {
              id: decoded.sessionId,
              userId: user.id,
              revokedAt: null,
              expiresAt: { gt: now },
            },
            select: { id: true },
          }),
        ]);

        if (!activeSession && !activeUserSession) {
          return reply.code(401).send({
            success: false,
            code: 'SESSION_REVOKED',
            message: 'Session has been revoked or expired',
          });
        }
      }

      request.user = {
        id: user.id,
        companyId: user.companyId,
        email: user.email,
        name: user.name,
        status: user.status,
        scope: user.scope,
        roles: (user.memberships || []).filter(m => m.companyId===user.companyId && m.role?.companyId===user.companyId && m.role.isActive).map(m=>({id:m.role.id,name:m.role.name,slug:m.role.slug,isSystem:m.role.isSystem})),
      };
    } catch (err) {
      request.log.error(err, 'Tenant authentication error');
      return reply.code(500).send({
        success: false,
        code: 'INTERNAL_ERROR',
        message: 'Authentication failed',
      });
    }
  });
});
