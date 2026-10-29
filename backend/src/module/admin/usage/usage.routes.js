/**
 * Usage Routes
 * Route definitions for usage and quota management
 */

import * as usageController from './usage.controller.js';

export default async function usageRoutes(fastify, options) {
  /**
   * Get company usage overview
   * GET /companies/:companyId/overview
   */
  fastify.get(
    '/companies/:companyId/overview',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        tags: ['Admin - Usage & Quotas'],
        summary: 'Get company usage overview',
        description: 'Retrieve current usage counters for a company with plan limits',
        params: {
          type: 'object',
          required: ['companyId'],
          properties: {
            companyId: { type: 'string', format: 'uuid', description: 'Company UUID' },
          },
        },
        querystring: {
          type: 'object',
          properties: {
            periodStart: { type: 'string', format: 'date-time', description: 'Period start date' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  companyId: { type: 'string', format: 'uuid' },
                  companyName: { type: 'string' },
                  plan: { type: 'string' },
                  counters: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        metric: { type: 'string' },
                        currentValue: { type: 'string' },
                        periodStart: { type: 'string', format: 'date-time' },
                        limit: {
                          type: 'object',
                          nullable: true,
                          properties: {
                            value: { type: 'string' },
                            type: { type: 'string' },
                            resetPeriod: { type: 'string', nullable: true },
                          },
                        },
                        usage: {
                          type: 'object',
                          properties: {
                            percentage: { type: 'string' },
                            remaining: { type: 'string' },
                            isNearLimit: { type: 'boolean' },
                            isExceeded: { type: 'boolean' },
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
    usageController.getCompanyUsageOverviewHandler
  );

  /**
   * Get detailed usage by metric
   * GET /companies/:companyId/metrics/:metric
   */
  fastify.get(
    '/companies/:companyId/metrics/:metric',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        tags: ['Admin - Usage & Quotas'],
        summary: 'Get detailed usage by metric',
        description: 'Retrieve detailed usage breakdown for a specific metric',
        params: {
          type: 'object',
          required: ['companyId', 'metric'],
          properties: {
            companyId: { type: 'string', format: 'uuid', description: 'Company UUID' },
            metric: { type: 'string', description: 'Metric name' },
          },
        },
        querystring: {
          type: 'object',
          properties: {
            dateFrom: { type: 'string', format: 'date-time' },
            dateTo: { type: 'string', format: 'date-time' },
            groupBy: { type: 'string', enum: ['hour', 'day', 'week', 'month'], default: 'day' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  companyId: { type: 'string' },
                  metric: { type: 'string' },
                  dateFrom: { type: 'string', nullable: true },
                  dateTo: { type: 'string', nullable: true },
                  groupBy: { type: 'string' },
                  totalEvents: { type: 'number' },
                  breakdown: { type: 'array' },
                },
              },
            },
          },
        },
      },
    },
    usageController.getDetailedUsageByMetricHandler
  );

  /**
   * Reset usage counter (SUPER_ADMIN only)
   * POST /companies/:companyId/metrics/:metric/reset
   */
  fastify.post(
    '/companies/:companyId/metrics/:metric/reset',
    {
      preHandler: [fastify.requireSuperAdmin],
      schema: {
        tags: ['Admin - Usage & Quotas'],
        summary: 'Reset usage counter (SUPER_ADMIN only)',
        description: 'Reset a company usage counter to a specified value',
        params: {
          type: 'object',
          required: ['companyId', 'metric'],
          properties: {
            companyId: { type: 'string', format: 'uuid', description: 'Company UUID' },
            metric: { type: 'string', description: 'Metric name' },
          },
        },
        body: {
          type: 'object',
          properties: {
            resetToValue: { 
              type: 'string', 
              description: 'Value to reset to (BigInt as string)', 
              default: '0' 
            },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  message: { type: 'string' },
                  counter: { type: 'object' },
                  previousValue: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    usageController.resetUsageCounterHandler
  );

  /**
   * Get usage history
   * GET /history
   */
  fastify.get(
    '/history',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        tags: ['Admin - Usage & Quotas'],
        summary: 'Get usage history',
        description: 'Retrieve paginated usage event history',
        querystring: {
          type: 'object',
          required: ['companyId'],
          properties: {
            companyId: { type: 'string', format: 'uuid', description: 'Company UUID' },
            metric: { type: 'string', description: 'Filter by metric' },
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
            dateFrom: { type: 'string', format: 'date-time' },
            dateTo: { type: 'string', format: 'date-time' },
            sortBy: { type: 'string', enum: ['createdAt', 'quantity', 'metric'], default: 'createdAt' },
            sortOrder: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  events: { type: 'array' },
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
        },
      },
    },
    usageController.getUsageHistoryHandler
  );

  /**
   * Get near limit alerts
   * GET /alerts/near-limit
   */
  fastify.get(
    '/alerts/near-limit',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        tags: ['Admin - Usage & Quotas'],
        summary: 'Get companies near limit',
        description: 'Retrieve companies that are near their usage limits',
        querystring: {
          type: 'object',
          properties: {
            threshold: { type: 'number', minimum: 0, maximum: 1, default: 0.8, description: 'Threshold percentage (0-1)' },
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  alerts: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        companyId: { type: 'string' },
                        companyName: { type: 'string' },
                        metric: { type: 'string' },
                        currentValue: { type: 'string' },
                        limitValue: { type: 'string' },
                        usagePercentage: { type: 'string' },
                        remaining: { type: 'string' },
                        severity: { type: 'string' },
                      },
                    },
                  },
                  pagination: { type: 'object' },
                  threshold: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    usageController.getNearLimitAlertsHandler
  );

  /**
   * Get exceeded limit alerts
   * GET /alerts/exceeded
   */
  fastify.get(
    '/alerts/exceeded',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        tags: ['Admin - Usage & Quotas'],
        summary: 'Get companies that exceeded limits',
        description: 'Retrieve companies that have exceeded their usage limits',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  alerts: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        companyId: { type: 'string' },
                        companyName: { type: 'string' },
                        metric: { type: 'string' },
                        currentValue: { type: 'string' },
                        limitValue: { type: 'string' },
                        overage: { type: 'string' },
                        usagePercentage: { type: 'string' },
                        severity: { type: 'string' },
                      },
                    },
                  },
                  total: { type: 'number' },
                },
              },
            },
          },
        },
      },
    },
    usageController.getExceededLimitAlertsHandler
  );
}
