import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js';
import { requireAdmin } from '../../../middleware/requireAdmin.js';
import {
  listAdminsHandler,
  createAdminHandler,
  updateAdminHandler,
  updateAdminStatusHandler,
  updateAdminRoleHandler,
} from './admins.controller.js';
import {
  getAdminSessionsHandler,
  revokeAdminSessionHandler,
} from '../auth/auth.controller.js';

export default async function adminAdminsRoutes(fastify) {
  // GET /api/v1/admin/admins - List all admins
  fastify.get('/', {
    onRequest: requireSuperAdmin,
    schema: {
      tags: ['Platform Admin Management'],
      summary: 'List all platform admins',
      description: 'Get paginated list of platform admins with filters (SUPER_ADMIN only)',
      security: [{ bearerAuth: [] }],
      querystring: {
        type: 'object',
        properties: {
          page: {
            type: 'string',
            description: 'Page number (default: 1)',
          },
          limit: {
            type: 'string',
            description: 'Items per page (default: 10, max: 100)',
          },
          role: {
            type: 'string',
            enum: ['SUPER_ADMIN', 'SUPPORT_ADMIN', 'BILLING_ADMIN', 'OPERATIONS_ADMIN'],
            description: 'Filter by admin role',
          },
          search: {
            type: 'string',
            description: 'Search by name or email',
          },
          status: {
            type: 'string',
            enum: ['true', 'false'],
            description: 'Filter by active status',
          },
          sortBy: {
            type: 'string',
            enum: ['createdAt', 'name', 'email', 'role'],
            description: 'Sort field (default: createdAt)',
          },
          sortOrder: {
            type: 'string',
            enum: ['asc', 'desc'],
            description: 'Sort order (default: desc)',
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
                admins: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      email: { type: 'string' },
                      role: { type: 'string' },
                      isActive: { type: 'boolean' },
                      lastLoginAt: { type: 'string', nullable: true },
                      createdAt: { type: 'string' },
                      updatedAt: { type: 'string' },
                    },
                  },
                },
                pagination: {
                  type: 'object',
                  properties: {
                    page: { type: 'number' },
                    limit: { type: 'number' },
                    total: { type: 'number' },
                    totalPages: { type: 'number' },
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
  }, listAdminsHandler);

  // POST /api/v1/admin/admins - Create new admin
  fastify.post('/', {
    onRequest: requireSuperAdmin,
    schema: {
      tags: ['Platform Admin Management'],
      summary: 'Create new platform admin',
      description: 'Create a new platform admin account (SUPER_ADMIN only)',
      security: [{ bearerAuth: [] }],
      body: {
        type: 'object',
        required: ['name', 'email', 'password', 'role'],
        properties: {
          name: {
            type: 'string',
            minLength: 2,
            maxLength: 100,
            description: 'Admin full name',
          },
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
          role: {
            type: 'string',
            enum: ['SUPER_ADMIN', 'SUPPORT_ADMIN', 'BILLING_ADMIN', 'OPERATIONS_ADMIN'],
            description: 'Admin role',
          },
        },
      },
      response: {
        201: {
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
                createdAt: { type: 'string' },
                updatedAt: { type: 'string' },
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
        409: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, createAdminHandler);

  // PATCH /api/v1/admin/admins/:id - Update admin details
  fastify.patch('/:id', {
    onRequest: requireSuperAdmin,
    schema: {
      tags: ['Platform Admin Management'],
      summary: 'Update admin details',
      description: 'Update admin name and email (SUPER_ADMIN only)',
      security: [{ bearerAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Admin UUID',
          },
        },
      },
      body: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            minLength: 2,
            maxLength: 100,
            description: 'Admin full name',
          },
          email: {
            type: 'string',
            format: 'email',
            description: 'Admin email address',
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
                id: { type: 'string' },
                name: { type: 'string' },
                email: { type: 'string' },
                role: { type: 'string' },
                isActive: { type: 'boolean' },
                lastLoginAt: { type: 'string', nullable: true },
                createdAt: { type: 'string' },
                updatedAt: { type: 'string' },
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
        404: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        409: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, updateAdminHandler);

  // PATCH /api/v1/admin/admins/:id/status - Change admin status
  fastify.patch('/:id/status', {
    onRequest: requireSuperAdmin,
    schema: {
      tags: ['Platform Admin Management'],
      summary: 'Change admin status',
      description: 'Activate or deactivate admin account (SUPER_ADMIN only)',
      security: [{ bearerAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Admin UUID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['isActive'],
        properties: {
          isActive: {
            type: 'boolean',
            description: 'Active status',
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
                id: { type: 'string' },
                name: { type: 'string' },
                email: { type: 'string' },
                role: { type: 'string' },
                isActive: { type: 'boolean' },
                lastLoginAt: { type: 'string', nullable: true },
                createdAt: { type: 'string' },
                updatedAt: { type: 'string' },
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
        404: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, updateAdminStatusHandler);

  // PATCH /api/v1/admin/admins/:id/role - Change admin role
  fastify.patch('/:id/role', {
    onRequest: requireSuperAdmin,
    schema: {
      tags: ['Platform Admin Management'],
      summary: 'Change admin role',
      description: 'Update admin role (SUPER_ADMIN only)',
      security: [{ bearerAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Admin UUID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['role'],
        properties: {
          role: {
            type: 'string',
            enum: ['SUPER_ADMIN', 'SUPPORT_ADMIN', 'BILLING_ADMIN', 'OPERATIONS_ADMIN'],
            description: 'New admin role',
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
                id: { type: 'string' },
                name: { type: 'string' },
                email: { type: 'string' },
                role: { type: 'string' },
                isActive: { type: 'boolean' },
                lastLoginAt: { type: 'string', nullable: true },
                createdAt: { type: 'string' },
                updatedAt: { type: 'string' },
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
        404: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, updateAdminRoleHandler);

  // GET /api/v1/admin/admins/:id/sessions - Get admin sessions
  fastify.get('/:id/sessions', {
    onRequest: requireAdmin,
    schema: {
      tags: ['Platform Admin Management'],
      summary: 'Get admin sessions',
      description: 'List all sessions for an admin (own sessions or SUPER_ADMIN can view any)',
      security: [{ bearerAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Admin UUID',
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
                sessions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      ipAddress: { type: 'string', nullable: true },
                      userAgent: { type: 'string', nullable: true },
                      expiresAt: { type: 'string' },
                      revokedAt: { type: 'string', nullable: true },
                      createdAt: { type: 'string' },
                      isActive: { type: 'boolean' },
                    },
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
        404: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, getAdminSessionsHandler);

  // DELETE /api/v1/admin/admins/:id/sessions/:sessionId - Revoke session
  fastify.delete('/:id/sessions/:sessionId', {
    onRequest: requireAdmin,
    schema: {
      tags: ['Platform Admin Management'],
      summary: 'Revoke admin session',
      description: 'Revoke a specific admin session (own session or SUPER_ADMIN can revoke any)',
      security: [{ bearerAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Admin UUID',
          },
          sessionId: {
            type: 'string',
            format: 'uuid',
            description: 'Session UUID',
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
        403: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        404: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, revokeAdminSessionHandler);
}
