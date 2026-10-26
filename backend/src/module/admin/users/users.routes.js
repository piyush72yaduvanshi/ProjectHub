/**
 * User Routes
 * Routes for admin tenant user management
 */

import * as usersController from './users.controller.js';

export default async function usersRoutes(fastify, options) {
  /**
   * GET /api/v1/admin/users
   * List users with pagination, search, and filters
   * SA-014: List Tenant Users
   * Requires Platform Admin authentication
   */
  fastify.get('/', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Users'],
      summary: 'List tenant users',
      description: 'Get paginated list of users with search and filter capabilities. Requires companyId for tenant isolation.',
      querystring: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Company ID (required for tenant isolation)',
          },
          page: {
            type: 'integer',
            minimum: 1,
            default: 1,
            description: 'Page number',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: 10,
            description: 'Items per page',
          },
          search: {
            type: 'string',
            description: 'Search by name, email, or phone',
          },
          status: {
            type: 'string',
            enum: ['INVITED', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'],
            description: 'Filter by user status',
          },
          role: {
            type: 'string',
            description: 'Filter by role slug',
          },
        },
      },
      response: {
        200: {
          description: 'Users retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Users retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                users: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      email: { type: 'string' },
                      phone: { type: 'string' },
                      status: { type: 'string' },
                      scope: { type: 'string' },
                      lastLoginAt: { type: 'string', format: 'date-time' },
                      createdAt: { type: 'string', format: 'date-time' },
                    },
                  },
                },
                pagination: {
                  type: 'object',
                  properties: {
                    page: { type: 'integer' },
                    limit: { type: 'integer' },
                    total: { type: 'integer' },
                    totalPages: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid parameters',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_QUERY_PARAMS' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing admin token',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'UNAUTHORIZED' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, usersController.listUsersHandler);

  /**
   * GET /api/v1/admin/users/:id
   * Get user details by ID
   * SA-015: Get Tenant User Details
   * Requires Platform Admin authentication
   */
  fastify.get('/:id', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Users'],
      summary: 'Get user details',
      description: 'Get detailed information about a specific tenant user including company info, roles, and project memberships',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'User ID',
          },
        },
      },
      querystring: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Company ID (required for tenant isolation)',
          },
        },
      },
      response: {
        200: {
          description: 'User details retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'User details retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                user: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    email: { type: 'string' },
                    phone: { type: 'string' },
                    status: { type: 'string' },
                    scope: { type: 'string' },
                    lastLoginAt: { type: 'string', format: 'date-time' },
                    emailVerifiedAt: { type: 'string', format: 'date-time' },
                    mustChangePassword: { type: 'boolean' },
                    createdAt: { type: 'string', format: 'date-time' },
                    company: { type: 'object' },
                    manager: { type: 'object' },
                    memberships: { type: 'array' },
                    projectMemberships: { type: 'array' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid ID format',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_ID_FORMAT' },
            message: { type: 'string' },
          },
        },
        404: {
          description: 'Not Found - User does not exist',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'USER_NOT_FOUND' },
            message: { type: 'string', example: 'User not found' },
          },
        },
        401: {
          description: 'Unauthorized',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'UNAUTHORIZED' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, usersController.getUserDetailsHandler);

  /**
   * PATCH /api/v1/admin/users/:id/status
   * Update user status (suspend/activate)
   * SA-016: Change Tenant User Status
   * Requires Platform Admin authentication
   */
  fastify.patch('/:id/status', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Users'],
      summary: 'Update user status',
      description: 'Change user status (activate, suspend, etc.)',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'User ID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['status', 'companyId'],
        properties: {
          status: {
            type: 'string',
            enum: ['INVITED', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'],
            description: 'New status',
          },
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Company ID (required for tenant isolation)',
          },
        },
      },
      response: {
        200: {
          description: 'Status updated successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'User status updated successfully' },
            data: {
              type: 'object',
              properties: {
                user: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    status: { type: 'string' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid input',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_INPUT' },
            message: { type: 'string' },
          },
        },
        404: {
          description: 'User not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'USER_NOT_FOUND' },
            message: { type: 'string' },
          },
        },
        401: { description: 'Unauthorized', type: 'object' },
        500: { description: 'Internal server error', type: 'object' },
      },
    },
  }, usersController.updateUserStatusHandler);

  /**
   * POST /api/v1/admin/users/:id/reset-password
   * Force password reset for a user
   * SA-017: Force Password Reset
   * Requires Platform Admin authentication
   */
  fastify.post('/:id/reset-password', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Users'],
      summary: 'Force password reset',
      description: 'Generate a password reset token for a user and set mustChangePassword flag',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'User ID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Company ID (required for tenant isolation)',
          },
        },
      },
      response: {
        200: {
          description: 'Password reset initiated successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Password reset initiated successfully' },
            data: {
              type: 'object',
              properties: {
                resetToken: { type: 'string', description: 'Plain reset token (only shown once)' },
                expiresAt: { type: 'string', format: 'date-time' },
                userId: { type: 'string' },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid input',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_INPUT' },
            message: { type: 'string' },
          },
        },
        404: {
          description: 'User not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'USER_NOT_FOUND' },
            message: { type: 'string' },
          },
        },
        401: { description: 'Unauthorized', type: 'object' },
        500: { description: 'Internal server error', type: 'object' },
      },
    },
  }, usersController.forcePasswordResetHandler);

  /**
   * GET /api/v1/admin/users/:id/sessions
   * List user sessions
   * SA-018: Manage User Sessions
   * Requires Platform Admin authentication
   */
  fastify.get('/:id/sessions', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Users'],
      summary: 'List user sessions',
      description: 'Get all sessions (active and revoked) for a specific user',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'User ID',
          },
        },
      },
      querystring: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Company ID (required for tenant isolation)',
          },
        },
      },
      response: {
        200: {
          description: 'Sessions retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'User sessions retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                sessions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      ipAddress: { type: 'string' },
                      userAgent: { type: 'string' },
                      expiresAt: { type: 'string', format: 'date-time' },
                      revokedAt: { type: 'string', format: 'date-time' },
                      lastUsedAt: { type: 'string', format: 'date-time' },
                      createdAt: { type: 'string', format: 'date-time' },
                    },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid input',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_INPUT' },
            message: { type: 'string' },
          },
        },
        401: { description: 'Unauthorized', type: 'object' },
        500: { description: 'Internal server error', type: 'object' },
      },
    },
  }, usersController.getUserSessionsHandler);

  /**
   * DELETE /api/v1/admin/users/:id/sessions/:sessionId
   * Revoke a specific user session
   * SA-018: Manage User Sessions
   * Requires Platform Admin authentication
   */
  fastify.delete('/:id/sessions/:sessionId', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Users'],
      summary: 'Revoke user session',
      description: 'Revoke a specific user session by ID',
      params: {
        type: 'object',
        required: ['id', 'sessionId'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'User ID',
          },
          sessionId: {
            type: 'string',
            format: 'uuid',
            description: 'Session ID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Company ID (required for tenant isolation)',
          },
        },
      },
      response: {
        200: {
          description: 'Session revoked successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'User session revoked successfully' },
            data: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                userId: { type: 'string' },
                revokedAt: { type: 'string', format: 'date-time' },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid input',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_INPUT' },
            message: { type: 'string' },
          },
        },
        404: {
          description: 'Session not found or already revoked',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'SESSION_NOT_FOUND' },
            message: { type: 'string' },
          },
        },
        401: { description: 'Unauthorized', type: 'object' },
        500: { description: 'Internal server error', type: 'object' },
      },
    },
  }, usersController.revokeUserSessionHandler);

  /**
   * DELETE /api/v1/admin/users/:id/sessions
   * Revoke all user sessions
   * SA-018: Manage User Sessions
   * Requires Platform Admin authentication
   */
  fastify.delete('/:id/sessions', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Users'],
      summary: 'Revoke all user sessions',
      description: 'Revoke all active sessions for a user',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'User ID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Company ID (required for tenant isolation)',
          },
        },
      },
      response: {
        200: {
          description: 'All sessions revoked successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'All user sessions revoked successfully' },
            data: {
              type: 'object',
              properties: {
                userId: { type: 'string' },
                revokedCount: { type: 'integer' },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid input',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_INPUT' },
            message: { type: 'string' },
          },
        },
        404: {
          description: 'User not found or no active sessions',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'USER_NOT_FOUND' },
            message: { type: 'string' },
          },
        },
        401: { description: 'Unauthorized', type: 'object' },
        500: { description: 'Internal server error', type: 'object' },
      },
    },
  }, usersController.revokeAllUserSessionsHandler);

  /**
   * GET /api/v1/admin/users/:id/activity
   * Get user activity logs
   * SA-019: View User Activity
   * Requires Platform Admin authentication
   */
  fastify.get('/:id/activity', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Users'],
      summary: 'Get user activity',
      description: 'Get paginated audit logs for a specific user',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'User ID',
          },
        },
      },
      querystring: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Company ID (required for tenant isolation)',
          },
          page: {
            type: 'integer',
            minimum: 1,
            default: 1,
            description: 'Page number',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: 10,
            description: 'Items per page',
          },
          actionType: {
            type: 'string',
            description: 'Filter by action type (e.g., USER_STATUS_CHANGED)',
          },
        },
      },
      response: {
        200: {
          description: 'Activity logs retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'User activity retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                logs: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      action: { type: 'string' },
                      entityType: { type: 'string' },
                      entityId: { type: 'string' },
                      oldValues: { type: 'object' },
                      newValues: { type: 'object' },
                      ipAddress: { type: 'string' },
                      createdAt: { type: 'string', format: 'date-time' },
                      actor: { type: 'object' },
                    },
                  },
                },
                pagination: {
                  type: 'object',
                  properties: {
                    page: { type: 'integer' },
                    limit: { type: 'integer' },
                    total: { type: 'integer' },
                    totalPages: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid input',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_INPUT' },
            message: { type: 'string' },
          },
        },
        401: { description: 'Unauthorized', type: 'object' },
        500: { description: 'Internal server error', type: 'object' },
      },
    },
  }, usersController.getUserActivityHandler);
}
