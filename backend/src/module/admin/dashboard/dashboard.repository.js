/**
 * Dashboard Repository
 * Prisma queries for aggregate metrics across Company, User, Project, Payment, Subscription
 */

import { prisma } from '../../../config/prisma.js';

/**
 * Get company growth metrics
 * @param {Object} params - Query parameters
 * @param {Date} params.dateFrom - Start date
 * @param {Date} params.dateTo - End date
 * @param {string} params.groupBy - Grouping period (day/week/month)
 * @returns {Promise<Object>}
 */
export async function getCompanyGrowth({ dateFrom, dateTo, groupBy }) {
  const currentPeriodData = await prisma.company.groupBy({
    by: ['createdAt'],
    where: {
      createdAt: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
    _count: {
      id: true,
    },
  });

  // Calculate previous period for comparison
  const periodDiff = dateTo.getTime() - dateFrom.getTime();
  const previousPeriodStart = new Date(dateFrom.getTime() - periodDiff);
  const previousPeriodEnd = new Date(dateFrom.getTime());

  const previousPeriodData = await prisma.company.groupBy({
    by: ['createdAt'],
    where: {
      createdAt: {
        gte: previousPeriodStart,
        lt: previousPeriodEnd,
      },
    },
    _count: {
      id: true,
    },
  });

  // Aggregate counts by period
  const currentCount = currentPeriodData.reduce((sum, item) => sum + item._count.id, 0);
  const previousCount = previousPeriodData.reduce((sum, item) => sum + item._count.id, 0);

  // Get status distribution
  const statusDistribution = await prisma.company.groupBy({
    by: ['status'],
    where: {
      createdAt: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
    _count: {
      id: true,
    },
  });

  return {
    currentPeriod: {
      total: currentCount,
      data: currentPeriodData,
    },
    previousPeriod: {
      total: previousCount,
    },
    statusDistribution: statusDistribution.map(item => ({
      status: item.status,
      count: item._count.id,
    })),
  };
}

/**
 * Get user growth metrics
 * @param {Object} params - Query parameters
 * @param {Date} params.dateFrom - Start date
 * @param {Date} params.dateTo - End date
 * @param {string} params.groupBy - Grouping period (day/week/month)
 * @returns {Promise<Object>}
 */
export async function getUserGrowth({ dateFrom, dateTo, groupBy }) {
  const currentPeriodData = await prisma.user.groupBy({
    by: ['createdAt'],
    where: {
      createdAt: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
    _count: {
      id: true,
    },
  });

  // Calculate previous period
  const periodDiff = dateTo.getTime() - dateFrom.getTime();
  const previousPeriodStart = new Date(dateFrom.getTime() - periodDiff);
  const previousPeriodEnd = new Date(dateFrom.getTime());

  const previousPeriodData = await prisma.user.groupBy({
    by: ['createdAt'],
    where: {
      createdAt: {
        gte: previousPeriodStart,
        lt: previousPeriodEnd,
      },
    },
    _count: {
      id: true,
    },
  });

  const currentCount = currentPeriodData.reduce((sum, item) => sum + item._count.id, 0);
  const previousCount = previousPeriodData.reduce((sum, item) => sum + item._count.id, 0);

  // Get status distribution
  const statusDistribution = await prisma.user.groupBy({
    by: ['status'],
    where: {
      createdAt: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
    _count: {
      id: true,
    },
  });

  // Get active vs invited breakdown
  const activeUsers = await prisma.user.count({
    where: {
      status: 'ACTIVE',
      createdAt: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
  });

  const invitedUsers = await prisma.user.count({
    where: {
      status: 'INVITED',
      createdAt: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
  });

  return {
    currentPeriod: {
      total: currentCount,
      active: activeUsers,
      invited: invitedUsers,
      data: currentPeriodData,
    },
    previousPeriod: {
      total: previousCount,
    },
    statusDistribution: statusDistribution.map(item => ({
      status: item.status,
      count: item._count.id,
    })),
  };
}

/**
 * Get project growth metrics
 * @param {Object} params - Query parameters
 * @param {Date} params.dateFrom - Start date
 * @param {Date} params.dateTo - End date
 * @param {string} params.groupBy - Grouping period (day/week/month)
 * @returns {Promise<Object>}
 */
export async function getProjectGrowth({ dateFrom, dateTo, groupBy }) {
  const currentPeriodData = await prisma.project.groupBy({
    by: ['createdAt'],
    where: {
      createdAt: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
    _count: {
      id: true,
    },
  });

  // Calculate previous period
  const periodDiff = dateTo.getTime() - dateFrom.getTime();
  const previousPeriodStart = new Date(dateFrom.getTime() - periodDiff);
  const previousPeriodEnd = new Date(dateFrom.getTime());

  const previousPeriodData = await prisma.project.groupBy({
    by: ['createdAt'],
    where: {
      createdAt: {
        gte: previousPeriodStart,
        lt: previousPeriodEnd,
      },
    },
    _count: {
      id: true,
    },
  });

  const currentCount = currentPeriodData.reduce((sum, item) => sum + item._count.id, 0);
  const previousCount = previousPeriodData.reduce((sum, item) => sum + item._count.id, 0);

  // Get stage distribution
  const stageDistribution = await prisma.project.groupBy({
    by: ['stage'],
    where: {
      createdAt: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
    _count: {
      id: true,
    },
  });

  // Get status distribution
  const statusDistribution = await prisma.project.groupBy({
    by: ['status'],
    where: {
      createdAt: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
    _count: {
      id: true,
    },
  });

  return {
    currentPeriod: {
      total: currentCount,
      data: currentPeriodData,
    },
    previousPeriod: {
      total: previousCount,
    },
    stageDistribution: stageDistribution.map(item => ({
      stage: item.stage,
      count: item._count.id,
    })),
    statusDistribution: statusDistribution.map(item => ({
      status: item.status,
      count: item._count.id,
    })),
  };
}

/**
 * Get revenue overview with aggregated payment data
 * @param {Object} params - Query parameters
 * @param {Date} params.dateFrom - Start date
 * @param {Date} params.dateTo - End date
 * @param {string} params.groupBy - Grouping period (day/week/month)
 * @param {string} params.companyId - Optional company filter
 * @returns {Promise<Object>}
 */
export async function getRevenueOverview({ dateFrom, dateTo, groupBy, companyId }) {
  const whereClause = {
    status: 'SUCCESS',
    paidAt: {
      gte: dateFrom,
      lte: dateTo,
    },
  };

  if (companyId) {
    whereClause.companyId = companyId;
  }

  // Get successful payments
  const payments = await prisma.payment.findMany({
    where: whereClause,
    select: {
      amount: true,
      paidAt: true,
      currency: true,
    },
  });

  // Calculate total revenue
  const totalRevenue = payments.reduce((sum, payment) => sum + payment.amount, 0);

  // Group by time period
  const groupedData = {};
  payments.forEach(payment => {
    let key;
    const date = new Date(payment.paidAt);
    
    if (groupBy === 'day') {
      key = date.toISOString().split('T')[0];
    } else if (groupBy === 'week') {
      const weekStart = new Date(date);
      weekStart.setDate(date.getDate() - date.getDay());
      key = weekStart.toISOString().split('T')[0];
    } else if (groupBy === 'month') {
      key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    }

    if (!groupedData[key]) {
      groupedData[key] = { period: key, revenue: 0, count: 0 };
    }
    groupedData[key].revenue += payment.amount;
    groupedData[key].count += 1;
  });

  // Calculate previous period for comparison
  const periodDiff = dateTo.getTime() - dateFrom.getTime();
  const previousPeriodStart = new Date(dateFrom.getTime() - periodDiff);
  const previousPeriodEnd = new Date(dateFrom.getTime());

  const previousWhereClause = {
    ...whereClause,
    paidAt: {
      gte: previousPeriodStart,
      lt: previousPeriodEnd,
    },
  };

  const previousPayments = await prisma.payment.aggregate({
    where: previousWhereClause,
    _sum: {
      amount: true,
    },
    _count: {
      id: true,
    },
  });

  const previousRevenue = previousPayments._sum.amount || 0;

  return {
    currentPeriod: {
      totalRevenue,
      transactionCount: payments.length,
      data: Object.values(groupedData).sort((a, b) => a.period.localeCompare(b.period)),
    },
    previousPeriod: {
      totalRevenue: previousRevenue,
      transactionCount: previousPayments._count.id,
    },
  };
}

/**
 * Get subscription chart data over time
 * @param {Object} params - Query parameters
 * @param {Date} params.dateFrom - Start date
 * @param {Date} params.dateTo - End date
 * @returns {Promise<Object>}
 */
export async function getSubscriptionChartData({ dateFrom, dateTo }) {
  // Get subscriptions grouped by status
  const subscriptionsByStatus = await prisma.subscription.groupBy({
    by: ['status', 'createdAt'],
    where: {
      createdAt: {
        gte: dateFrom,
        lte: dateTo,
      },
    },
    _count: {
      id: true,
    },
  });

  // Get current active subscriptions
  const activeCount = await prisma.subscription.count({
    where: {
      status: 'ACTIVE',
    },
  });

  const trialingCount = await prisma.subscription.count({
    where: {
      status: 'TRIALING',
    },
  });

  const cancelledCount = await prisma.subscription.count({
    where: {
      status: 'CANCELLED',
    },
  });

  const expiredCount = await prisma.subscription.count({
    where: {
      status: 'EXPIRED',
    },
  });

  return {
    summary: {
      active: activeCount,
      trialing: trialingCount,
      cancelled: cancelledCount,
      expired: expiredCount,
      total: activeCount + trialingCount + cancelledCount + expiredCount,
    },
    timeSeries: subscriptionsByStatus.map(item => ({
      status: item.status,
      date: item.createdAt,
      count: item._count.id,
    })),
  };
}

/**
 * Get recent activity feed across entities
 * @param {Object} params - Query parameters
 * @param {number} params.page - Page number
 * @param {number} params.limit - Items per page
 * @param {string} params.entityType - Optional entity filter
 * @param {string} params.actionType - Optional action filter
 * @returns {Promise<Object>}
 */
export async function getRecentActivityFeed({ page, limit, entityType, actionType }) {
  const skip = (page - 1) * limit;
  const activities = [];
  
  // Maximum records to fetch per entity type to enable proper pagination
  // This ensures users can paginate through historical data correctly
  const MAX_RECORDS_PER_TYPE = 1000;

  // Fetch recent company creations
  if (!entityType || entityType === 'COMPANY') {
    const companies = await prisma.company.findMany({
      take: MAX_RECORDS_PER_TYPE,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        status: true,
        createdAt: true,
      },
    });

    companies.forEach(company => {
      activities.push({
        entityType: 'COMPANY',
        entityId: company.id,
        entityName: company.name,
        action: 'CREATED',
        description: `Company "${company.name}" was created`,
        status: company.status,
        timestamp: company.createdAt,
      });
    });
  }

  // Fetch recent user creations
  if (!entityType || entityType === 'USER') {
    const users = await prisma.user.findMany({
      take: MAX_RECORDS_PER_TYPE,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        createdAt: true,
        company: {
          select: {
            name: true,
          },
        },
      },
    });

    users.forEach(user => {
      activities.push({
        entityType: 'USER',
        entityId: user.id,
        entityName: user.name,
        action: 'CREATED',
        description: `User "${user.name}" from ${user.company.name} was created`,
        status: user.status,
        timestamp: user.createdAt,
      });
    });
  }

  // Fetch recent project creations
  if (!entityType || entityType === 'PROJECT') {
    const projects = await prisma.project.findMany({
      take: MAX_RECORDS_PER_TYPE,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        status: true,
        stage: true,
        createdAt: true,
        company: {
          select: {
            name: true,
          },
        },
      },
    });

    projects.forEach(project => {
      activities.push({
        entityType: 'PROJECT',
        entityId: project.id,
        entityName: project.name,
        action: 'CREATED',
        description: `Project "${project.name}" was created for ${project.company.name}`,
        status: project.status,
        stage: project.stage,
        timestamp: project.createdAt,
      });
    });
  }

  // Fetch recent subscription changes
  if (!entityType || entityType === 'SUBSCRIPTION') {
    const subscriptions = await prisma.subscription.findMany({
      take: MAX_RECORDS_PER_TYPE,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        company: {
          select: {
            name: true,
          },
        },
        plan: {
          select: {
            name: true,
          },
        },
      },
    });

    subscriptions.forEach(subscription => {
      activities.push({
        entityType: 'SUBSCRIPTION',
        entityId: subscription.id,
        entityName: `${subscription.company.name} - ${subscription.plan.name}`,
        action: 'UPDATED',
        description: `Subscription for ${subscription.company.name} status: ${subscription.status}`,
        status: subscription.status,
        timestamp: subscription.updatedAt,
      });
    });
  }

  // Fetch recent successful payments
  if (!entityType || entityType === 'PAYMENT') {
    const payments = await prisma.payment.findMany({
      take: MAX_RECORDS_PER_TYPE,
      orderBy: { paidAt: 'desc' },
      where: {
        status: 'SUCCESS',
      },
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        paidAt: true,
        company: {
          select: {
            name: true,
          },
        },
      },
    });

    payments.forEach(payment => {
      activities.push({
        entityType: 'PAYMENT',
        entityId: payment.id,
        entityName: `${payment.company.name} Payment`,
        action: 'COMPLETED',
        description: `Payment of ${payment.amount} ${payment.currency} from ${payment.company.name}`,
        status: payment.status,
        amount: payment.amount,
        currency: payment.currency,
        timestamp: payment.paidAt,
      });
    });
  }

  // Sort all activities by timestamp descending
  activities.sort((a, b) => b.timestamp - a.timestamp);

  // Calculate correct total count for pagination
  const total = activities.length;

  // Apply pagination after sorting
  const paginatedActivities = activities.slice(skip, skip + limit);

  return {
    activities: paginatedActivities,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
