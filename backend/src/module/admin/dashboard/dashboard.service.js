/**
 * Dashboard Service
 * Business logic for dashboard metrics and analytics
 */

import * as dashboardRepository from './dashboard.repository.js';
import {
  growthMetricsQuerySchema,
  revenueOverviewQuerySchema,
  subscriptionChartQuerySchema,
  activityFeedQuerySchema,
} from '../../../validators/admin.validator.js';

/**
 * Calculate period dates based on period string
 * @param {string} period - Period string (7d, 30d, 90d, 1y)
 * @returns {Object} - { dateFrom, dateTo }
 */
function calculatePeriodDates(period) {
  const dateTo = new Date();
  const dateFrom = new Date();

  switch (period) {
    case '7d':
      dateFrom.setDate(dateTo.getDate() - 7);
      break;
    case '30d':
      dateFrom.setDate(dateTo.getDate() - 30);
      break;
    case '90d':
      dateFrom.setDate(dateTo.getDate() - 90);
      break;
    case '1y':
      dateFrom.setFullYear(dateTo.getFullYear() - 1);
      break;
    default:
      dateFrom.setDate(dateTo.getDate() - 30);
  }

  return { dateFrom, dateTo };
}

/**
 * Calculate percentage change
 * @param {number} current - Current value
 * @param {number} previous - Previous value
 * @returns {number} - Percentage change
 */
function calculatePercentageChange(current, previous) {
  if (previous === 0) {
    return current > 0 ? 100 : 0;
  }
  return ((current - previous) / previous) * 100;
}

/**
 * Get company growth metrics
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getCompanyGrowthMetrics(query = {}) {
  const validatedQuery = growthMetricsQuerySchema.parse(query);

  let dateFrom, dateTo;

  if (validatedQuery.dateFrom && validatedQuery.dateTo) {
    dateFrom = new Date(validatedQuery.dateFrom);
    dateTo = new Date(validatedQuery.dateTo);
    
    // Validate date range
    if (dateFrom >= dateTo) {
      throw new Error('dateFrom must be before dateTo');
    }
  } else {
    const dates = calculatePeriodDates(validatedQuery.period);
    dateFrom = dates.dateFrom;
    dateTo = dates.dateTo;
  }

  const growth = await dashboardRepository.getCompanyGrowth({
    dateFrom,
    dateTo,
    groupBy: validatedQuery.groupBy,
  });

  const percentageChange = calculatePercentageChange(
    growth.currentPeriod.total,
    growth.previousPeriod.total
  );

  return {
    period: {
      from: dateFrom.toISOString(),
      to: dateTo.toISOString(),
      groupBy: validatedQuery.groupBy,
    },
    metrics: {
      current: growth.currentPeriod.total,
      previous: growth.previousPeriod.total,
      change: percentageChange.toFixed(2),
      trend: percentageChange >= 0 ? 'up' : 'down',
    },
    statusDistribution: growth.statusDistribution,
    chartData: growth.currentPeriod.data.map(item => ({
      date: item.createdAt,
      count: item._count.id,
    })),
  };
}

/**
 * Get user growth metrics
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getUserGrowthMetrics(query = {}) {
  const validatedQuery = growthMetricsQuerySchema.parse(query);

  let dateFrom, dateTo;

  if (validatedQuery.dateFrom && validatedQuery.dateTo) {
    dateFrom = new Date(validatedQuery.dateFrom);
    dateTo = new Date(validatedQuery.dateTo);
    
    // Validate date range
    if (dateFrom >= dateTo) {
      throw new Error('dateFrom must be before dateTo');
    }
  } else {
    const dates = calculatePeriodDates(validatedQuery.period);
    dateFrom = dates.dateFrom;
    dateTo = dates.dateTo;
  }

  const growth = await dashboardRepository.getUserGrowth({
    dateFrom,
    dateTo,
    groupBy: validatedQuery.groupBy,
  });

  const percentageChange = calculatePercentageChange(
    growth.currentPeriod.total,
    growth.previousPeriod.total
  );

  return {
    period: {
      from: dateFrom.toISOString(),
      to: dateTo.toISOString(),
      groupBy: validatedQuery.groupBy,
    },
    metrics: {
      current: growth.currentPeriod.total,
      previous: growth.previousPeriod.total,
      change: percentageChange.toFixed(2),
      trend: percentageChange >= 0 ? 'up' : 'down',
      active: growth.currentPeriod.active,
      invited: growth.currentPeriod.invited,
    },
    statusDistribution: growth.statusDistribution,
    chartData: growth.currentPeriod.data.map(item => ({
      date: item.createdAt,
      count: item._count.id,
    })),
  };
}

/**
 * Get project growth metrics
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getProjectGrowthMetrics(query = {}) {
  const validatedQuery = growthMetricsQuerySchema.parse(query);

  let dateFrom, dateTo;

  if (validatedQuery.dateFrom && validatedQuery.dateTo) {
    dateFrom = new Date(validatedQuery.dateFrom);
    dateTo = new Date(validatedQuery.dateTo);
    
    // Validate date range
    if (dateFrom >= dateTo) {
      throw new Error('dateFrom must be before dateTo');
    }
  } else {
    const dates = calculatePeriodDates(validatedQuery.period);
    dateFrom = dates.dateFrom;
    dateTo = dates.dateTo;
  }

  const growth = await dashboardRepository.getProjectGrowth({
    dateFrom,
    dateTo,
    groupBy: validatedQuery.groupBy,
  });

  const percentageChange = calculatePercentageChange(
    growth.currentPeriod.total,
    growth.previousPeriod.total
  );

  return {
    period: {
      from: dateFrom.toISOString(),
      to: dateTo.toISOString(),
      groupBy: validatedQuery.groupBy,
    },
    metrics: {
      current: growth.currentPeriod.total,
      previous: growth.previousPeriod.total,
      change: percentageChange.toFixed(2),
      trend: percentageChange >= 0 ? 'up' : 'down',
    },
    stageDistribution: growth.stageDistribution,
    statusDistribution: growth.statusDistribution,
    chartData: growth.currentPeriod.data.map(item => ({
      date: item.createdAt,
      count: item._count.id,
    })),
  };
}

/**
 * Get revenue overview with MRR and ARR calculations
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getRevenueOverview(query = {}) {
  const validatedQuery = revenueOverviewQuerySchema.parse(query);

  let dateFrom, dateTo;

  if (validatedQuery.dateFrom && validatedQuery.dateTo) {
    dateFrom = new Date(validatedQuery.dateFrom);
    dateTo = new Date(validatedQuery.dateTo);
    
    // Validate date range
    if (dateFrom >= dateTo) {
      throw new Error('dateFrom must be before dateTo');
    }
  } else {
    // Default to last 12 months
    dateTo = new Date();
    dateFrom = new Date();
    dateFrom.setFullYear(dateTo.getFullYear() - 1);
  }

  const revenue = await dashboardRepository.getRevenueOverview({
    dateFrom,
    dateTo,
    groupBy: validatedQuery.groupBy,
    companyId: validatedQuery.companyId,
  });

  const percentageChange = calculatePercentageChange(
    revenue.currentPeriod.totalRevenue,
    revenue.previousPeriod.totalRevenue
  );

  // Calculate MRR (Monthly Recurring Revenue) - approximate based on period
  const periodMonths = (dateTo.getTime() - dateFrom.getTime()) / (1000 * 60 * 60 * 24 * 30);
  const mrr = periodMonths > 0 ? revenue.currentPeriod.totalRevenue / periodMonths : 0;
  
  // Calculate ARR (Annual Recurring Revenue)
  const arr = mrr * 12;

  // Calculate average transaction value
  const avgTransactionValue = revenue.currentPeriod.transactionCount > 0
    ? revenue.currentPeriod.totalRevenue / revenue.currentPeriod.transactionCount
    : 0;

  return {
    period: {
      from: dateFrom.toISOString(),
      to: dateTo.toISOString(),
      groupBy: validatedQuery.groupBy,
    },
    metrics: {
      totalRevenue: revenue.currentPeriod.totalRevenue.toFixed(2),
      previousRevenue: revenue.previousPeriod.totalRevenue.toFixed(2),
      change: percentageChange.toFixed(2),
      trend: percentageChange >= 0 ? 'up' : 'down',
      transactionCount: revenue.currentPeriod.transactionCount,
      avgTransactionValue: avgTransactionValue.toFixed(2),
      mrr: mrr.toFixed(2),
      arr: arr.toFixed(2),
    },
    chartData: revenue.currentPeriod.data,
  };
}

/**
 * Get subscription chart data formatted for time-series visualization
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getSubscriptionChartData(query = {}) {
  const validatedQuery = subscriptionChartQuerySchema.parse(query);

  let dateFrom, dateTo;

  if (validatedQuery.dateFrom && validatedQuery.dateTo) {
    dateFrom = new Date(validatedQuery.dateFrom);
    dateTo = new Date(validatedQuery.dateTo);
    
    // Validate date range
    if (dateFrom >= dateTo) {
      throw new Error('dateFrom must be before dateTo');
    }
  } else {
    // Default to last 90 days
    dateTo = new Date();
    dateFrom = new Date();
    dateFrom.setDate(dateTo.getDate() - 90);
  }

  const data = await dashboardRepository.getSubscriptionChartData({
    dateFrom,
    dateTo,
  });

  // Calculate health metrics
  const totalSubscriptions = data.summary.total;
  const activeRate = totalSubscriptions > 0
    ? (data.summary.active / totalSubscriptions) * 100
    : 0;
  const churnRate = totalSubscriptions > 0
    ? ((data.summary.cancelled + data.summary.expired) / totalSubscriptions) * 100
    : 0;

  return {
    period: {
      from: dateFrom.toISOString(),
      to: dateTo.toISOString(),
    },
    summary: {
      ...data.summary,
      activeRate: activeRate.toFixed(2),
      churnRate: churnRate.toFixed(2),
    },
    chartData: data.timeSeries,
  };
}

/**
 * Get recent activity feed
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getRecentActivityFeed(query = {}) {
  const validatedQuery = activityFeedQuerySchema.parse(query);

  const result = await dashboardRepository.getRecentActivityFeed({
    page: validatedQuery.page,
    limit: validatedQuery.limit,
    entityType: validatedQuery.entityType,
    actionType: validatedQuery.actionType,
  });

  return {
    activities: result.activities,
    pagination: result.pagination,
  };
}
