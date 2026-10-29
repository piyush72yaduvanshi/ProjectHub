import * as auditController from './audit.controller.js';

/**
 * Register audit and security routes
 * @param {import('fastify').FastifyInstance} fastify
 */
export default async function auditRoutes(fastify) {
  /**
   * List audit logs
   * GET /api/v1/admin/audit/logs
   */
  fastify.get(
    '/logs',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'List platform audit logs with filters',
        tags: ['Admin - Audit Logs'],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            adminId: { type: 'string', format: 'uuid' },
            companyId: { type: 'string', format: 'uuid' },
            action: { type: 'string' },
            entityType: { type: 'string' },
            entityId: { type: 'string', format: 'uuid' },
            dateFrom: { type: 'string', format: 'date-time' },
            dateTo: { type: 'string', format: 'date-time' },
            sortBy: { type: 'string', enum: ['createdAt', 'action', 'entityType'], default: 'createdAt' },
            sortOrder: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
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
                  logs: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        adminId: { type: 'string', nullable: true },
                        companyId: { type: 'string', nullable: true },
                        action: { type: 'string' },
                        entityType: { type: 'string' },
                        entityId: { type: 'string', nullable: true },
                        oldValues: { type: 'object', nullable: true },
                        newValues: { type: 'object', nullable: true },
                        ipAddress: { type: 'string', nullable: true },
                        userAgent: { type: 'string', nullable: true },
                        requestId: { type: 'string', nullable: true },
                        createdAt: { type: 'string', format: 'date-time' },
                        admin: {
                          type: 'object',
                          nullable: true,
                          properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            email: { type: 'string' },
                            role: { type: 'string' },
                          },
                        },
                      },
                    },
                  },
                  pagination: {
                    type: 'object',
                    properties: {
                      total: { type: 'integer' },
                      page: { type: 'integer' },
                      limit: { type: 'integer' },
                      totalPages: { type: 'integer' },
                      hasNextPage: { type: 'boolean' },
                      hasPreviousPage: { type: 'boolean' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    auditController.listAuditLogsHandler
  );

  /**
   * Get audit log details
   * GET /api/v1/admin/audit/logs/:id
   */
  fastify.get(
    '/logs/:id',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'Get audit log details by ID',
        tags: ['Admin - Audit Logs'],
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid' },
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
                  adminId: { type: 'string', nullable: true },
                  companyId: { type: 'string', nullable: true },
                  action: { type: 'string' },
                  entityType: { type: 'string' },
                  entityId: { type: 'string', nullable: true },
                  oldValues: { type: 'object', nullable: true },
                  newValues: { type: 'object', nullable: true },
                  ipAddress: { type: 'string', nullable: true },
                  userAgent: { type: 'string', nullable: true },
                  requestId: { type: 'string', nullable: true },
                  createdAt: { type: 'string', format: 'date-time' },
                  admin: {
                    type: 'object',
                    nullable: true,
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      email: { type: 'string' },
                      role: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    auditController.getAuditLogDetailsHandler
  );

  /**
   * Export audit logs
   * POST /api/v1/admin/audit/logs/export
   */
  fastify.post(
    '/logs/export',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'Export audit logs to CSV or JSON (SUPER_ADMIN or OPERATIONS_ADMIN only)',
        tags: ['Admin - Audit Logs'],
        security: [{ bearerAuth: [] }],
        body: {
          type: 'object',
          required: ['format'],
          properties: {
            format: { type: 'string', enum: ['CSV', 'JSON'] },
            filters: {
              type: 'object',
              properties: {
                adminId: { type: 'string', format: 'uuid' },
                companyId: { type: 'string', format: 'uuid' },
                action: { type: 'string' },
                entityType: { type: 'string' },
                entityId: { type: 'string', format: 'uuid' },
                dateFrom: { type: 'string', format: 'date-time' },
                dateTo: { type: 'string', format: 'date-time' },
              },
            },
            maxRecords: { type: 'integer', minimum: 1, maximum: 10000, default: 10000 },
          },
        },
        response: {
          200: {
            description: 'File download',
            content: {
              'text/csv': { schema: { type: 'string' } },
              'application/json': { schema: { type: 'array' } },
            },
          },
        },
      },
    },
    auditController.exportAuditLogsHandler
  );

  /**
   * List security events
   * GET /api/v1/admin/audit/security-events
   */
  fastify.get(
    '/security-events',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'List security events with filters',
        tags: ['Admin - Audit Logs'],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            companyId: { type: 'string', format: 'uuid' },
            userId: { type: 'string', format: 'uuid' },
            type: {
              type: 'string',
              enum: [
                'LOGIN_SUCCESS',
                'LOGIN_FAILED',
                'LOGOUT',
                'PASSWORD_CHANGED',
                'PASSWORD_RESET',
                'MFA_ENABLED',
                'MFA_DISABLED',
                'SESSION_REVOKED',
                'ACCOUNT_LOCKED',
                'ACCOUNT_UNLOCKED',
                'INVITATION_CREATED',
                'INVITATION_ACCEPTED',
                'SUSPICIOUS_ACTIVITY',
              ],
            },
            dateFrom: { type: 'string', format: 'date-time' },
            dateTo: { type: 'string', format: 'date-time' },
            sortBy: { type: 'string', enum: ['createdAt', 'type'], default: 'createdAt' },
            sortOrder: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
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
                  events: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        companyId: { type: 'string', nullable: true },
                        userId: { type: 'string', nullable: true },
                        type: { type: 'string' },
                        ipAddress: { type: 'string', nullable: true },
                        userAgent: { type: 'string', nullable: true },
                        metadata: { type: 'object', nullable: true },
                        createdAt: { type: 'string', format: 'date-time' },
                        company: {
                          type: 'object',
                          nullable: true,
                          properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                          },
                        },
                        user: {
                          type: 'object',
                          nullable: true,
                          properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            email: { type: 'string' },
                          },
                        },
                      },
                    },
                  },
                  pagination: {
                    type: 'object',
                    properties: {
                      total: { type: 'integer' },
                      page: { type: 'integer' },
                      limit: { type: 'integer' },
                      totalPages: { type: 'integer' },
                      hasNextPage: { type: 'boolean' },
                      hasPreviousPage: { type: 'boolean' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    auditController.listSecurityEventsHandler
  );

  /**
   * Get security event details
   * GET /api/v1/admin/audit/security-events/:id
   */
  fastify.get(
    '/security-events/:id',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'Get security event details by ID',
        tags: ['Admin - Audit Logs'],
        security: [{ bearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid' },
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
                  companyId: { type: 'string', nullable: true },
                  userId: { type: 'string', nullable: true },
                  type: { type: 'string' },
                  ipAddress: { type: 'string', nullable: true },
                  userAgent: { type: 'string', nullable: true },
                  metadata: { type: 'object', nullable: true },
                  createdAt: { type: 'string', format: 'date-time' },
                  company: {
                    type: 'object',
                    nullable: true,
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                    },
                  },
                  user: {
                    type: 'object',
                    nullable: true,
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      email: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    auditController.getSecurityEventDetailsHandler
  );

  /**
   * List failed login attempts
   * GET /api/v1/admin/audit/failed-logins
   */
  fastify.get(
    '/failed-logins',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'List failed login attempts with pattern detection',
        tags: ['Admin - Audit Logs'],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            email: { type: 'string' },
            ipAddress: { type: 'string' },
            dateFrom: { type: 'string', format: 'date-time' },
            dateTo: { type: 'string', format: 'date-time' },
            sortBy: { type: 'string', enum: ['createdAt', 'ipAddress'], default: 'createdAt' },
            sortOrder: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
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
                  attempts: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        companyId: { type: 'string', nullable: true },
                        userId: { type: 'string', nullable: true },
                        type: { type: 'string' },
                        ipAddress: { type: 'string', nullable: true },
                        userAgent: { type: 'string', nullable: true },
                        metadata: { type: 'object', nullable: true },
                        createdAt: { type: 'string', format: 'date-time' },
                      },
                    },
                  },
                  pagination: {
                    type: 'object',
                    properties: {
                      total: { type: 'integer' },
                      page: { type: 'integer' },
                      limit: { type: 'integer' },
                      totalPages: { type: 'integer' },
                      hasNextPage: { type: 'boolean' },
                      hasPreviousPage: { type: 'boolean' },
                    },
                  },
                  aggregated: {
                    type: 'object',
                    properties: {
                      topIPs: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            ipAddress: { type: 'string' },
                            count: { type: 'integer' },
                          },
                        },
                      },
                      suspiciousPatterns: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            ipAddress: { type: 'string' },
                            count: { type: 'integer' },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    auditController.listFailedLoginAttemptsHandler
  );
}
