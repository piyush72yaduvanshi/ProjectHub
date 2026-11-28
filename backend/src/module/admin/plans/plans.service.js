/**
 * Plans Service
 * Business logic for plan management
 */

import * as plansRepository from './plans.repository.js';
import { createAuditLog } from '../auth/auth.repository.js';
import {
  createPlanSchema,
  updatePlanSchema,
  changePlanStatusSchema,
  addPlanFeatureSchema,
  createPlanLimitSchema,
  updatePlanLimitSchema,
} from '../../../validators/admin.validator.js';

// Valid PlanStatus enum values from Prisma schema
const VALID_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'];

// Valid sort fields (allowlist)
const VALID_SORT_FIELDS = ['createdAt', 'name', 'status', 'priceMonthly'];

// Status transition rules
const STATUS_TRANSITIONS = {
  DRAFT: ['ACTIVE', 'ARCHIVED'],
  ACTIVE: ['ARCHIVED'],
  ARCHIVED: [],
};

/**
 * UUID validation regex
 */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Get list of plans with pagination, search, filter, and sorting
 * @param {Object} query
 * @returns {Promise<Object>}
 */
export async function listPlans(query) {
  // Parse and validate pagination
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));

  // Parse and validate search
  const search = query.search ? String(query.search).trim() : null;

  // Parse and validate status filter
  let status = null;
  if (query.status) {
    const statusUpper = String(query.status).toUpperCase();
    if (VALID_STATUSES.includes(statusUpper)) {
      status = statusUpper;
    } else {
      throw new Error(`Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`);
    }
  }

  // Parse and validate sorting
  let sortBy = query.sortBy ? String(query.sortBy).toLowerCase() : 'createdAt';
  let sortOrder = query.sortOrder ? String(query.sortOrder).toLowerCase() : 'desc';

  // Validate sortBy against allowlist
  if (!VALID_SORT_FIELDS.includes(sortBy)) {
    sortBy = 'createdAt'; // Default to safe field
  }

  // Validate sortOrder
  if (!['asc', 'desc'].includes(sortOrder)) {
    sortOrder = 'desc'; // Default to descending
  }

  // Get plans from repository
  const { plans, total } = await plansRepository.getPlans({
    page,
    limit,
    search,
    status,
    sortBy,
    sortOrder,
  });

  // Calculate pagination metadata
  const totalPages = Math.ceil(total / limit);

  return {
    plans,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

/**
 * Get plan details by ID
 * @param {string} planId
 * @returns {Promise<Object>}
 */
export async function getPlanDetails(planId) {
  // Validate UUID format
  if (!UUID_REGEX.test(planId)) {
    throw new Error('Invalid plan ID format');
  }

  // Get plan from repository
  const plan = await plansRepository.getPlanByIdWithDetails(planId);

  if (!plan) {
    const error = new Error('Plan not found');
    error.statusCode = 404;
    error.code = 'PLAN_NOT_FOUND';
    throw error;
  }

  return plan;
}

/**
 * Create a new plan
 * @param {string} adminId - Admin UUID
 * @param {Object} data - Plan data
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Created plan
 */
export async function createPlan(adminId, data, context) {
  // Validate input with Zod
  const validatedData = createPlanSchema.parse(data);

  // Generate unique slug
  const slug = await plansRepository.generateUniquePlanSlug(validatedData.name);

  // Create plan
  const plan = await plansRepository.createPlan({
    ...validatedData,
    slug,
  });

  // Create audit log
  await createAuditLog({
    adminId,
    action: 'PLAN_CREATED',
    entityType: 'Plan',
    entityId: plan.id,
    newValues: {
      name: plan.name,
      code: plan.code,
      status: plan.status,
      priceMonthly: plan.priceMonthly.toString(),
      priceYearly: plan.priceYearly.toString(),
    },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return plan;
}

/**
 * Update plan details
 * @param {string} adminId - Admin UUID
 * @param {string} planId - Plan UUID
 * @param {Object} data - Update data
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated plan
 */
export async function updatePlan(adminId, planId, data, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(planId)) {
    throw new Error('Invalid plan ID format');
  }

  // Validate input with Zod
  const validatedData = updatePlanSchema.parse(data);

  // Check if plan exists
  const existing = await plansRepository.getPlanById(planId);
  if (!existing) {
    const error = new Error('Plan not found');
    error.statusCode = 404;
    error.code = 'PLAN_NOT_FOUND';
    throw error;
  }

  // Prepare update data (only include provided fields)
  const updateData = {};
  Object.keys(validatedData).forEach((key) => {
    if (validatedData[key] !== undefined) {
      updateData[key] = validatedData[key];
    }
  });

  // Update plan
  const plan = await plansRepository.updatePlanById(planId, updateData);

  // Create audit log
  await createAuditLog({
    adminId,
    action: 'PLAN_UPDATED',
    entityType: 'Plan',
    entityId: plan.id,
    oldValues: {
      name: existing.name,
      code: existing.code,
      priceMonthly: existing.priceMonthly.toString(),
      priceYearly: existing.priceYearly.toString(),
    },
    newValues: updateData,
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return plan;
}

/**
 * Change plan status
 * @param {string} adminId - Admin UUID
 * @param {string} planId - Plan UUID
 * @param {string} status - New status
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated plan
 */
export async function changePlanStatus(adminId, planId, status, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(planId)) {
    throw new Error('Invalid plan ID format');
  }

  // Validate status with Zod
  const { status: validatedStatus } = changePlanStatusSchema.parse({ status });

  // Check if plan exists
  const existing = await plansRepository.getPlanById(planId);
  if (!existing) {
    const error = new Error('Plan not found');
    error.statusCode = 404;
    error.code = 'PLAN_NOT_FOUND';
    throw error;
  }

  // Validate status transition
  const allowedTransitions = STATUS_TRANSITIONS[existing.status] || [];
  if (!allowedTransitions.includes(validatedStatus)) {
    const error = new Error(
      `Invalid status transition from ${existing.status} to ${validatedStatus}. Allowed: ${allowedTransitions.join(', ') || 'none'}`
    );
    error.statusCode = 400;
    error.code = 'INVALID_STATUS_TRANSITION';
    throw error;
  }

  // Update status
  const result = await plansRepository.updatePlanStatus(planId, validatedStatus);

  // Create audit log
  await createAuditLog({
    adminId,
    action: 'PLAN_STATUS_CHANGED',
    entityType: 'Plan',
    entityId: planId,
    oldValues: { status: result.oldStatus },
    newValues: { status: result.status },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return result;
}

/**
 * Delete plan
 * @param {string} adminId - Admin UUID
 * @param {string} planId - Plan UUID
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Deleted plan
 */
export async function deletePlan(adminId, planId, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(planId)) {
    throw new Error('Invalid plan ID format');
  }

  // Check if plan exists
  const existing = await plansRepository.getPlanById(planId);
  if (!existing) {
    const error = new Error('Plan not found');
    error.statusCode = 404;
    error.code = 'PLAN_NOT_FOUND';
    throw error;
  }

  // Check for active subscriptions
  const activeSubscriptionCount = await plansRepository.checkActivePlanSubscriptions(planId);
  if (activeSubscriptionCount > 0) {
    const error = new Error(
      `Cannot delete plan with ${activeSubscriptionCount} active subscription(s)`
    );
    error.statusCode = 409;
    error.code = 'PLAN_HAS_ACTIVE_SUBSCRIPTIONS';
    throw error;
  }

  // Delete plan
  const deletedPlan = await plansRepository.deletePlanById(planId);

  // Create audit log
  await createAuditLog({
    adminId,
    action: 'PLAN_DELETED',
    entityType: 'Plan',
    entityId: planId,
    oldValues: {
      name: existing.name,
      code: existing.code,
    },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return deletedPlan;
}

/**
 * Add feature to plan
 * @param {string} adminId - Admin UUID
 * @param {string} planId - Plan UUID
 * @param {string} featureId - Feature UUID
 * @param {Object} value - Feature value
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Created plan feature
 */
export async function addPlanFeature(adminId, planId, featureId, value, context) {
  // Validate UUIDs
  if (!UUID_REGEX.test(planId)) {
    throw new Error('Invalid plan ID format');
  }
  if (!UUID_REGEX.test(featureId)) {
    throw new Error('Invalid feature ID format');
  }

  // Check if plan exists
  const plan = await plansRepository.getPlanById(planId);
  if (!plan) {
    const error = new Error('Plan not found');
    error.statusCode = 404;
    error.code = 'PLAN_NOT_FOUND';
    throw error;
  }

  // Check if feature exists
  const feature = await plansRepository.findFeatureById(featureId);
  if (!feature) {
    const error = new Error('Feature not found');
    error.statusCode = 404;
    error.code = 'FEATURE_NOT_FOUND';
    throw error;
  }

  // Add feature to plan
  const planFeature = await plansRepository.addFeatureToPlan(planId, featureId, value);

  // Create audit log
  await createAuditLog({
    adminId,
    action: 'PLAN_FEATURE_ADDED',
    entityType: 'PlanFeature',
    entityId: planId,
    newValues: {
      planId,
      featureId,
      featureName: feature.name,
      value,
    },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return planFeature;
}

/**
 * Remove feature from plan
 * @param {string} adminId - Admin UUID
 * @param {string} planId - Plan UUID
 * @param {string} featureId - Feature UUID
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Deleted plan feature
 */
export async function removePlanFeature(adminId, planId, featureId, context) {
  // Validate UUIDs
  if (!UUID_REGEX.test(planId)) {
    throw new Error('Invalid plan ID format');
  }
  if (!UUID_REGEX.test(featureId)) {
    throw new Error('Invalid feature ID format');
  }

  // Check if plan exists
  const plan = await plansRepository.getPlanById(planId);
  if (!plan) {
    const error = new Error('Plan not found');
    error.statusCode = 404;
    error.code = 'PLAN_NOT_FOUND';
    throw error;
  }

  // Remove feature from plan
  try {
    const result = await plansRepository.removeFeatureFromPlan(planId, featureId);

    // Create audit log
    await createAuditLog({
      adminId,
      action: 'PLAN_FEATURE_REMOVED',
      entityType: 'PlanFeature',
      entityId: planId,
      oldValues: {
        planId,
        featureId,
      },
      ipAddress: context.ipAddress || null,
      userAgent: context.userAgent || null,
    });

    return result;
  } catch (error) {
    if (error.code === 'P2025') {
      const notFoundError = new Error('Plan feature not found');
      notFoundError.statusCode = 404;
      notFoundError.code = 'PLAN_FEATURE_NOT_FOUND';
      throw notFoundError;
    }
    throw error;
  }
}

/**
 * Get plan limits
 * @param {string} planId - Plan UUID
 * @returns {Promise<Array>} Array of plan limits
 */
export async function getPlanLimits(planId) {
  // Validate UUID format
  if (!UUID_REGEX.test(planId)) {
    throw new Error('Invalid plan ID format');
  }

  // Check if plan exists
  const plan = await plansRepository.getPlanById(planId);
  if (!plan) {
    const error = new Error('Plan not found');
    error.statusCode = 404;
    error.code = 'PLAN_NOT_FOUND';
    throw error;
  }

  // Get limits
  const limits = await plansRepository.getPlanLimits(planId);

  return limits;
}

/**
 * Create plan limit
 * @param {string} adminId - Admin UUID
 * @param {string} planId - Plan UUID
 * @param {Object} data - Limit data
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Created plan limit
 */
export async function createPlanLimit(adminId, planId, data, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(planId)) {
    throw new Error('Invalid plan ID format');
  }

  // Validate input with Zod
  const validatedData = createPlanLimitSchema.parse(data);

  // Check if plan exists
  const plan = await plansRepository.getPlanById(planId);
  if (!plan) {
    const error = new Error('Plan not found');
    error.statusCode = 404;
    error.code = 'PLAN_NOT_FOUND';
    throw error;
  }

  // Create limit
  const limit = await plansRepository.createPlanLimit(planId, validatedData);

  // Create audit log
  await createAuditLog({
    adminId,
    action: 'PLAN_LIMIT_CREATED',
    entityType: 'PlanLimit',
    entityId: limit.id,
    newValues: {
      planId,
      code: limit.code,
      name: limit.name,
      type: limit.type,
      limitValue: limit.limitValue.toString(),
    },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return {
    ...limit,
    limitValue: Number(limit.limitValue),
  };
}

/**
 * Update plan limit
 * @param {string} adminId - Admin UUID
 * @param {string} limitId - Limit UUID
 * @param {Object} data - Update data
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated plan limit
 */
export async function updatePlanLimit(adminId, limitId, data, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(limitId)) {
    throw new Error('Invalid limit ID format');
  }

  // Validate input with Zod
  const validatedData = updatePlanLimitSchema.parse(data);

  // Prepare update data (only include provided fields)
  const updateData = {};
  Object.keys(validatedData).forEach((key) => {
    if (validatedData[key] !== undefined) {
      updateData[key] = validatedData[key];
    }
  });

  // Update limit
  try {
    const limit = await plansRepository.updatePlanLimit(limitId, updateData);

    // Create audit log
    await createAuditLog({
      adminId,
      action: 'PLAN_LIMIT_UPDATED',
      entityType: 'PlanLimit',
      entityId: limitId,
      newValues: updateData,
      ipAddress: context.ipAddress || null,
      userAgent: context.userAgent || null,
    });

    return limit;
  } catch (error) {
    if (error.code === 'P2025') {
      const notFoundError = new Error('Plan limit not found');
      notFoundError.statusCode = 404;
      notFoundError.code = 'PLAN_LIMIT_NOT_FOUND';
      throw notFoundError;
    }
    throw error;
  }
}

/**
 * Delete plan limit
 * @param {string} adminId - Admin UUID
 * @param {string} limitId - Limit UUID
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Deleted plan limit
 */
export async function deletePlanLimit(adminId, limitId, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(limitId)) {
    throw new Error('Invalid limit ID format');
  }

  // Delete limit
  try {
    const deletedLimit = await plansRepository.deletePlanLimit(limitId);

    // Create audit log
    await createAuditLog({
      adminId,
      action: 'PLAN_LIMIT_DELETED',
      entityType: 'PlanLimit',
      entityId: limitId,
      oldValues: {
        code: deletedLimit.code,
        name: deletedLimit.name,
      },
      ipAddress: context.ipAddress || null,
      userAgent: context.userAgent || null,
    });

    return deletedLimit;
  } catch (error) {
    if (error.code === 'P2025') {
      const notFoundError = new Error('Plan limit not found');
      notFoundError.statusCode = 404;
      notFoundError.code = 'PLAN_LIMIT_NOT_FOUND';
      throw notFoundError;
    }
    throw error;
  }
}
