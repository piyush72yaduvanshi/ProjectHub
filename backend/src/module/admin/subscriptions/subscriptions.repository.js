/**
 * Subscriptions Repository
 * Database queries for subscription management
 */

import { prisma } from '../../../config/prisma.js';

/**
 * Helper function to create audit log within transaction
 * @param {Object} tx - Prisma transaction client
 * @param {Object} auditData - Audit log data
 */
async function createAuditLogInTransaction(tx, auditData) {
  return await tx.auditLog.create({
    data: {
      adminId: auditData.adminId,
      action: auditData.action,
      entityType: auditData.entityType,
      entityId: auditData.entityId,
      oldValues: auditData.oldValues || null,
      newValues: auditData.newValues || null,
      ipAddress: auditData.ipAddress || null,
      userAgent: auditData.userAgent || null,
    },
  });
}

/**
 * Get subscriptions with pagination, search, filter, and sorting
 * @param {Object} options
 * @returns {Promise<Object>}
 */
export async function getSubscriptions({ page, limit, search, status, planId, companyId, billingInterval, sortBy, sortOrder }) {
  const skip = (page - 1) * limit;

  // Build where clause
  const where = {};

  // Search filter (by company name)
  if (search) {
    where.company = {
      name: { contains: search, mode: 'insensitive' },
    };
  }

  // Status filter
  if (status) {
    where.status = status;
  }

  // PlanId filter
  if (planId) {
    where.planId = planId;
  }

  // CompanyId filter
  if (companyId) {
    where.companyId = companyId;
  }

  // BillingInterval filter
  if (billingInterval) {
    where.billingInterval = billingInterval;
  }

  // Build orderBy clause
  const orderBy = {};
  if (sortBy && sortOrder) {
    orderBy[sortBy] = sortOrder;
  }

  // Execute queries in parallel
  const [subscriptions, total] = await Promise.all([
    prisma.subscription.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
          },
        },
        plan: {
          select: {
            id: true,
            name: true,
            code: true,
            priceMonthly: true,
            priceYearly: true,
            currency: true,
          },
        },
      },
    }),
    prisma.subscription.count({ where }),
  ]);

  return {
    subscriptions,
    total,
  };
}

/**
 * Get subscription by ID with full details
 * @param {string} subscriptionId - Subscription UUID
 * @returns {Promise<Object|null>}
 */
export async function getSubscriptionById(subscriptionId) {
  return await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: {
      company: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          status: true,
          createdAt: true,
        },
      },
      plan: {
        select: {
          id: true,
          name: true,
          code: true,
          description: true,
          priceMonthly: true,
          priceYearly: true,
          currency: true,
          trialDays: true,
          status: true,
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
            },
          },
        },
      },
      events: {
        take: 10,
        orderBy: {
          createdAt: 'desc',
        },
        select: {
          id: true,
          eventType: true,
          metadata: true,
          previousPlanId: true,
          newPlanId: true,
          providerEventId: true,
          createdAt: true,
        },
      },
    },
  });
}

/**
 * Check if company has an active subscription
 * @param {string} companyId - Company UUID
 * @returns {Promise<Object|null>}
 */
export async function findActiveSubscriptionByCompanyId(companyId) {
  return await prisma.subscription.findFirst({
    where: {
      companyId,
      status: {
        in: ['ACTIVE', 'TRIALING', 'PAST_DUE'],
      },
    },
  });
}

/**
 * Create subscription with event and audit log in transaction
 * @param {Object} subscriptionData - Subscription data
 * @param {Object} eventData - Event data
 * @param {Object} auditData - Audit log data
 * @returns {Promise<Object>}
 */
export async function createSubscription(subscriptionData, eventData, auditData) {
  return await prisma.$transaction(async (tx) => {
    // Create subscription
    const subscription = await tx.subscription.create({
      data: subscriptionData,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        plan: {
          select: {
            id: true,
            name: true,
            code: true,
            priceMonthly: true,
            priceYearly: true,
            currency: true,
          },
        },
      },
    });

    // Create event
    await tx.subscriptionEvent.create({
      data: {
        ...eventData,
        subscriptionId: subscription.id,
      },
    });

    // Create audit log
    await createAuditLogInTransaction(tx, {
      ...auditData,
      entityId: subscription.id,
    });

    return subscription;
  });
}

/**
 * Update subscription by ID with event and audit log in transaction
 * @param {string} subscriptionId - Subscription UUID
 * @param {Object} data - Update data
 * @param {Object} eventData - Event data
 * @param {Object} auditData - Audit log data
 * @returns {Promise<Object>}
 */
export async function updateSubscriptionById(subscriptionId, data, eventData, auditData) {
  return await prisma.$transaction(async (tx) => {
    // Update subscription
    const subscription = await tx.subscription.update({
      where: { id: subscriptionId },
      data,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        plan: {
          select: {
            id: true,
            name: true,
            code: true,
            priceMonthly: true,
            priceYearly: true,
            currency: true,
          },
        },
      },
    });

    // Create event
    await tx.subscriptionEvent.create({
      data: {
        ...eventData,
        subscriptionId: subscription.id,
      },
    });

    // Create audit log
    await createAuditLogInTransaction(tx, {
      ...auditData,
      entityId: subscription.id,
    });

    return subscription;
  });
}

/**
 * Change subscription plan with event and audit log in transaction
 * @param {string} subscriptionId - Subscription UUID
 * @param {string} newPlanId - New plan UUID
 * @param {Object} eventData - Event data
 * @param {Object} auditData - Audit log data
 * @returns {Promise<Object>}
 */
export async function changeSubscriptionPlan(subscriptionId, newPlanId, eventData, auditData) {
  return await prisma.$transaction(async (tx) => {
    // Update subscription
    const subscription = await tx.subscription.update({
      where: { id: subscriptionId },
      data: { planId: newPlanId },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        plan: {
          select: {
            id: true,
            name: true,
            code: true,
            priceMonthly: true,
            priceYearly: true,
            currency: true,
          },
        },
      },
    });

    // Create event
    await tx.subscriptionEvent.create({
      data: {
        ...eventData,
        subscriptionId: subscription.id,
      },
    });

    // Create audit log
    await createAuditLogInTransaction(tx, {
      ...auditData,
      entityId: subscription.id,
    });

    return subscription;
  });
}

/**
 * Change subscription status with event and audit log in transaction
 * @param {string} subscriptionId - Subscription UUID
 * @param {string} newStatus - New status
 * @param {Object} updateData - Additional update data (e.g., cancelledAt)
 * @param {Object} eventData - Event data
 * @param {Object} auditData - Audit log data
 * @returns {Promise<Object>}
 */
export async function changeSubscriptionStatus(subscriptionId, newStatus, updateData, eventData, auditData) {
  return await prisma.$transaction(async (tx) => {
    // Update subscription
    const subscription = await tx.subscription.update({
      where: { id: subscriptionId },
      data: {
        status: newStatus,
        ...updateData,
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        plan: {
          select: {
            id: true,
            name: true,
            code: true,
            priceMonthly: true,
            priceYearly: true,
            currency: true,
          },
        },
      },
    });

    // Create event
    await tx.subscriptionEvent.create({
      data: {
        ...eventData,
        subscriptionId: subscription.id,
      },
    });

    // Create audit log
    await createAuditLogInTransaction(tx, {
      ...auditData,
      entityId: subscription.id,
    });

    return subscription;
  });
}

/**
 * Renew subscription with event and audit log in transaction
 * @param {string} subscriptionId - Subscription UUID
 * @param {Object} renewalData - Renewal data (currentPeriodStart, currentPeriodEnd, status)
 * @param {Object} eventData - Event data
 * @param {Object} auditData - Audit log data
 * @returns {Promise<Object>}
 */
export async function renewSubscription(subscriptionId, renewalData, eventData, auditData) {
  return await prisma.$transaction(async (tx) => {
    // Update subscription
    const subscription = await tx.subscription.update({
      where: { id: subscriptionId },
      data: renewalData,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        plan: {
          select: {
            id: true,
            name: true,
            code: true,
            priceMonthly: true,
            priceYearly: true,
            currency: true,
          },
        },
      },
    });

    // Create event
    await tx.subscriptionEvent.create({
      data: {
        ...eventData,
        subscriptionId: subscription.id,
      },
    });

    // Create audit log
    await createAuditLogInTransaction(tx, {
      ...auditData,
      entityId: subscription.id,
    });

    return subscription;
  });
}

/**
 * Get subscription events with pagination
 * @param {string} subscriptionId - Subscription UUID
 * @param {number} page - Page number
 * @param {number} limit - Items per page
 * @returns {Promise<Object>}
 */
export async function getSubscriptionEvents(subscriptionId, page, limit) {
  const skip = (page - 1) * limit;

  const [events, total] = await Promise.all([
    prisma.subscriptionEvent.findMany({
      where: { subscriptionId },
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        eventType: true,
        metadata: true,
        previousPlanId: true,
        newPlanId: true,
        providerEventId: true,
        createdAt: true,
      },
    }),
    prisma.subscriptionEvent.count({
      where: { subscriptionId },
    }),
  ]);

  return {
    events,
    total,
  };
}

/**
 * Get expiring subscriptions
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @param {number} page - Page number
 * @param {number} limit - Items per page
 * @returns {Promise<Object>}
 */
export async function getExpiringSubscriptions(startDate, endDate, page, limit) {
  const skip = (page - 1) * limit;

  const where = {
    status: {
      in: ['ACTIVE', 'TRIALING'],
    },
    currentPeriodEnd: {
      gte: startDate,
      lte: endDate,
    },
  };

  const [subscriptions, total] = await Promise.all([
    prisma.subscription.findMany({
      where,
      skip,
      take: limit,
      orderBy: { currentPeriodEnd: 'asc' },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
          },
        },
        plan: {
          select: {
            id: true,
            name: true,
            code: true,
            priceMonthly: true,
            priceYearly: true,
            currency: true,
          },
        },
      },
    }),
    prisma.subscription.count({ where }),
  ]);

  return {
    subscriptions,
    total,
  };
}

/**
 * Find company by ID
 * @param {string} companyId - Company UUID
 * @returns {Promise<Object|null>}
 */
export async function findCompanyById(companyId) {
  return await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      name: true,
      status: true,
    },
  });
}

/**
 * Find plan by ID
 * @param {string} planId - Plan UUID
 * @returns {Promise<Object|null>}
 */
export async function findPlanById(planId) {
  return await prisma.plan.findUnique({
    where: { id: planId },
    select: {
      id: true,
      name: true,
      code: true,
      status: true,
      trialDays: true,
      priceMonthly: true,
      priceYearly: true,
    },
  });
}
