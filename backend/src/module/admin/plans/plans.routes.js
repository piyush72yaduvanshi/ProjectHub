/**
 * Plans Routes
 * Routes for admin plan management
 */

import * as plansController from './plans.controller.js';

export default async function plansRoutes(fastify, options) {
  /**
   * SA-020: GET /api/v1/admin/plans
   * List plans with pagination, search, filter, and sorting
   * Requires Platform Admin authentication
   */
  fastify.get('/', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'List plans',
      description: 'Get paginated list of plans with search, filter, and sorting capabilities',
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
            description: 'Search by plan name or code',
          },
          status: {
            type: 'string',
            enum: ['DRAFT', 'ACTIVE', 'ARCHIVED'],
            description: 'Filter by plan status',
          },
          sortBy: {
            type: 'string',
            enum: ['createdAt', 'name', 'status', 'priceMonthly'],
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
          description: 'Plans retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Plans retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                plans: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      code: { type: 'string' },
                      slug: { type: 'string' },
                      description: { type: 'string' },
                      priceMonthly: { type: 'number' },
                      priceYearly: { type: 'number' },
                      currency: { type: 'string' },
                      trialDays: { type: 'integer' },
                      status: { type: 'string' },
                      isPublic: { type: 'boolean' },
                      createdAt: { type: 'string', format: 'date-time' },
                      updatedAt: { type: 'string', format: 'date-time' },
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
          description: 'Bad request - Invalid status filter',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_STATUS' },
            message: { type: 'string', example: 'Invalid status' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to retrieve plans' },
          },
        },
      },
    },
    handler: plansController.listPlansHandler,
  });

  /**
   * SA-021: GET /api/v1/admin/plans/:id
   * Get plan details with features, limits, and subscription count
   * Requires Platform Admin authentication
   */
  fastify.get('/:id', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Get plan details',
      description: 'Get detailed information about a plan including features, limits, and subscription count',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
          },
        },
      },
      response: {
        200: {
          description: 'Plan details retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Plan details retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                plan: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    code: { type: 'string' },
                    slug: { type: 'string' },
                    description: { type: 'string' },
                    priceMonthly: { type: 'number' },
                    priceYearly: { type: 'number' },
                    currency: { type: 'string' },
                    trialDays: { type: 'integer' },
                    status: { type: 'string' },
                    isPublic: { type: 'boolean' },
                    subscriptionCount: { type: 'integer' },
                    features: { type: 'array' },
                    limits: { type: 'array' },
                    createdAt: { type: 'string', format: 'date-time' },
                    updatedAt: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Invalid plan ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_PLAN_ID' },
            message: { type: 'string', example: 'Invalid plan ID format' },
          },
        },
        404: {
          description: 'Plan not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_NOT_FOUND' },
            message: { type: 'string', example: 'Plan not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to retrieve plan details' },
          },
        },
      },
    },
    handler: plansController.getPlanDetailsHandler,
  });

  /**
   * SA-022: POST /api/v1/admin/plans
   * Create a new plan
   * Requires Platform Admin authentication
   */
  fastify.post('/', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Create plan',
      description: 'Create a new subscription plan',
      body: {
        type: 'object',
        required: ['name', 'code', 'priceMonthly', 'priceYearly'],
        properties: {
          name: {
            type: 'string',
            minLength: 2,
            maxLength: 100,
            description: 'Plan name',
          },
          code: {
            type: 'string',
            minLength: 2,
            maxLength: 50,
            description: 'Unique plan code (will be uppercased)',
          },
          description: {
            type: 'string',
            maxLength: 500,
            description: 'Plan description',
          },
          priceMonthly: {
            type: 'number',
            minimum: 0,
            description: 'Monthly price',
          },
          priceYearly: {
            type: 'number',
            minimum: 0,
            description: 'Yearly price',
          },
          currency: {
            type: 'string',
            default: 'INR',
            description: 'Currency code',
          },
          trialDays: {
            type: 'integer',
            minimum: 0,
            default: 0,
            description: 'Trial period in days',
          },
          isPublic: {
            type: 'boolean',
            default: true,
            description: 'Whether plan is publicly visible',
          },
        },
      },
      response: {
        201: {
          description: 'Plan created successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Plan created successfully' },
            data: {
              type: 'object',
              properties: {
                plan: { type: 'object', additionalProperties: true },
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
        409: {
          description: 'Conflict - Duplicate plan code',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'DUPLICATE_ENTRY' },
            message: { type: 'string', example: 'Plan with this code already exists' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to create plan' },
          },
        },
      },
    },
    handler: plansController.createPlanHandler,
  });

  /**
   * SA-023: PATCH /api/v1/admin/plans/:id
   * Update plan details
   * Requires Platform Admin authentication
   */
  fastify.patch('/:id', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Update plan',
      description: 'Update plan details (partial update)',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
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
            description: 'Plan name',
          },
          code: {
            type: 'string',
            minLength: 2,
            maxLength: 50,
            description: 'Unique plan code',
          },
          description: {
            type: 'string',
            maxLength: 500,
            description: 'Plan description',
          },
          priceMonthly: {
            type: 'number',
            minimum: 0,
            description: 'Monthly price',
          },
          priceYearly: {
            type: 'number',
            minimum: 0,
            description: 'Yearly price',
          },
          currency: {
            type: 'string',
            description: 'Currency code',
          },
          trialDays: {
            type: 'integer',
            minimum: 0,
            description: 'Trial period in days',
          },
          isPublic: {
            type: 'boolean',
            description: 'Whether plan is publicly visible',
          },
        },
      },
      response: {
        200: {
          description: 'Plan updated successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Plan updated successfully' },
            data: {
              type: 'object',
              properties: {
                plan: { type: 'object', additionalProperties: true },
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
          description: 'Plan not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_NOT_FOUND' },
            message: { type: 'string', example: 'Plan not found' },
          },
        },
        409: {
          description: 'Conflict - Duplicate plan code',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'DUPLICATE_ENTRY' },
            message: { type: 'string', example: 'Plan with this code already exists' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to update plan' },
          },
        },
      },
    },
    handler: plansController.updatePlanHandler,
  });

  /**
   * SA-024: PATCH /api/v1/admin/plans/:id/status
   * Change plan status
   * Requires Platform Admin authentication
   */
  fastify.patch('/:id/status', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Change plan status',
      description: 'Change plan status with validation rules (DRAFT→ACTIVE, DRAFT→ARCHIVED, ACTIVE→ARCHIVED)',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['status'],
        properties: {
          status: {
            type: 'string',
            enum: ['DRAFT', 'ACTIVE', 'ARCHIVED'],
            description: 'New plan status',
          },
        },
      },
      response: {
        200: {
          description: 'Plan status changed successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Plan status changed successfully' },
            data: {
              type: 'object',
              properties: {
                plan: { type: 'object', additionalProperties: true },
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
          description: 'Plan not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_NOT_FOUND' },
            message: { type: 'string', example: 'Plan not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to change plan status' },
          },
        },
      },
    },
    handler: plansController.changePlanStatusHandler,
  });

  /**
   * SA-025: DELETE /api/v1/admin/plans/:id
   * Delete plan (only if no active subscriptions)
   * Requires Platform Admin authentication
   */
  fastify.delete('/:id', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Delete plan',
      description: 'Delete a plan (only allowed if no active subscriptions exist)',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
          },
        },
      },
      response: {
        200: {
          description: 'Plan deleted successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Plan deleted successfully' },
            data: {
              type: 'object',
              properties: {
                plan: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Invalid plan ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_PLAN_ID' },
            message: { type: 'string', example: 'Invalid plan ID format' },
          },
        },
        404: {
          description: 'Plan not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_NOT_FOUND' },
            message: { type: 'string', example: 'Plan not found' },
          },
        },
        409: {
          description: 'Conflict - Plan has active subscriptions',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_HAS_ACTIVE_SUBSCRIPTIONS' },
            message: { type: 'string', example: 'Cannot delete plan with active subscriptions' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to delete plan' },
          },
        },
      },
    },
    handler: plansController.deletePlanHandler,
  });

  /**
   * SA-026a: POST /api/v1/admin/plans/:id/features
   * Add feature to plan
   * Requires Platform Admin authentication
   */
  fastify.post('/:id/features', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Add feature to plan',
      description: 'Add or update a feature for a plan',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['featureId'],
        properties: {
          featureId: {
            type: 'string',
            format: 'uuid',
            description: 'Feature UUID',
          },
          value: {
            type: 'object',
            default: {},
            description: 'Feature value configuration (JSON object)',
          },
        },
      },
      response: {
        201: {
          description: 'Feature added to plan successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Feature added to plan successfully' },
            data: {
              type: 'object',
              properties: {
                planFeature: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Invalid ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_ID' },
            message: { type: 'string', example: 'Invalid ID format' },
          },
        },
        404: {
          description: 'Plan or feature not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_NOT_FOUND' },
            message: { type: 'string', example: 'Plan not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to add feature to plan' },
          },
        },
      },
    },
    handler: plansController.addPlanFeatureHandler,
  });

  /**
   * SA-026b: DELETE /api/v1/admin/plans/:id/features/:featureId
   * Remove feature from plan
   * Requires Platform Admin authentication
   */
  fastify.delete('/:id/features/:featureId', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Remove feature from plan',
      description: 'Remove a feature from a plan',
      params: {
        type: 'object',
        required: ['id', 'featureId'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
          },
          featureId: {
            type: 'string',
            format: 'uuid',
            description: 'Feature UUID',
          },
        },
      },
      response: {
        200: {
          description: 'Feature removed from plan successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Feature removed from plan successfully' },
            data: {
              type: 'object',
              properties: {
                planFeature: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Invalid ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_ID' },
            message: { type: 'string', example: 'Invalid ID format' },
          },
        },
        404: {
          description: 'Plan or plan feature not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_FEATURE_NOT_FOUND' },
            message: { type: 'string', example: 'Plan feature not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to remove feature from plan' },
          },
        },
      },
    },
    handler: plansController.removePlanFeatureHandler,
  });

  /**
   * SA-027a: GET /api/v1/admin/plans/:id/limits
   * Get plan limits
   * Requires Platform Admin authentication
   */
  fastify.get('/:id/limits', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Get plan limits',
      description: 'Get all limits for a plan',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
          },
        },
      },
      response: {
        200: {
          description: 'Plan limits retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Plan limits retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                limits: {
                  type: 'array',
                  items: { type: 'object', additionalProperties: true },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Invalid plan ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_PLAN_ID' },
            message: { type: 'string', example: 'Invalid plan ID format' },
          },
        },
        404: {
          description: 'Plan not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_NOT_FOUND' },
            message: { type: 'string', example: 'Plan not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to retrieve plan limits' },
          },
        },
      },
    },
    handler: plansController.getPlanLimitsHandler,
  });

  /**
   * SA-027b: POST /api/v1/admin/plans/:id/limits
   * Create plan limit
   * Requires Platform Admin authentication
   */
  fastify.post('/:id/limits', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Create plan limit',
      description: 'Create a new limit for a plan',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['code', 'name', 'type', 'limitValue'],
        properties: {
          code: {
            type: 'string',
            minLength: 2,
            maxLength: 50,
            description: 'Unique limit code for this plan',
          },
          name: {
            type: 'string',
            minLength: 2,
            maxLength: 100,
            description: 'Limit name',
          },
          type: {
            type: 'string',
            enum: ['COUNT', 'STORAGE_BYTES', 'TOKENS', 'CREDITS', 'REQUESTS'],
            description: 'Limit type',
          },
          limitValue: {
            type: 'string',
            description: 'Limit value (as string for BigInt support)',
          },
          resetPeriod: {
            type: 'string',
            maxLength: 50,
            description: 'Reset period (e.g., "MONTHLY", "YEARLY")',
          },
        },
      },
      response: {
        201: {
          description: 'Plan limit created successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Plan limit created successfully' },
            data: {
              type: 'object',
              properties: {
                limit: { type: 'object', additionalProperties: true },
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
          description: 'Plan not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_NOT_FOUND' },
            message: { type: 'string', example: 'Plan not found' },
          },
        },
        409: {
          description: 'Conflict - Duplicate limit code',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'DUPLICATE_LIMIT_CODE' },
            message: { type: 'string', example: 'A limit with this code already exists for this plan' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to create plan limit' },
          },
        },
      },
    },
    handler: plansController.createPlanLimitHandler,
  });

  /**
   * SA-027c: PATCH /api/v1/admin/plans/:id/limits/:limitId
   * Update plan limit
   * Requires Platform Admin authentication
   */
  fastify.patch('/:id/limits/:limitId', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Update plan limit',
      description: 'Update an existing plan limit',
      params: {
        type: 'object',
        required: ['id', 'limitId'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
          },
          limitId: {
            type: 'string',
            format: 'uuid',
            description: 'Limit UUID',
          },
        },
      },
      body: {
        type: 'object',
        properties: {
          code: {
            type: 'string',
            minLength: 2,
            maxLength: 50,
            description: 'Limit code',
          },
          name: {
            type: 'string',
            minLength: 2,
            maxLength: 100,
            description: 'Limit name',
          },
          type: {
            type: 'string',
            enum: ['COUNT', 'STORAGE_BYTES', 'TOKENS', 'CREDITS', 'REQUESTS'],
            description: 'Limit type',
          },
          limitValue: {
            type: 'string',
            description: 'Limit value (as string for BigInt support)',
          },
          resetPeriod: {
            type: 'string',
            maxLength: 50,
            description: 'Reset period',
          },
        },
      },
      response: {
        200: {
          description: 'Plan limit updated successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Plan limit updated successfully' },
            data: {
              type: 'object',
              properties: {
                limit: { type: 'object', additionalProperties: true },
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
          description: 'Plan limit not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_LIMIT_NOT_FOUND' },
            message: { type: 'string', example: 'Plan limit not found' },
          },
        },
        409: {
          description: 'Conflict - Duplicate limit code',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'DUPLICATE_LIMIT_CODE' },
            message: { type: 'string', example: 'A limit with this code already exists for this plan' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to update plan limit' },
          },
        },
      },
    },
    handler: plansController.updatePlanLimitHandler,
  });

  /**
   * SA-027d: DELETE /api/v1/admin/plans/:id/limits/:limitId
   * Delete plan limit
   * Requires Platform Admin authentication
   */
  fastify.delete('/:id/limits/:limitId', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Plans'],
      summary: 'Delete plan limit',
      description: 'Delete a plan limit',
      params: {
        type: 'object',
        required: ['id', 'limitId'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Plan UUID',
          },
          limitId: {
            type: 'string',
            format: 'uuid',
            description: 'Limit UUID',
          },
        },
      },
      response: {
        200: {
          description: 'Plan limit deleted successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Plan limit deleted successfully' },
            data: {
              type: 'object',
              properties: {
                limit: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad request - Invalid limit ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_LIMIT_ID' },
            message: { type: 'string', example: 'Invalid limit ID format' },
          },
        },
        404: {
          description: 'Plan limit not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'PLAN_LIMIT_NOT_FOUND' },
            message: { type: 'string', example: 'Plan limit not found' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string', example: 'Failed to delete plan limit' },
          },
        },
      },
    },
    handler: plansController.deletePlanLimitHandler,
  });
}
