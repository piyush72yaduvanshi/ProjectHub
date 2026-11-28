/**
 * Subscriptions Routes
 * Routes for admin subscription management
 */

import * as subscriptionsController from './subscriptions.controller.js';

export default async function subscriptionsRoutes(fastify, options) {
  /**
   * SA-036: GET /api/v1/admin/subscriptions/expiring
   * Get subscriptions expiring soon
   * IMPORTANT: Must be defined BEFORE /:id route to avoid path collision
   * Requires Platform Admin authentication
   */
  fastify.get('/expiring', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Subscriptions'],
      summary: 'Get expiring subscriptions',
      description: 'Get subscriptions expiring within specified days (alert endpoint)',
      querystring: {
        type: 'object',
        properties: {
          withinDays: {
            type: 'integer',
            minimum: 1,
            maximum: 90,
            default: 7,
            description: 'Number of days to look ahead for expiring subscriptions',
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
        },
      },
      response: {
        200: {
          description: 'Expiring subscriptions retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Expiring subscriptions retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                subscriptions: { type: 'array' },
                pagination: { type: 'object', additionalProperties: true },
                withinDays: { type: 'integer' },
              },
            },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to retrieve expiring subscriptions' },
          },
        },
      },
    },
    handler: subscriptionsController.getExpiringSubscriptionsHandler,
  });

  /**
   * SA-028: GET /api/v1/admin/subscriptions
   * List subscriptions with pagination, search, filter, and sorting
   * Requires Platform Admin authentication
   */
  fastify.get('/', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Subscriptions'],
      summary: 'List subscriptions',
      description: 'Get paginated list of subscriptions with search, filter, and sorting capabilities',
      querystring: {
        type: 'object',
        properties: {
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
            description: 'Search by company name',
          },
          status: {
            type: 'string',
            enum: ['TRIALING', 'PAST_DUE', 'PAUSED', 'ACTIVE', 'CANCELLED', 'EXPIRED'],
            description: 'Filter by subscription status',
          },
          planId: {
            type: 'string',
            format: 'uuid',
            description: 'Filter by plan ID',
          },
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Filter by company ID',
          },
          billingInterval: {
            type: 'string',
            enum: ['MONTHLY', 'ANNUAL'],
            description: 'Filter by billing interval',
          },
          sortBy: {
            type: 'string',
            enum: ['createdAt', 'status', 'currentPeriodEnd'],
            default: 'createdAt',
            description: 'Sort by field',
          },
          sortOrder: {
            type: 'string',
            enum: ['asc', 'desc'],
            default: 'desc',
            description: 'Sort order',
          },
        },
      },
      response: {
        200: {
          description: 'Subscriptions retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Subscriptions retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                subscriptions: { type: 'array' },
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
          description: 'Bad request - Invalid filter value',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_FILTER' },
            message: { type: 'string', example: 'Invalid status' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to retrieve subscriptions' },
          },
        },
      },
    },
    handler: subscriptionsController.listSubscriptionsHandler,
  });

  /**
   * SA-029: GET /api/v1/admin/subscriptions/:id
   * Get subscription details with company, plan, features, limits, and recent events
   * Requires Platform Admin authentication
   */
  fastify.get('/:id', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Subscriptions'],
      summary: 'Get subscription details',
      description: 'Get detailed information about a subscription including company, plan, features, limits, and recent 10 events',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Subscription UUID',
          },
        },
      },
      response: {
        200: {
          description: 'Subscription details retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Subscription details retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                subscription: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Invalid subscription ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_SUBSCRIPTION_ID' },
            message: { type: 'string', example: 'Invalid subscription ID format' },
          },
        },
        404: {
          description: 'Subscription not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'SUBSCRIPTION_NOT_FOUND' },
            message: { type: 'string', example: 'Subscription not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to retrieve subscription details' },
          },
        },
      },
    },
    handler: subscriptionsController.getSubscriptionDetailsHandler,
  });

  /**
   * SA-030: POST /api/v1/admin/subscriptions
   * Create a new subscription for a company
   * Requires Platform Admin authentication
   */
  fastify.post('/', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Subscriptions'],
      summary: 'Create subscription',
      description: 'Create a new subscription for a company. Validates company exists and has no active subscription.',
      body: {
        type: 'object',
        required: ['companyId', 'planId', 'billingInterval'],
        properties: {
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Company UUID',
          },
          planId: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
          },
          billingInterval: {
            type: 'string',
            enum: ['MONTHLY', 'ANNUAL'],
            description: 'Billing interval',
          },
          provider: {
            type: 'string',
            maxLength: 50,
            description: 'Payment provider (e.g., STRIPE, RAZORPAY)',
          },
          providerCustomerId: {
            type: 'string',
            maxLength: 255,
            description: 'Provider customer ID',
          },
          providerSubscriptionId: {
            type: 'string',
            maxLength: 255,
            description: 'Provider subscription ID',
          },
        },
      },
      response: {
        201: {
          description: 'Subscription created successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Subscription created successfully' },
            data: {
              type: 'object',
              properties: {
                subscription: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Validation error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'VALIDATION_ERROR' },
            message: { type: 'string', example: 'Validation failed' },
          },
        },
        404: {
          description: 'Company or plan not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'COMPANY_NOT_FOUND' },
            message: { type: 'string', example: 'Company not found' },
          },
        },
        409: {
          description: 'Conflict - Company already has active subscription',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'COMPANY_HAS_ACTIVE_SUBSCRIPTION' },
            message: { type: 'string', example: 'Company already has an active subscription' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to create subscription' },
          },
        },
      },
    },
    handler: subscriptionsController.createSubscriptionHandler,
  });

  /**
   * SA-031: PATCH /api/v1/admin/subscriptions/:id
   * Update subscription details (partial update)
   * Requires Platform Admin authentication
   */
  fastify.patch('/:id', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Subscriptions'],
      summary: 'Update subscription',
      description: 'Update subscription details (partial update). Does not allow status or planId changes.',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Subscription UUID',
          },
        },
      },
      body: {
        type: 'object',
        properties: {
          provider: {
            type: 'string',
            maxLength: 50,
            description: 'Payment provider',
          },
          providerCustomerId: {
            type: 'string',
            maxLength: 255,
            description: 'Provider customer ID',
          },
          providerSubscriptionId: {
            type: 'string',
            maxLength: 255,
            description: 'Provider subscription ID',
          },
          trialStart: {
            type: 'string',
            format: 'date-time',
            description: 'Trial start date',
          },
          trialEnd: {
            type: 'string',
            format: 'date-time',
            description: 'Trial end date',
          },
          currentPeriodStart: {
            type: 'string',
            format: 'date-time',
            description: 'Current period start date',
          },
          currentPeriodEnd: {
            type: 'string',
            format: 'date-time',
            description: 'Current period end date',
          },
          cancelAtPeriodEnd: {
            type: 'boolean',
            description: 'Cancel at period end flag',
          },
        },
      },
      response: {
        200: {
          description: 'Subscription updated successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Subscription updated successfully' },
            data: {
              type: 'object',
              properties: {
                subscription: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Validation error or invalid ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'VALIDATION_ERROR' },
            message: { type: 'string', example: 'Validation failed' },
          },
        },
        404: {
          description: 'Subscription not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'SUBSCRIPTION_NOT_FOUND' },
            message: { type: 'string', example: 'Subscription not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to update subscription' },
          },
        },
      },
    },
    handler: subscriptionsController.updateSubscriptionHandler,
  });

  /**
   * SA-032: PATCH /api/v1/admin/subscriptions/:id/plan
   * Change subscription plan
   * Requires Platform Admin authentication
   */
  fastify.patch('/:id/plan', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Subscriptions'],
      summary: 'Change subscription plan',
      description: 'Change subscription plan. Validates new plan exists and is active. Creates UPGRADED or DOWNGRADED event.',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Subscription UUID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['newPlanId'],
        properties: {
          newPlanId: {
            type: 'string',
            format: 'uuid',
            description: 'New plan UUID',
          },
        },
      },
      response: {
        200: {
          description: 'Subscription plan changed successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Subscription plan changed successfully' },
            data: {
              type: 'object',
              properties: {
                subscription: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Validation error or invalid ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'VALIDATION_ERROR' },
            message: { type: 'string', example: 'Validation failed' },
          },
        },
        404: {
          description: 'Subscription or plan not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'SUBSCRIPTION_NOT_FOUND' },
            message: { type: 'string', example: 'Subscription not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to change subscription plan' },
          },
        },
      },
    },
    handler: subscriptionsController.changeSubscriptionPlanHandler,
  });

  /**
   * SA-033: PATCH /api/v1/admin/subscriptions/:id/status
   * Change subscription status
   * Requires Platform Admin authentication
   */
  fastify.patch('/:id/status', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Subscriptions'],
      summary: 'Change subscription status',
      description: 'Change subscription status with state machine validation. Creates corresponding event.',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Subscription UUID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['status'],
        properties: {
          status: {
            type: 'string',
            enum: ['TRIALING', 'PAST_DUE', 'PAUSED', 'ACTIVE', 'CANCELLED', 'EXPIRED'],
            description: 'New subscription status',
          },
        },
      },
      response: {
        200: {
          description: 'Subscription status changed successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Subscription status changed successfully' },
            data: {
              type: 'object',
              properties: {
                subscription: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Invalid status or transition',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_STATUS_TRANSITION' },
            message: { type: 'string', example: 'Invalid status transition' },
          },
        },
        404: {
          description: 'Subscription not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'SUBSCRIPTION_NOT_FOUND' },
            message: { type: 'string', example: 'Subscription not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to change subscription status' },
          },
        },
      },
    },
    handler: subscriptionsController.changeSubscriptionStatusHandler,
  });

  /**
   * SA-034: POST /api/v1/admin/subscriptions/:id/renew
   * Manual subscription renewal
   * Requires Platform Admin authentication
   */
  fastify.post('/:id/renew', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Subscriptions'],
      summary: 'Renew subscription',
      description: 'Manually renew subscription. Calculates new billing period based on billing interval.',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Subscription UUID',
          },
        },
      },
      response: {
        200: {
          description: 'Subscription renewed successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Subscription renewed successfully' },
            data: {
              type: 'object',
              properties: {
                subscription: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Invalid subscription status for renewal',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_SUBSCRIPTION_STATUS' },
            message: { type: 'string', example: 'Cannot renew subscription with this status' },
          },
        },
        404: {
          description: 'Subscription not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'SUBSCRIPTION_NOT_FOUND' },
            message: { type: 'string', example: 'Subscription not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to renew subscription' },
          },
        },
      },
    },
    handler: subscriptionsController.renewSubscriptionHandler,
  });

  /**
   * SA-035: GET /api/v1/admin/subscriptions/:id/events
   * Get subscription event history
   * Requires Platform Admin authentication
   */
  fastify.get('/:id/events', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Subscriptions'],
      summary: 'Get subscription events',
      description: 'Get subscription event history with pagination',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Subscription UUID',
          },
        },
      },
      querystring: {
        type: 'object',
        properties: {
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
            default: 50,
            description: 'Items per page',
          },
        },
      },
      response: {
        200: {
          description: 'Subscription events retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Subscription events retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                events: { type: 'array' },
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
          description: 'Bad request - Invalid subscription ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_SUBSCRIPTION_ID' },
            message: { type: 'string', example: 'Invalid subscription ID format' },
          },
        },
        404: {
          description: 'Subscription not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'SUBSCRIPTION_NOT_FOUND' },
            message: { type: 'string', example: 'Subscription not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to retrieve subscription events' },
          },
        },
      },
    },
    handler: subscriptionsController.getSubscriptionEventsHandler,
  });
}
