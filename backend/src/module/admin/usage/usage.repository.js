/**
 * Usage Repository
 * Database queries for usage counter and usage event management
 */

import { prisma } from '../../../config/prisma.js';

/**
 * Get company usage overview for current period
 * @param {string} companyId - Company UUID
 * @param {Date} periodStart - Period start date
 * @returns {Promise<Array>}
 */
export async function getCompanyUsageOverview(companyId, periodStart) {
  const startDate = periodStart || new Date(new Date().setDate(1)); // Default to first of month

  const counters = await prisma.usageCounter.findMany({
    where: {
      companyId,
      periodStart: {
        gte: startDate,
      },
    },
    orderBy: {
      metric: 'asc',
    },
  });

  return counters;
}

/**
 * Get detailed usage by metric with daily aggregation
 * @param {string} companyId - Company UUID
 * @param {string} metric - Metric name
 * @param {Date} dateFrom - Start date
 * @param {Date} dateTo - End date
 * @returns {Promise<Array>}
 */
export async function getDetailedUsageByMetric(companyId, metric, dateFrom, dateTo) {
  const where = {
    companyId,
    metric,
  };

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = dateFrom;
    }
    if (dateTo) {
      where.createdAt.lte = dateTo;
    }
  }

  const events = await prisma.usageEvent.findMany({
    where,
    orderBy: {
      createdAt: 'asc',
    },
  });

  return events;
}

/**
 * Reset usage counter for a company and metric
 * @param {string} companyId - Company UUID
 * @param {string} metric - Metric name
 * @param {BigInt} resetToValue - Value to reset to
 * @returns {Promise<Object>}
 */
export async function resetUsageCounter(companyId, metric, resetToValue) {
  // Find the most recent counter for this metric
  const counter = await prisma.usageCounter.findFirst({
    where: {
      companyId,
      metric,
    },
    orderBy: {
      periodStart: 'desc',
    },
  });

  if (!counter) {
    const error = new Error('Usage counter not found');
    error.statusCode = 404;
    throw error;
  }

  // Update the counter within a transaction
  const updatedCounter = await prisma.$transaction(async (tx) => {
    return await tx.usageCounter.update({
      where: {
        id: counter.id,
      },
      data: {
        currentValue: resetToValue,
        updatedAt: new Date(),
      },
    });
  });

  return { oldCounter: counter, newCounter: updatedCounter };
}

/**
 * Get usage history with pagination
 * @param {Object} options - Query options
 * @returns {Promise<Object>}
 */
export async function getUsageHistory({ companyId, metric, page, limit, dateFrom, dateTo, sortBy, sortOrder }) {
  const skip = (page - 1) * limit;

  const where = {
    companyId,
  };

  if (metric) {
    where.metric = metric;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = new Date(dateFrom);
    }
    if (dateTo) {
      where.createdAt.lte = new Date(dateTo);
    }
  }

  const orderBy = {};
  if (sortBy && sortOrder) {
    orderBy[sortBy] = sortOrder;
  }

  const [events, total] = await Promise.all([
    prisma.usageEvent.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        company: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
    prisma.usageEvent.count({ where }),
  ]);

  return { events, total };
}

/**
 * Get companies near their usage limit
 * @param {number} threshold - Threshold percentage (0-1)
 * @returns {Promise<Array>}
 */
export async function getNearLimitCompanies(threshold = 0.8) {
  // Get all usage counters with their plan limits
  const counters = await prisma.usageCounter.findMany({
    include: {
      company: {
        include: {
          subscriptions: {
            where: {
              status: 'ACTIVE',
            },
            include: {
              plan: {
                include: {
                  limits: true,
                },
              },
            },
            take: 1,
          },
        },
      },
    },
  });

  // Filter counters that are near limit
  const nearLimit = [];

  for (const counter of counters) {
    const activeSubscription = counter.company.subscriptions[0];
    if (!activeSubscription || !activeSubscription.plan) {
      continue;
    }

    // Find matching plan limit
    const planLimit = activeSubscription.plan.limits.find((limit) => limit.code === counter.metric);
    if (!planLimit) {
      continue;
    }

    const currentValue = Number(counter.currentValue);
    const limitValue = Number(planLimit.limitValue);
    const usagePercentage = currentValue / limitValue;

    if (usagePercentage >= threshold && usagePercentage < 1.0) {
      nearLimit.push({
        companyId: counter.companyId,
        companyName: counter.company.name,
        metric: counter.metric,
        currentValue: counter.currentValue,
        limitValue: planLimit.limitValue,
        usagePercentage,
        remaining: planLimit.limitValue - counter.currentValue,
      });
    }
  }

  return nearLimit;
}

/**
 * Get companies that have exceeded their usage limit
 * @returns {Promise<Array>}
 */
export async function getExceededLimitCompanies() {
  // Get all usage counters with their plan limits
  const counters = await prisma.usageCounter.findMany({
    include: {
      company: {
        include: {
          subscriptions: {
            where: {
              status: 'ACTIVE',
            },
            include: {
              plan: {
                include: {
                  limits: true,
                },
              },
            },
            take: 1,
          },
        },
      },
    },
  });

  // Filter counters that have exceeded limit
  const exceeded = [];

  for (const counter of counters) {
    const activeSubscription = counter.company.subscriptions[0];
    if (!activeSubscription || !activeSubscription.plan) {
      continue;
    }

    // Find matching plan limit
    const planLimit = activeSubscription.plan.limits.find((limit) => limit.code === counter.metric);
    if (!planLimit) {
      continue;
    }

    const currentValue = Number(counter.currentValue);
    const limitValue = Number(planLimit.limitValue);

    if (currentValue > limitValue) {
      exceeded.push({
        companyId: counter.companyId,
        companyName: counter.company.name,
        metric: counter.metric,
        currentValue: counter.currentValue,
        limitValue: planLimit.limitValue,
        overage: counter.currentValue - planLimit.limitValue,
        usagePercentage: currentValue / limitValue,
      });
    }
  }

  return exceeded;
}
