/**
 * Plans Repository
 * Database queries for plan management
 */

import { prisma } from '../../../config/prisma.js';

/**
 * Generate unique slug from plan name
 * @param {string} name - Plan name
 * @returns {Promise<string>} Unique slug
 */
export async function generateUniquePlanSlug(name) {
  let slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');

  // Check if slug exists, if so append number
  let uniqueSlug = slug;
  let counter = 1;

  while (await prisma.plan.findFirst({ where: { slug: uniqueSlug } })) {
    uniqueSlug = `${slug}-${counter}`;
    counter++;
  }

  return uniqueSlug;
}

/**
 * Get plans with pagination, search, filter, and sorting
 * @param {Object} options
 * @returns {Promise<Object>}
 */
export async function getPlans({ page, limit, search, status, sortBy, sortOrder }) {
  const skip = (page - 1) * limit;

  // Build where clause
  const where = {};

  // Search filter (name, code)
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { code: { contains: search, mode: 'insensitive' } },
    ];
  }

  // Status filter
  if (status) {
    where.status = status;
  }

  // Build orderBy clause
  const orderBy = {};
  if (sortBy && sortOrder) {
    orderBy[sortBy] = sortOrder;
  }

  // Execute queries in parallel
  const [plans, total] = await Promise.all([
    prisma.plan.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      select: {
        id: true,
        name: true,
        code: true,
        slug: true,
        description: true,
        priceMonthly: true,
        priceYearly: true,
        currency: true,
        trialDays: true,
        status: true,
        isPublic: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.plan.count({ where }),
  ]);

  return {
    plans,
    total,
  };
}

/**
 * Get plan by ID with features and limits
 * @param {string} planId - Plan UUID
 * @returns {Promise<Object|null>}
 */
export async function getPlanById(planId) {
  return await prisma.plan.findUnique({
    where: { id: planId },
    select: {
      id: true,
      name: true,
      code: true,
      slug: true,
      description: true,
      priceMonthly: true,
      priceYearly: true,
      currency: true,
      trialDays: true,
      status: true,
      isPublic: true,
      createdAt: true,
      updatedAt: true,
      features: {
        select: {
          featureId: true,
          value: true,
          feature: {
            select: {
              id: true,
              code: true,
              name: true,
              description: true,
              type: true,
            },
          },
        },
      },
      limits: {
        select: {
          id: true,
          code: true,
          name: true,
          type: true,
          limitValue: true,
          resetPeriod: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });
}

/**
 * Get plan by ID with details including subscription count
 * @param {string} planId - Plan UUID
 * @returns {Promise<Object|null>}
 */
export async function getPlanByIdWithDetails(planId) {
  const plan = await prisma.plan.findUnique({
    where: { id: planId },
    select: {
      id: true,
      name: true,
      code: true,
      slug: true,
      description: true,
      priceMonthly: true,
      priceYearly: true,
      currency: true,
      trialDays: true,
      status: true,
      isPublic: true,
      createdAt: true,
      updatedAt: true,
      features: {
        select: {
          featureId: true,
          value: true,
          feature: {
            select: {
              id: true,
              code: true,
              name: true,
              description: true,
              type: true,
            },
          },
        },
      },
      limits: {
        select: {
          id: true,
          code: true,
          name: true,
          type: true,
          limitValue: true,
          resetPeriod: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      _count: {
        select: {
          subscriptions: true,
        },
      },
    },
  });

  if (!plan) {
    return null;
  }

  // Restructure response
  const { _count, ...planData } = plan;

  return {
    ...planData,
    subscriptionCount: _count.subscriptions,
  };
}

/**
 * Create a new plan
 * @param {Object} data - Plan data
 * @returns {Promise<Object>} Created plan
 */
export async function createPlan(data) {
  return await prisma.plan.create({
    data: {
      name: data.name,
      code: data.code,
      slug: data.slug,
      description: data.description || null,
      priceMonthly: data.priceMonthly,
      priceYearly: data.priceYearly,
      currency: data.currency || 'INR',
      trialDays: data.trialDays || 0,
      isPublic: data.isPublic !== undefined ? data.isPublic : true,
      status: 'DRAFT',
    },
    select: {
      id: true,
      name: true,
      code: true,
      slug: true,
      description: true,
      priceMonthly: true,
      priceYearly: true,
      currency: true,
      trialDays: true,
      status: true,
      isPublic: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Update plan by ID
 * @param {string} planId - Plan UUID
 * @param {Object} data - Update data
 * @returns {Promise<Object>} Updated plan
 */
export async function updatePlanById(planId, data) {
  return await prisma.plan.update({
    where: { id: planId },
    data: {
      name: data.name,
      code: data.code,
      description: data.description,
      priceMonthly: data.priceMonthly,
      priceYearly: data.priceYearly,
      currency: data.currency,
      trialDays: data.trialDays,
      isPublic: data.isPublic,
    },
    select: {
      id: true,
      name: true,
      code: true,
      slug: true,
      description: true,
      priceMonthly: true,
      priceYearly: true,
      currency: true,
      trialDays: true,
      status: true,
      isPublic: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Update plan status
 * @param {string} planId - Plan UUID
 * @param {string} status - New status
 * @returns {Promise<Object>} Updated plan with old and new status
 */
export async function updatePlanStatus(planId, status) {
  // Get current status first
  const current = await prisma.plan.findUnique({
    where: { id: planId },
    select: { status: true },
  });

  if (!current) {
    return null;
  }

  const updated = await prisma.plan.update({
    where: { id: planId },
    data: { status },
    select: {
      id: true,
      name: true,
      code: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return {
    ...updated,
    oldStatus: current.status,
  };
}

/**
 * Delete plan by ID
 * @param {string} planId - Plan UUID
 * @returns {Promise<Object>} Deleted plan
 */
export async function deletePlanById(planId) {
  return await prisma.plan.delete({
    where: { id: planId },
    select: {
      id: true,
      name: true,
      code: true,
    },
  });
}

/**
 * Check if plan has active subscriptions
 * @param {string} planId - Plan UUID
 * @returns {Promise<number>} Count of active subscriptions
 */
export async function checkActivePlanSubscriptions(planId) {
  return await prisma.subscription.count({
    where: {
      planId,
      status: {
        in: ['ACTIVE', 'TRIALING', 'PAST_DUE'],
      },
    },
  });
}

/**
 * Add feature to plan (upsert)
 * @param {string} planId - Plan UUID
 * @param {string} featureId - Feature UUID
 * @param {Object} value - Feature value configuration
 * @returns {Promise<Object>} Created/updated plan feature
 */
export async function addFeatureToPlan(planId, featureId, value) {
  return await prisma.planFeature.upsert({
    where: {
      planId_featureId: {
        planId,
        featureId,
      },
    },
    create: {
      planId,
      featureId,
      value,
    },
    update: {
      value,
    },
    select: {
      planId: true,
      featureId: true,
      value: true,
      feature: {
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          type: true,
        },
      },
    },
  });
}

/**
 * Remove feature from plan
 * @param {string} planId - Plan UUID
 * @param {string} featureId - Feature UUID
 * @returns {Promise<Object>} Deleted plan feature
 */
export async function removeFeatureFromPlan(planId, featureId) {
  return await prisma.planFeature.delete({
    where: {
      planId_featureId: {
        planId,
        featureId,
      },
    },
    select: {
      planId: true,
      featureId: true,
    },
  });
}

/**
 * Get plan limits
 * @param {string} planId - Plan UUID
 * @returns {Promise<Array>} Array of plan limits
 */
export async function getPlanLimits(planId) {
  return await prisma.planLimit.findMany({
    where: { planId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      limitValue: true,
      resetPeriod: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Create plan limit
 * @param {string} planId - Plan UUID
 * @param {Object} data - Limit data
 * @returns {Promise<Object>} Created plan limit
 */
export async function createPlanLimit(planId, data) {
  return await prisma.planLimit.create({
    data: {
      planId,
      code: data.code,
      name: data.name,
      type: data.type,
      limitValue: data.limitValue,
      resetPeriod: data.resetPeriod || null,
    },
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      limitValue: true,
      resetPeriod: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Update plan limit
 * @param {string} limitId - Limit UUID
 * @param {Object} data - Update data
 * @returns {Promise<Object>} Updated plan limit
 */
export async function updatePlanLimit(limitId, data) {
  return await prisma.planLimit.update({
    where: { id: limitId },
    data: {
      code: data.code,
      name: data.name,
      type: data.type,
      limitValue: data.limitValue,
      resetPeriod: data.resetPeriod,
    },
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      limitValue: true,
      resetPeriod: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Delete plan limit
 * @param {string} limitId - Limit UUID
 * @returns {Promise<Object>} Deleted plan limit
 */
export async function deletePlanLimit(limitId) {
  return await prisma.planLimit.delete({
    where: { id: limitId },
    select: {
      id: true,
      code: true,
      name: true,
    },
  });
}

/**
 * Check if feature exists
 * @param {string} featureId - Feature UUID
 * @returns {Promise<Object|null>} Feature or null
 */
export async function findFeatureById(featureId) {
  return await prisma.feature.findUnique({
    where: { id: featureId },
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      isActive: true,
    },
  });
}
