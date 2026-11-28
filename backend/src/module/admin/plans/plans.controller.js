/**
 * Plans Controller
 * HTTP request handlers for plan management
 */

import * as plansService from './plans.service.js';
import { successResponse, errorResponse } from '../../../utils/response.js';

/**
 * GET /api/v1/admin/plans
 * List plans with pagination, search, filter, and sorting
 */
export async function listPlansHandler(req, reply) {
  try {
    const result = await plansService.listPlans(req.query);

    return reply.code(200).send(
      successResponse(result, 'Plans retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to list plans');

    // Check if it's a validation error
    if (error.message && error.message.includes('Invalid status')) {
      return reply.code(400).send(
        errorResponse('INVALID_STATUS', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve plans')
    );
  }
}

/**
 * GET /api/v1/admin/plans/:id
 * Get plan details by ID
 */
export async function getPlanDetailsHandler(req, reply) {
  try {
    const { id } = req.params;
    const plan = await plansService.getPlanDetails(id);

    return reply.code(200).send(
      successResponse({ plan }, 'Plan details retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get plan details');

    // Handle specific errors
    if (error.statusCode === 404 || error.code === 'PLAN_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_NOT_FOUND', 'Plan not found')
      );
    }

    if (error.message && error.message.includes('Invalid plan ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_PLAN_ID', 'Invalid plan ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve plan details')
    );
  }
}

/**
 * POST /api/v1/admin/plans
 * Create a new plan
 */
export async function createPlanHandler(req, reply) {
  try {
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const plan = await plansService.createPlan(adminId, req.body, context);

    return reply.code(201).send(
      successResponse({ plan }, 'Plan created successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to create plan');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      const issues = error.issues || error.errors || [];
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Validation failed')
      );
    }

    // Handle Prisma unique constraint errors
    if (error.code === 'P2002') {
      const field = error.meta?.target?.[0] || 'field';
      return reply.code(409).send(
        errorResponse('DUPLICATE_ENTRY', `Plan with this ${field} already exists`)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to create plan')
    );
  }
}

/**
 * PATCH /api/v1/admin/plans/:id
 * Update plan details
 */
export async function updatePlanHandler(req, reply) {
  try {
    const { id } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const plan = await plansService.updatePlan(adminId, id, req.body, context);

    return reply.code(200).send(
      successResponse({ plan }, 'Plan updated successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to update plan');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      const issues = error.issues || error.errors || [];
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Validation failed')
      );
    }

    // Handle not found
    if (error.statusCode === 404 || error.code === 'PLAN_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_NOT_FOUND', 'Plan not found')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid plan ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_PLAN_ID', 'Invalid plan ID format')
      );
    }

    // Handle Prisma unique constraint errors
    if (error.code === 'P2002') {
      const field = error.meta?.target?.[0] || 'field';
      return reply.code(409).send(
        errorResponse('DUPLICATE_ENTRY', `Plan with this ${field} already exists`)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to update plan')
    );
  }
}

/**
 * PATCH /api/v1/admin/plans/:id/status
 * Change plan status
 */
export async function changePlanStatusHandler(req, reply) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const plan = await plansService.changePlanStatus(adminId, id, status, context);

    return reply.code(200).send(
      successResponse({ plan }, 'Plan status changed successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to change plan status');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', error.errors[0]?.message || 'Invalid status value')
      );
    }

    // Handle invalid status transition
    if (error.code === 'INVALID_STATUS_TRANSITION') {
      return reply.code(400).send(
        errorResponse('INVALID_STATUS_TRANSITION', error.message)
      );
    }

    // Handle not found
    if (error.statusCode === 404 || error.code === 'PLAN_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_NOT_FOUND', 'Plan not found')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid plan ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_PLAN_ID', 'Invalid plan ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to change plan status')
    );
  }
}

/**
 * DELETE /api/v1/admin/plans/:id
 * Delete plan
 */
export async function deletePlanHandler(req, reply) {
  try {
    const { id } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const result = await plansService.deletePlan(adminId, id, context);

    return reply.code(200).send(
      successResponse({ plan: result }, 'Plan deleted successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to delete plan');

    // Handle not found
    if (error.statusCode === 404 || error.code === 'PLAN_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_NOT_FOUND', 'Plan not found')
      );
    }

    // Handle plan with active subscriptions
    if (error.code === 'PLAN_HAS_ACTIVE_SUBSCRIPTIONS') {
      return reply.code(409).send(
        errorResponse('PLAN_HAS_ACTIVE_SUBSCRIPTIONS', error.message)
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid plan ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_PLAN_ID', 'Invalid plan ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to delete plan')
    );
  }
}

/**
 * POST /api/v1/admin/plans/:id/features
 * Add feature to plan
 */
export async function addPlanFeatureHandler(req, reply) {
  try {
    const { id } = req.params;
    const { featureId, value } = req.body;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const planFeature = await plansService.addPlanFeature(adminId, id, featureId, value, context);

    return reply.code(201).send(
      successResponse({ planFeature }, 'Feature added to plan successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to add feature to plan');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      const issues = error.issues || error.errors || [];
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Validation failed')
      );
    }

    // Handle not found
    if (error.statusCode === 404 && error.code === 'PLAN_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_NOT_FOUND', 'Plan not found')
      );
    }

    if (error.statusCode === 404 && error.code === 'FEATURE_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('FEATURE_NOT_FOUND', 'Feature not found')
      );
    }

    // Handle invalid UUID
    if (error.message && (error.message.includes('Invalid plan ID format') || error.message.includes('Invalid feature ID format'))) {
      return reply.code(400).send(
        errorResponse('INVALID_ID', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to add feature to plan')
    );
  }
}

/**
 * DELETE /api/v1/admin/plans/:id/features/:featureId
 * Remove feature from plan
 */
export async function removePlanFeatureHandler(req, reply) {
  try {
    const { id, featureId } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const result = await plansService.removePlanFeature(adminId, id, featureId, context);

    return reply.code(200).send(
      successResponse({ planFeature: result }, 'Feature removed from plan successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to remove feature from plan');

    // Handle not found
    if (error.statusCode === 404 && error.code === 'PLAN_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_NOT_FOUND', 'Plan not found')
      );
    }

    if (error.statusCode === 404 && error.code === 'PLAN_FEATURE_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_FEATURE_NOT_FOUND', 'Plan feature not found')
      );
    }

    // Handle invalid UUID
    if (error.message && (error.message.includes('Invalid plan ID format') || error.message.includes('Invalid feature ID format'))) {
      return reply.code(400).send(
        errorResponse('INVALID_ID', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to remove feature from plan')
    );
  }
}

/**
 * GET /api/v1/admin/plans/:id/limits
 * Get plan limits
 */
export async function getPlanLimitsHandler(req, reply) {
  try {
    const { id } = req.params;
    const limits = await plansService.getPlanLimits(id);

    return reply.code(200).send(
      successResponse({ limits }, 'Plan limits retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get plan limits');

    // Handle not found
    if (error.statusCode === 404 || error.code === 'PLAN_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_NOT_FOUND', 'Plan not found')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid plan ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_PLAN_ID', 'Invalid plan ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve plan limits')
    );
  }
}

/**
 * POST /api/v1/admin/plans/:id/limits
 * Create plan limit
 */
export async function createPlanLimitHandler(req, reply) {
  try {
    const { id } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const limit = await plansService.createPlanLimit(adminId, id, req.body, context);

    return reply.code(201).send(
      successResponse({ limit }, 'Plan limit created successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to create plan limit');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      const issues = error.issues || error.errors || [];
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Validation failed')
      );
    }

    // Handle not found
    if (error.statusCode === 404 || error.code === 'PLAN_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_NOT_FOUND', 'Plan not found')
      );
    }

    // Handle unique constraint (duplicate code)
    if (error.code === 'P2002') {
      return reply.code(409).send(
        errorResponse('DUPLICATE_LIMIT_CODE', 'A limit with this code already exists for this plan')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid plan ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_PLAN_ID', 'Invalid plan ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to create plan limit')
    );
  }
}

/**
 * PATCH /api/v1/admin/plans/:id/limits/:limitId
 * Update plan limit
 */
export async function updatePlanLimitHandler(req, reply) {
  try {
    const { limitId } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const limit = await plansService.updatePlanLimit(adminId, limitId, req.body, context);

    return reply.code(200).send(
      successResponse({ limit }, 'Plan limit updated successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to update plan limit');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      const issues = error.issues || error.errors || [];
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Validation failed')
      );
    }

    // Handle not found
    if (error.statusCode === 404 || error.code === 'PLAN_LIMIT_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_LIMIT_NOT_FOUND', 'Plan limit not found')
      );
    }

    // Handle unique constraint (duplicate code)
    if (error.code === 'P2002') {
      return reply.code(409).send(
        errorResponse('DUPLICATE_LIMIT_CODE', 'A limit with this code already exists for this plan')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid limit ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_LIMIT_ID', 'Invalid limit ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to update plan limit')
    );
  }
}

/**
 * DELETE /api/v1/admin/plans/:id/limits/:limitId
 * Delete plan limit
 */
export async function deletePlanLimitHandler(req, reply) {
  try {
    const { limitId } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const result = await plansService.deletePlanLimit(adminId, limitId, context);

    return reply.code(200).send(
      successResponse({ limit: result }, 'Plan limit deleted successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to delete plan limit');

    // Handle not found
    if (error.statusCode === 404 || error.code === 'PLAN_LIMIT_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_LIMIT_NOT_FOUND', 'Plan limit not found')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid limit ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_LIMIT_ID', 'Invalid limit ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to delete plan limit')
    );
  }
}
