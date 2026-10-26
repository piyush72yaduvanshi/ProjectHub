/**
 * Subscriptions Service
 * Business logic for subscription management
 */

import * as subscriptionsRepository from './subscriptions.repository.js';
import {
  createSubscriptionSchema,
  updateSubscriptionSchema,
  changeSubscriptionPlanSchema,
  changeSubscriptionStatusSchema,
} from '../../../validators/admin.validator.js';

// Valid SubscriptionStatus enum values from Prisma schema
const VALID_STATUSES = ['TRIALING', 'PAST_DUE', 'PAUSED', 'ACTIVE', 'CANCELLED', 'EXPIRED'];

// Valid sort fields (allowlist)
const VALID_SORT_FIELDS = ['createdAt', 'status', 'currentPeriodEnd'];

// Valid billing intervals
const VALID_BILLING_INTERVALS = ['MONTHLY', 'ANNUAL'];

// Status transition rules for subscription lifecycle
const STATUS_TRANSITIONS = {
  TRIALING: ['ACTIVE', 'EXPIRED', 'CANCELLED'],
  ACTIVE: ['PAST_DUE', 'PAUSED', 'CANCELLED'],
  PAST_DUE: ['ACTIVE', 'CANCELLED', 'EXPIRED'],
  PAUSED: ['ACTIVE', 'CANCELLED'],
  CANCELLED: [],
  EXPIRED: [],
};

// Event type mapping for status changes
const STATUS_EVENT_MAPPING = {
  ACTIVE: 'ACTIVATED',
  CANCELLED: 'CANCELLED',
  PAUSED: 'PAUSED',
  EXPIRED: 'EXPIRED',
  PAST_DUE: 'PAYMENT_FAILED',
};

// UUID validation regex
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Get list of subscriptions with pagination, search, filter, and sorting
 * @param {Object} query
 * @returns {Promise<Object>}
 */
export async function listSubscriptions(query) {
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

  // Parse and validate planId filter
  let planId = null;
  if (query.planId) {
    if (!UUID_REGEX.test(query.planId)) {
      throw new Error('Invalid planId format');
    }
    planId = query.planId;
  }

  // Parse and validate companyId filter
  let companyId = null;
  if (query.companyId) {
    if (!UUID_REGEX.test(query.companyId)) {
      throw new Error('Invalid companyId format');
    }
    companyId = query.companyId;
  }

  // Parse and validate billingInterval filter
  let billingInterval = null;
  if (query.billingInterval) {
    const intervalUpper = String(query.billingInterval).toUpperCase();
    if (VALID_BILLING_INTERVALS.includes(intervalUpper)) {
      billingInterval = intervalUpper;
    } else {
      throw new Error(`Invalid billing interval. Must be one of: ${VALID_BILLING_INTERVALS.join(', ')}`);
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

  // Get subscriptions from repository
  const { subscriptions, total } = await subscriptionsRepository.getSubscriptions({
    page,
    limit,
    search,
    status,
    planId,
    companyId,
    billingInterval,
    sortBy,
    sortOrder,
  });

  // Calculate pagination metadata
  const totalPages = Math.ceil(total / limit);

  return {
    subscriptions,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

/**
 * Get subscription details by ID
 * @param {string} subscriptionId
 * @returns {Promise<Object>}
 */
export async function getSubscriptionDetails(subscriptionId) {
  // Validate UUID format
  if (!UUID_REGEX.test(subscriptionId)) {
    throw new Error('Invalid subscription ID format');
  }

  // Get subscription from repository
  const subscription = await subscriptionsRepository.getSubscriptionById(subscriptionId);

  if (!subscription) {
    const error = new Error('Subscription not found');
    error.statusCode = 404;
    error.code = 'SUBSCRIPTION_NOT_FOUND';
    throw error;
  }

  return subscription;
}

/**
 * Create a new subscription
 * @param {string} adminId - Admin UUID
 * @param {Object} data - Subscription data
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Created subscription
 */
export async function createSubscription(adminId, data, context) {
  // Validate input with Zod
  const validatedData = createSubscriptionSchema.parse(data);

  // Check if company exists
  const company = await subscriptionsRepository.findCompanyById(validatedData.companyId);
  if (!company) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    error.code = 'COMPANY_NOT_FOUND';
    throw error;
  }

  // Check if company already has an active subscription
  const existingSubscription = await subscriptionsRepository.findActiveSubscriptionByCompanyId(validatedData.companyId);
  if (existingSubscription) {
    const error = new Error('Company already has an active subscription');
    error.statusCode = 409;
    error.code = 'COMPANY_HAS_ACTIVE_SUBSCRIPTION';
    throw error;
  }

  // Check if plan exists and is active
  const plan = await subscriptionsRepository.findPlanById(validatedData.planId);
  if (!plan) {
    const error = new Error('Plan not found');
    error.statusCode = 404;
    error.code = 'PLAN_NOT_FOUND';
    throw error;
  }

  if (plan.status !== 'ACTIVE') {
    const error = new Error('Plan is not active');
    error.statusCode = 400;
    error.code = 'PLAN_NOT_ACTIVE';
    throw error;
  }

  // Calculate dates
  const now = new Date();
  const currentPeriodStart = now;
  let currentPeriodEnd = new Date(now);
  let trialStart = null;
  let trialEnd = null;
  let status = 'ACTIVE';
  let eventType = 'CREATED';

  // Calculate trial period if plan has trial days
  if (plan.trialDays > 0) {
    trialStart = now;
    trialEnd = new Date(now);
    trialEnd.setDate(trialEnd.getDate() + plan.trialDays);
    status = 'TRIALING';
    eventType = 'TRIAL_STARTED';
  }

  // Calculate billing period end using calendar-based arithmetic
  if (validatedData.billingInterval === 'MONTHLY') {
    currentPeriodEnd.setMonth(currentPeriodEnd.getMonth() + 1);
  } else if (validatedData.billingInterval === 'ANNUAL') {
    currentPeriodEnd.setFullYear(currentPeriodEnd.getFullYear() + 1);
  }

  // Prepare subscription data
  const subscriptionData = {
    companyId: validatedData.companyId,
    planId: validatedData.planId,
    status,
    billingInterval: validatedData.billingInterval,
    currentPeriodStart,
    currentPeriodEnd,
    trialStart,
    trialEnd,
    provider: validatedData.provider || null,
    providerCustomerId: validatedData.providerCustomerId || null,
    providerSubscriptionId: validatedData.providerSubscriptionId || null,
    cancelAtPeriodEnd: false,
  };

  // Prepare event data
  const eventData = {
    eventType,
    metadata: {
      billingInterval: validatedData.billingInterval,
      planName: plan.name,
      trialDays: plan.trialDays,
    },
  };

  // Prepare audit log data
  const auditData = {
    adminId,
    action: 'SUBSCRIPTION_CREATED',
    entityType: 'Subscription',
    newValues: {
      companyId: validatedData.companyId,
      planId: validatedData.planId,
      status,
      billingInterval: validatedData.billingInterval,
    },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  };

  // Create subscription with event and audit log in transaction
  try {
    const subscription = await subscriptionsRepository.createSubscription(subscriptionData, eventData, auditData);
    return subscription;
  } catch (error) {
    // Handle unique constraint violation for active subscriptions
    if (error.code === 'P2002' && error.meta?.target?.includes('unique_active_subscription_per_company')) {
      const conflictError = new Error('Company already has an active subscription');
      conflictError.statusCode = 409;
      conflictError.code = 'COMPANY_HAS_ACTIVE_SUBSCRIPTION';
      throw conflictError;
    }
    throw error;
  }
}

/**
 * Update subscription details
 * @param {string} adminId - Admin UUID
 * @param {string} subscriptionId - Subscription UUID
 * @param {Object} data - Update data
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated subscription
 */
export async function updateSubscription(adminId, subscriptionId, data, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(subscriptionId)) {
    throw new Error('Invalid subscription ID format');
  }

  // Validate input with Zod
  const validatedData = updateSubscriptionSchema.parse(data);

  // Check if subscription exists
  const existing = await subscriptionsRepository.getSubscriptionById(subscriptionId);
  if (!existing) {
    const error = new Error('Subscription not found');
    error.statusCode = 404;
    error.code = 'SUBSCRIPTION_NOT_FOUND';
    throw error;
  }

  // Prepare update data (only include provided fields)
  const updateData = {};
  const changedFields = {};
  Object.keys(validatedData).forEach((key) => {
    if (validatedData[key] !== undefined) {
      updateData[key] = validatedData[key];
      changedFields[key] = validatedData[key];
    }
  });

  // Prepare event data
  const eventData = {
    eventType: 'UPDATED',
    metadata: {
      updatedFields: Object.keys(changedFields),
      changes: changedFields,
    },
  };

  // Prepare audit log data
  const auditData = {
    adminId,
    action: 'SUBSCRIPTION_UPDATED',
    entityType: 'Subscription',
    newValues: updateData,
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  };

  // Update subscription with event and audit log in transaction
  const subscription = await subscriptionsRepository.updateSubscriptionById(subscriptionId, updateData, eventData, auditData);

  return subscription;
}

/**
 * Change subscription plan
 * @param {string} adminId - Admin UUID
 * @param {string} subscriptionId - Subscription UUID
 * @param {string} newPlanId - New plan UUID
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated subscription
 */
export async function changeSubscriptionPlan(adminId, subscriptionId, newPlanId, context) {
  // Validate UUIDs
  if (!UUID_REGEX.test(subscriptionId)) {
    throw new Error('Invalid subscription ID format');
  }
  if (!UUID_REGEX.test(newPlanId)) {
    throw new Error('Invalid plan ID format');
  }

  // Check if subscription exists
  const existing = await subscriptionsRepository.getSubscriptionById(subscriptionId);
  if (!existing) {
    const error = new Error('Subscription not found');
    error.statusCode = 404;
    error.code = 'SUBSCRIPTION_NOT_FOUND';
    throw error;
  }

  // Check if new plan exists and is active
  const newPlan = await subscriptionsRepository.findPlanById(newPlanId);
  if (!newPlan) {
    const error = new Error('Plan not found');
    error.statusCode = 404;
    error.code = 'PLAN_NOT_FOUND';
    throw error;
  }

  if (newPlan.status !== 'ACTIVE') {
    const error = new Error('Plan is not active');
    error.statusCode = 400;
    error.code = 'PLAN_NOT_ACTIVE';
    throw error;
  }

  // Get old plan for comparison
  const oldPlan = await subscriptionsRepository.findPlanById(existing.planId);
  
  if (!oldPlan) {
    const error = new Error('Current plan not found');
    error.statusCode = 404;
    error.code = 'CURRENT_PLAN_NOT_FOUND';
    throw error;
  }

  // Determine event type (UPGRADED or DOWNGRADED)
  let eventType = 'UPGRADED';
  if (existing.billingInterval === 'MONTHLY') {
    if (newPlan.priceMonthly < oldPlan.priceMonthly) {
      eventType = 'DOWNGRADED';
    }
  } else {
    if (newPlan.priceYearly < oldPlan.priceYearly) {
      eventType = 'DOWNGRADED';
    }
  }

  // Prepare event data
  const eventData = {
    eventType,
    previousPlanId: existing.planId,
    newPlanId: newPlanId,
    metadata: {
      previousPlanName: oldPlan.name,
      newPlanName: newPlan.name,
      billingInterval: existing.billingInterval,
    },
  };

  // Prepare audit log data
  const auditData = {
    adminId,
    action: 'SUBSCRIPTION_PLAN_CHANGED',
    entityType: 'Subscription',
    oldValues: { planId: existing.planId },
    newValues: { planId: newPlanId },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  };

  // Change plan with event and audit log in transaction
  const subscription = await subscriptionsRepository.changeSubscriptionPlan(subscriptionId, newPlanId, eventData, auditData);

  return subscription;
}

/**
 * Change subscription status
 * @param {string} adminId - Admin UUID
 * @param {string} subscriptionId - Subscription UUID
 * @param {string} status - New status
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated subscription
 */
export async function changeSubscriptionStatus(adminId, subscriptionId, status, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(subscriptionId)) {
    throw new Error('Invalid subscription ID format');
  }

  // Validate status with Zod
  const { status: validatedStatus } = changeSubscriptionStatusSchema.parse({ status });

  // Check if subscription exists
  const existing = await subscriptionsRepository.getSubscriptionById(subscriptionId);
  if (!existing) {
    const error = new Error('Subscription not found');
    error.statusCode = 404;
    error.code = 'SUBSCRIPTION_NOT_FOUND';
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

  // Prepare additional update data
  const updateData = {};
  if (validatedStatus === 'CANCELLED') {
    updateData.cancelledAt = new Date();
  }

  // Determine event type
  let eventType = STATUS_EVENT_MAPPING[validatedStatus] || 'ACTIVATED';
  if (validatedStatus === 'ACTIVE' && existing.status === 'PAUSED') {
    eventType = 'RESUMED';
  }

  // Prepare event data
  const eventData = {
    eventType,
    metadata: {
      previousStatus: existing.status,
      newStatus: validatedStatus,
    },
  };

  // Prepare audit log data
  const auditData = {
    adminId,
    action: 'SUBSCRIPTION_STATUS_CHANGED',
    entityType: 'Subscription',
    oldValues: { status: existing.status },
    newValues: { status: validatedStatus },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  };

  // Change status with event and audit log in transaction
  const subscription = await subscriptionsRepository.changeSubscriptionStatus(
    subscriptionId,
    validatedStatus,
    updateData,
    eventData,
    auditData
  );

  return subscription;
}

/**
 * Manually renew subscription
 * @param {string} adminId - Admin UUID
 * @param {string} subscriptionId - Subscription UUID
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Renewed subscription
 */
export async function renewSubscription(adminId, subscriptionId, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(subscriptionId)) {
    throw new Error('Invalid subscription ID format');
  }

  // Check if subscription exists
  const existing = await subscriptionsRepository.getSubscriptionById(subscriptionId);
  if (!existing) {
    const error = new Error('Subscription not found');
    error.statusCode = 404;
    error.code = 'SUBSCRIPTION_NOT_FOUND';
    throw error;
  }

  // Validate subscription can be renewed
  if (!['ACTIVE', 'PAST_DUE'].includes(existing.status)) {
    const error = new Error(`Cannot renew subscription with status ${existing.status}`);
    error.statusCode = 400;
    error.code = 'INVALID_SUBSCRIPTION_STATUS';
    throw error;
  }

  // Calculate new period using calendar-based arithmetic
  const oldPeriodStart = existing.currentPeriodStart;
  const oldPeriodEnd = existing.currentPeriodEnd;
  
  const newPeriodStart = new Date(existing.currentPeriodEnd);
  const newPeriodEnd = new Date(existing.currentPeriodEnd);

  if (existing.billingInterval === 'MONTHLY') {
    newPeriodEnd.setMonth(newPeriodEnd.getMonth() + 1);
  } else if (existing.billingInterval === 'ANNUAL') {
    newPeriodEnd.setFullYear(newPeriodEnd.getFullYear() + 1);
  }

  // Prepare renewal data
  const renewalData = {
    currentPeriodStart: newPeriodStart,
    currentPeriodEnd: newPeriodEnd,
    status: 'ACTIVE',
  };

  // Prepare event data
  const eventData = {
    eventType: 'RENEWED',
    metadata: {
      oldPeriodStart: oldPeriodStart.toISOString(),
      oldPeriodEnd: oldPeriodEnd.toISOString(),
      newPeriodStart: newPeriodStart.toISOString(),
      newPeriodEnd: newPeriodEnd.toISOString(),
      billingInterval: existing.billingInterval,
    },
  };

  // Prepare audit log data
  const auditData = {
    adminId,
    action: 'SUBSCRIPTION_RENEWED',
    entityType: 'Subscription',
    newValues: {
      currentPeriodStart: newPeriodStart.toISOString(),
      currentPeriodEnd: newPeriodEnd.toISOString(),
    },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  };

  // Renew subscription with event and audit log in transaction
  const subscription = await subscriptionsRepository.renewSubscription(subscriptionId, renewalData, eventData, auditData);

  return subscription;
}

/**
 * Get subscription event history
 * @param {string} subscriptionId - Subscription UUID
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getSubscriptionEvents(subscriptionId, query) {
  // Validate UUID format
  if (!UUID_REGEX.test(subscriptionId)) {
    throw new Error('Invalid subscription ID format');
  }

  // Check if subscription exists
  const existing = await subscriptionsRepository.getSubscriptionById(subscriptionId);
  if (!existing) {
    const error = new Error('Subscription not found');
    error.statusCode = 404;
    error.code = 'SUBSCRIPTION_NOT_FOUND';
    throw error;
  }

  // Parse and validate pagination
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 50));

  // Get events from repository
  const { events, total } = await subscriptionsRepository.getSubscriptionEvents(subscriptionId, page, limit);

  // Calculate pagination metadata
  const totalPages = Math.ceil(total / limit);

  return {
    events,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

/**
 * Get expiring subscriptions
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getExpiringSubscriptions(query) {
  // Parse and validate withinDays
  let withinDays = parseInt(query.withinDays) || 7;
  withinDays = Math.min(90, Math.max(1, withinDays)); // Clamp between 1 and 90

  // Parse and validate pagination
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));

  // Calculate date range
  const now = new Date();
  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + withinDays);

  // Get expiring subscriptions from repository
  const { subscriptions, total } = await subscriptionsRepository.getExpiringSubscriptions(now, endDate, page, limit);

  // Calculate pagination metadata
  const totalPages = Math.ceil(total / limit);

  return {
    subscriptions,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
    withinDays,
  };
}
