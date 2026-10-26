/**
 * Subscriptions Controller
 * HTTP request handlers for subscription management
 */

import * as subscriptionsService from './subscriptions.service.js';
import { successResponse, errorResponse } from '../../../utils/response.js';

/**
 * GET /api/v1/admin/subscriptions
 * List subscriptions with pagination, search, filter, and sorting
 */
export async function listSubscriptionsHandler(req, reply) {
  try {
    const result = await subscriptionsService.listSubscriptions(req.query);

    return reply.code(200).send(
      successResponse(result, 'Subscriptions retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to list subscriptions');

    // Check if it's a validation error
    if (error.message && (error.message.includes('Invalid status') || error.message.includes('Invalid planId') || error.message.includes('Invalid companyId') || error.message.includes('Invalid billing interval'))) {
      return reply.code(400).send(
        errorResponse('INVALID_FILTER', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve subscriptions')
    );
  }
}

/**
 * GET /api/v1/admin/subscriptions/:id
 * Get subscription details by ID
 */
export async function getSubscriptionDetailsHandler(req, reply) {
  try {
    const { id } = req.params;
    const subscription = await subscriptionsService.getSubscriptionDetails(id);

    return reply.code(200).send(
      successResponse({ subscription }, 'Subscription details retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get subscription details');

    // Handle specific errors
    if (error.statusCode === 404 || error.code === 'SUBSCRIPTION_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('SUBSCRIPTION_NOT_FOUND', 'Subscription not found')
      );
    }

    if (error.message && error.message.includes('Invalid subscription ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_SUBSCRIPTION_ID', 'Invalid subscription ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve subscription details')
    );
  }
}

/**
 * POST /api/v1/admin/subscriptions
 * Create a new subscription
 */
export async function createSubscriptionHandler(req, reply) {
  try {
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const subscription = await subscriptionsService.createSubscription(adminId, req.body, context);

    return reply.code(201).send(
      successResponse({ subscription }, 'Subscription created successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to create subscription');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', error.errors[0]?.message || 'Validation failed')
      );
    }

    // Handle not found errors
    if (error.statusCode === 404 && error.code === 'COMPANY_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('COMPANY_NOT_FOUND', 'Company not found')
      );
    }

    if (error.statusCode === 404 && error.code === 'PLAN_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_NOT_FOUND', 'Plan not found')
      );
    }

    // Handle business logic errors
    if (error.statusCode === 409 && error.code === 'COMPANY_HAS_ACTIVE_SUBSCRIPTION') {
      return reply.code(409).send(
        errorResponse('COMPANY_HAS_ACTIVE_SUBSCRIPTION', error.message)
      );
    }

    if (error.statusCode === 400 && error.code === 'PLAN_NOT_ACTIVE') {
      return reply.code(400).send(
        errorResponse('PLAN_NOT_ACTIVE', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to create subscription')
    );
  }
}

/**
 * PATCH /api/v1/admin/subscriptions/:id
 * Update subscription details
 */
export async function updateSubscriptionHandler(req, reply) {
  try {
    const { id } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const subscription = await subscriptionsService.updateSubscription(adminId, id, req.body, context);

    return reply.code(200).send(
      successResponse({ subscription }, 'Subscription updated successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to update subscription');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', error.errors[0]?.message || 'Validation failed')
      );
    }

    // Handle not found
    if (error.statusCode === 404 || error.code === 'SUBSCRIPTION_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('SUBSCRIPTION_NOT_FOUND', 'Subscription not found')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid subscription ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_SUBSCRIPTION_ID', 'Invalid subscription ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to update subscription')
    );
  }
}

/**
 * PATCH /api/v1/admin/subscriptions/:id/plan
 * Change subscription plan
 */
export async function changeSubscriptionPlanHandler(req, reply) {
  try {
    const { id } = req.params;
    const { newPlanId } = req.body;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const subscription = await subscriptionsService.changeSubscriptionPlan(adminId, id, newPlanId, context);

    return reply.code(200).send(
      successResponse({ subscription }, 'Subscription plan changed successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to change subscription plan');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', error.errors[0]?.message || 'Validation failed')
      );
    }

    // Handle not found
    if (error.statusCode === 404 && error.code === 'SUBSCRIPTION_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('SUBSCRIPTION_NOT_FOUND', 'Subscription not found')
      );
    }

    if (error.statusCode === 404 && error.code === 'PLAN_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('PLAN_NOT_FOUND', 'Plan not found')
      );
    }

    // Handle invalid plan status
    if (error.statusCode === 400 && error.code === 'PLAN_NOT_ACTIVE') {
      return reply.code(400).send(
        errorResponse('PLAN_NOT_ACTIVE', error.message)
      );
    }

    // Handle invalid UUID
    if (error.message && (error.message.includes('Invalid subscription ID format') || error.message.includes('Invalid plan ID format'))) {
      return reply.code(400).send(
        errorResponse('INVALID_ID', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to change subscription plan')
    );
  }
}

/**
 * PATCH /api/v1/admin/subscriptions/:id/status
 * Change subscription status
 */
export async function changeSubscriptionStatusHandler(req, reply) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const subscription = await subscriptionsService.changeSubscriptionStatus(adminId, id, status, context);

    return reply.code(200).send(
      successResponse({ subscription }, 'Subscription status changed successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to change subscription status');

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
    if (error.statusCode === 404 || error.code === 'SUBSCRIPTION_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('SUBSCRIPTION_NOT_FOUND', 'Subscription not found')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid subscription ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_SUBSCRIPTION_ID', 'Invalid subscription ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to change subscription status')
    );
  }
}

/**
 * POST /api/v1/admin/subscriptions/:id/renew
 * Manual subscription renewal
 */
export async function renewSubscriptionHandler(req, reply) {
  try {
    const { id } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const subscription = await subscriptionsService.renewSubscription(adminId, id, context);

    return reply.code(200).send(
      successResponse({ subscription }, 'Subscription renewed successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to renew subscription');

    // Handle not found
    if (error.statusCode === 404 || error.code === 'SUBSCRIPTION_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('SUBSCRIPTION_NOT_FOUND', 'Subscription not found')
      );
    }

    // Handle invalid status
    if (error.statusCode === 400 && error.code === 'INVALID_SUBSCRIPTION_STATUS') {
      return reply.code(400).send(
        errorResponse('INVALID_SUBSCRIPTION_STATUS', error.message)
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid subscription ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_SUBSCRIPTION_ID', 'Invalid subscription ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to renew subscription')
    );
  }
}

/**
 * GET /api/v1/admin/subscriptions/:id/events
 * Get subscription event history
 */
export async function getSubscriptionEventsHandler(req, reply) {
  try {
    const { id } = req.params;
    const result = await subscriptionsService.getSubscriptionEvents(id, req.query);

    return reply.code(200).send(
      successResponse(result, 'Subscription events retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get subscription events');

    // Handle not found
    if (error.statusCode === 404 || error.code === 'SUBSCRIPTION_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('SUBSCRIPTION_NOT_FOUND', 'Subscription not found')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid subscription ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_SUBSCRIPTION_ID', 'Invalid subscription ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve subscription events')
    );
  }
}

/**
 * GET /api/v1/admin/subscriptions/expiring
 * Get expiring subscriptions
 */
export async function getExpiringSubscriptionsHandler(req, reply) {
  try {
    const result = await subscriptionsService.getExpiringSubscriptions(req.query);

    return reply.code(200).send(
      successResponse(result, 'Expiring subscriptions retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get expiring subscriptions');

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve expiring subscriptions')
    );
  }
}
