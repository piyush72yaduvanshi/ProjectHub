/**
 * Admin Dashboard Routes
 * Routes for platform-level dashboard statistics
 */

import * as dashboardController from './dashboard.controller.js';

export default async function dashboardRoutes(fastify, options) {
  /**
   * GET /api/v1/admin/dashboard/summary
   * Get platform-level summary statistics
   * Requires Platform Admin authentication
   */
  fastify.get('/summary', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Dashboard'],
      summary: 'Get platform-level dashboard summary',
      description: 'Retrieve comprehensive statistics about companies, users, projects, and subscriptions',
      response: {
        200: {
          description: 'Dashboard summary retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: {
              type: 'string',
              example: 'Dashboard summary retrieved successfully',
            },
            data: {
              type: 'object',
              properties: {
                statistics: {
                  type: 'object',
                  properties: {
                    totalCompanies: {
                      type: 'number',
                      example: 25,
                      description: 'Total number of companies',
                    },
                    activeCompanies: {
                      type: 'number',
                      example: 18,
                      description: 'Number of active companies',
                    },
                    suspendedCompanies: {
                      type: 'number',
                      example: 2,
                      description: 'Number of suspended companies',
                    },
                    pendingCompanies: {
                      type: 'number',
                      example: 5,
                      description: 'Number of pending companies',
                    },
                    totalUsers: {
                      type: 'number',
                      example: 150,
                      description: 'Total number of users',
                    },
                    totalProjects: {
                      type: 'number',
                      example: 87,
                      description: 'Total number of projects',
                    },
                    activeSubscriptions: {
                      type: 'number',
                      example: 20,
                      description: 'Number of active subscriptions',
                    },
                  },
                },
                timestamp: {
                  type: 'string',
                  format: 'date-time',
                  example: '2026-09-22T10:30:00.000Z',
                  description: 'Time when statistics were retrieved',
                },
              },
            },
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing admin token',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'UNAUTHORIZED' },
            message: { type: 'string', example: 'Authentication required' },
          },
        },
        403: {
          description: 'Forbidden - Admin account is not active',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'ACCOUNT_INACTIVE' },
            message: {
              type: 'string',
              example: 'Your admin account is not active',
            },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: {
              type: 'string',
              example: 'Failed to retrieve dashboard summary',
            },
          },
        },
      },
    },
  }, dashboardController.getDashboardSummaryHandler);

  /**
   * MODULE 8: Enhanced Dashboard Metrics Routes
   */

  /**
   * GET /api/v1/admin/dashboard/metrics/company-growth
   * Get company growth metrics over time
   */
  fastify.get('/metrics/company-growth', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Dashboard'],
      summary: 'Get company growth metrics',
      description: 'Retrieve company growth statistics with period comparison',
      querystring: {
        type: 'object',
        properties: {
          period: { 
            type: 'string', 
            enum: ['7d', '30d', '90d', '1y'],
            description: 'Time period for metrics',
          },
          dateFrom: { type: 'string', format: 'date-time' },
          dateTo: { type: 'string', format: 'date-time' },
          groupBy: { 
            type: 'string', 
            enum: ['day', 'week', 'month'],
            default: 'day',
          },
        },
      },
      response: {
        200: {
          description: 'Company growth metrics retrieved successfully',
          type: 'object',
        },
      },
    },
  }, dashboardController.getCompanyGrowthMetricsHandler);

  /**
   * GET /api/v1/admin/dashboard/metrics/user-growth
   * Get user growth metrics over time
   */
  fastify.get('/metrics/user-growth', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Dashboard'],
      summary: 'Get user growth metrics',
      description: 'Retrieve user growth statistics with active/invited breakdown',
      querystring: {
        type: 'object',
        properties: {
          period: { 
            type: 'string', 
            enum: ['7d', '30d', '90d', '1y'],
            description: 'Time period for metrics',
          },
          dateFrom: { type: 'string', format: 'date-time' },
          dateTo: { type: 'string', format: 'date-time' },
          groupBy: { 
            type: 'string', 
            enum: ['day', 'week', 'month'],
            default: 'day',
          },
        },
      },
      response: {
        200: {
          description: 'User growth metrics retrieved successfully',
          type: 'object',
        },
      },
    },
  }, dashboardController.getUserGrowthMetricsHandler);

  /**
   * GET /api/v1/admin/dashboard/metrics/project-growth
   * Get project growth metrics over time
   */
  fastify.get('/metrics/project-growth', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Dashboard'],
      summary: 'Get project growth metrics',
      description: 'Retrieve project growth statistics with stage distribution',
      querystring: {
        type: 'object',
        properties: {
          period: { 
            type: 'string', 
            enum: ['7d', '30d', '90d', '1y'],
            description: 'Time period for metrics',
          },
          dateFrom: { type: 'string', format: 'date-time' },
          dateTo: { type: 'string', format: 'date-time' },
          groupBy: { 
            type: 'string', 
            enum: ['day', 'week', 'month'],
            default: 'day',
          },
        },
      },
      response: {
        200: {
          description: 'Project growth metrics retrieved successfully',
          type: 'object',
        },
      },
    },
  }, dashboardController.getProjectGrowthMetricsHandler);

  /**
   * GET /api/v1/admin/dashboard/analytics/revenue
   * Get revenue overview with MRR/ARR calculations
   */
  fastify.get('/analytics/revenue', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Dashboard'],
      summary: 'Get revenue analytics',
      description: 'Retrieve revenue overview with MRR, ARR, and growth metrics',
      querystring: {
        type: 'object',
        properties: {
          dateFrom: { type: 'string', format: 'date-time' },
          dateTo: { type: 'string', format: 'date-time' },
          groupBy: { 
            type: 'string', 
            enum: ['day', 'week', 'month'],
            default: 'month',
          },
          companyId: { type: 'string', format: 'uuid' },
        },
      },
      response: {
        200: {
          description: 'Revenue analytics retrieved successfully',
          type: 'object',
        },
      },
    },
  }, dashboardController.getRevenueOverviewHandler);

  /**
   * GET /api/v1/admin/dashboard/charts/subscriptions
   * Get subscription chart data
   */
  fastify.get('/charts/subscriptions', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Dashboard'],
      summary: 'Get subscription chart data',
      description: 'Retrieve subscription distribution and time-series data',
      querystring: {
        type: 'object',
        properties: {
          dateFrom: { type: 'string', format: 'date-time' },
          dateTo: { type: 'string', format: 'date-time' },
          groupBy: { 
            type: 'string', 
            enum: ['day', 'week', 'month'],
            default: 'day',
          },
        },
      },
      response: {
        200: {
          description: 'Subscription chart data retrieved successfully',
          type: 'object',
        },
      },
    },
  }, dashboardController.getSubscriptionChartDataHandler);

  /**
   * GET /api/v1/admin/dashboard/activity
   * Get recent activity feed
   */
  fastify.get('/activity', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Dashboard'],
      summary: 'Get recent activity feed',
      description: 'Retrieve recent platform activities across all entities',
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
          entityType: { 
            type: 'string', 
            enum: ['COMPANY', 'USER', 'PROJECT', 'SUBSCRIPTION', 'PAYMENT'],
          },
          actionType: { type: 'string' },
        },
      },
      response: {
        200: {
          description: 'Activity feed retrieved successfully',
          type: 'object',
        },
      },
    },
  }, dashboardController.getRecentActivityFeedHandler);
}
