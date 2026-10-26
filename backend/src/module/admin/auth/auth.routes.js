import { requireAdmin } from '../../../middleware/requireAdmin.js';
import {
  loginHandler,
  refreshHandler,
  logoutHandler,
  profileHandler,
  changePasswordHandler,
} from './auth.controller.js';

export default async function adminAuthRoutes(fastify) {
  // POST /api/v1/admin/auth/login
  fastify.post('/login', {
    schema: {
      tags: ['Admin Authentication'],
      summary: 'Admin login',
      description: 'Authenticate platform admin and return access/refresh tokens',
      body: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: {
            type: 'string',
            format: 'email',
            description: 'Admin email address',
          },
          password: {
            type: 'string',
            minLength: 8,
            description: 'Admin password',
          },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            data: {
              type: 'object',
              properties: {
                admin: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    email: { type: 'string' },
                    role: { type: 'string' },
                    isActive: { type: 'boolean' },
                  },
                },
                accessToken: { type: 'string' },
                refreshToken: { type: 'string' },
                session: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    expiresAt: { type: 'string' },
                  },
                },
              },
            },
          },
        },
        400: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        401: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        403: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, loginHandler);

  // POST /api/v1/admin/auth/refresh
  fastify.post('/refresh', {
    schema: {
      tags: ['Admin Authentication'],
      summary: 'Refresh access token',
      description: 'Generate new access token using refresh token',
      body: {
        type: 'object',
        required: ['refreshToken'],
        properties: {
          refreshToken: {
            type: 'string',
            description: 'JWT refresh token',
          },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            data: {
              type: 'object',
              properties: {
                accessToken: { type: 'string' },
              },
            },
          },
        },
        401: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, refreshHandler);

  // POST /api/v1/admin/auth/logout
  fastify.post('/logout', {
    onRequest: requireAdmin,
    schema: {
      tags: ['Admin Authentication'],
      summary: 'Admin logout',
      description: 'Revoke admin session and logout',
      security: [{ bearerAuth: [] }],
      body: {
        type: 'object',
        required: ['refreshToken'],
        properties: {
          refreshToken: {
            type: 'string',
            description: 'JWT refresh token to revoke',
          },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
          },
        },
        401: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, logoutHandler);

  // GET /api/v1/admin/auth/me
  fastify.get('/me', {
    onRequest: requireAdmin,
    schema: {
      tags: ['Admin Authentication'],
      summary: 'Get admin profile',
      description: 'Get authenticated admin profile information',
      security: [{ bearerAuth: [] }],
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            data: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                email: { type: 'string' },
                role: { type: 'string' },
                isActive: { type: 'boolean' },
                lastLoginAt: { type: 'string', nullable: true },
              },
            },
          },
        },
        401: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, profileHandler);

  // PATCH /api/v1/admin/auth/change-password
  fastify.patch('/change-password', {
    onRequest: requireAdmin,
    schema: {
      tags: ['Admin Authentication'],
      summary: 'Change admin password',
      description: 'Change authenticated admin password (requires old password)',
      security: [{ bearerAuth: [] }],
      body: {
        type: 'object',
        required: ['oldPassword', 'newPassword', 'confirmPassword'],
        properties: {
          oldPassword: {
            type: 'string',
            description: 'Current password',
          },
          newPassword: {
            type: 'string',
            minLength: 8,
            description: 'New password (min 8 characters)',
          },
          confirmPassword: {
            type: 'string',
            description: 'Confirm new password',
          },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
          },
        },
        400: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        401: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, changePasswordHandler);
}
