/**
 * Usage Service
 * Business logic for usage counter and quota management
 */

import * as usageRepository from './usage.repository.js';
import { createAuditLog } from '../auth/auth.repository.js';
import {
  companyUsageQuerySchema,
  usageHistoryQuerySchema,
  detailedUsageByMetricQuerySchema,
  resetUsageCounterSchema,
  usageAlertQuerySchema,
} from '../../../validators/admin.validator.js';

// UUID validation regex
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Get company usage overview
 * @param {string} companyId - Company UUID
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getCompanyUsageOverview(companyId, query = {}) {
  // Validate UUID
  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Validate query parameters
  const validatedQuery = companyUsageQuerySchema.parse({ companyId, ...query });

  const periodStart = validatedQuery.periodStart ? new Date(validatedQuery.periodStart) : null;
  const counters = await usageRepository.getCompanyUsageOverview(companyId, periodStart);

  // Get plan limits for comparison
  const { prisma } = await import('../../../config/prisma.js');
  const company = await prisma.company.findUnique({
    where: { id: companyId },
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
  });

  if (!company) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    throw error;
  }

  const planLimits = company.subscriptions[0]?.plan?.limits || [];

  // Enrich counters with limit information
  const enrichedCounters = counters.map((counter) => {
    const planLimit = planLimits.find((limit) => limit.code === counter.metric);

    if (planLimit) {
      const currentValue = Number(counter.currentValue);
      const limitValue = Number(planLimit.limitValue);
      const usagePercentage = (currentValue / limitValue) * 100;
      const remaining = limitValue - currentValue;

      return {
        ...counter,
        currentValue: counter.currentValue.toString(),
        limit: {
          value: planLimit.limitValue.toString(),
          type: planLimit.type,
          resetPeriod: planLimit.resetPeriod,
        },
        usage: {
          percentage: usagePercentage.toFixed(2),
          remaining: remaining.toString(),
          isNearLimit: usagePercentage >= 80,
          isExceeded: currentValue > limitValue,
        },
      };
    }

    return {
      ...counter,
      currentValue: counter.currentValue.toString(),
      limit: null,
      usage: {
        percentage: 0,
        remaining: 'unlimited',
        isNearLimit: false,
        isExceeded: false,
      },
    };
  });

  return {
    companyId,
    companyName: company.name,
    plan: company.subscriptions[0]?.plan?.name || 'No active plan',
    counters: enrichedCounters,
  };
}

/**
 * Get detailed usage by metric
 * @param {string} companyId - Company UUID
 * @param {string} metric - Metric name
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getDetailedUsageByMetric(companyId, metric, query) {
  // Validate UUIDs
  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Validate query parameters
  const validatedQuery = detailedUsageByMetricQuerySchema.parse({
    companyId,
    metric,
    ...query,
  });

  const dateFrom = validatedQuery.dateFrom ? new Date(validatedQuery.dateFrom) : null;
  const dateTo = validatedQuery.dateTo ? new Date(validatedQuery.dateTo) : null;

  const events = await usageRepository.getDetailedUsageByMetric(companyId, metric, dateFrom, dateTo);

  // Aggregate by groupBy parameter
  const groupBy = validatedQuery.groupBy;
  const aggregated = {};

  events.forEach((event) => {
    const date = new Date(event.createdAt);
    let key;

    switch (groupBy) {
      case 'hour':
        key = date.toISOString().slice(0, 13) + ':00:00';
        break;
      case 'day':
        key = date.toISOString().slice(0, 10);
        break;
      case 'week':
        const weekStart = new Date(date);
        weekStart.setDate(date.getDate() - date.getDay());
        key = weekStart.toISOString().slice(0, 10);
        break;
      case 'month':
        key = date.toISOString().slice(0, 7);
        break;
      default:
        key = date.toISOString().slice(0, 10);
    }

    if (!aggregated[key]) {
      aggregated[key] = {
        period: key,
        totalQuantity: BigInt(0),
        eventCount: 0,
        events: [],
      };
    }

    aggregated[key].totalQuantity += event.quantity;
    aggregated[key].eventCount += 1;
    aggregated[key].events.push({
      id: event.id,
      quantity: event.quantity.toString(),
      entityType: event.entityType,
      entityId: event.entityId,
      metadata: event.metadata,
      createdAt: event.createdAt,
    });
  });

  // Convert to array and format
  const breakdown = Object.values(aggregated).map((item) => ({
    period: item.period,
    totalQuantity: item.totalQuantity.toString(),
    eventCount: item.eventCount,
    events: item.events,
  }));

  return {
    companyId,
    metric,
    dateFrom: dateFrom?.toISOString() || null,
    dateTo: dateTo?.toISOString() || null,
    groupBy,
    totalEvents: events.length,
    breakdown,
  };
}

/**
 * Reset usage counter (SUPER_ADMIN only)
 * @param {string} adminId - Admin UUID
 * @param {Object} admin - Admin object with role
 * @param {string} companyId - Company UUID
 * @param {string} metric - Metric name
 * @param {Object} body - Request body
 * @param {Object} context - Request context
 * @returns {Promise<Object>}
 */
export async function resetUsageCounter(adminId, admin, companyId, metric, body, context) {
  // Check if admin is SUPER_ADMIN
  if (admin.role !== 'SUPER_ADMIN') {
    const error = new Error('Only SUPER_ADMIN can reset usage counters');
    error.statusCode = 403;
    throw error;
  }

  // Validate UUIDs
  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Validate request body
  const validatedBody = resetUsageCounterSchema.parse({
    companyId,
    metric,
    ...body,
  });

  const { oldCounter, newCounter } = await usageRepository.resetUsageCounter(
    companyId,
    metric,
    validatedBody.resetToValue
  );

  // Create audit log
  await createAuditLog({
    adminId,
    action: 'USAGE_COUNTER_RESET',
    entityType: 'UsageCounter',
    entityId: newCounter.id,
    oldValues: {
      currentValue: oldCounter.currentValue.toString(),
    },
    newValues: {
      currentValue: newCounter.currentValue.toString(),
      resetToValue: validatedBody.resetToValue.toString(),
    },
    ipAddress: context?.ipAddress || null,
    userAgent: context?.userAgent || null,
  });

  return {
    message: 'Usage counter reset successfully',
    counter: {
      ...newCounter,
      currentValue: newCounter.currentValue.toString(),
    },
    previousValue: oldCounter.currentValue.toString(),
  };
}

/**
 * Get usage history with pagination
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getUsageHistory(query) {
  // Validate query parameters
  const validatedQuery = usageHistoryQuerySchema.parse(query);

  const { events, total } = await usageRepository.getUsageHistory(validatedQuery);

  const totalPages = Math.ceil(total / validatedQuery.limit);

  // Format events
  const formattedEvents = events.map((event) => ({
    ...event,
    quantity: event.quantity.toString(),
  }));

  return {
    events: formattedEvents,
    pagination: {
      page: validatedQuery.page,
      limit: validatedQuery.limit,
      total,
      totalPages,
    },
  };
}

/**
 * Get companies near their usage limit
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getNearLimitAlerts(query = {}) {
  // Validate query parameters
  const validatedQuery = usageAlertQuerySchema.parse(query);

  const threshold = validatedQuery.threshold || 0.8;
  const companies = await usageRepository.getNearLimitCompanies(threshold);

  // Pagination
  const skip = (validatedQuery.page - 1) * validatedQuery.limit;
  const paginatedCompanies = companies.slice(skip, skip + validatedQuery.limit);

  // Format for response
  const alerts = paginatedCompanies.map((company) => ({
    companyId: company.companyId,
    companyName: company.companyName,
    metric: company.metric,
    currentValue: company.currentValue.toString(),
    limitValue: company.limitValue.toString(),
    usagePercentage: (company.usagePercentage * 100).toFixed(2) + '%',
    remaining: company.remaining.toString(),
    severity: company.usagePercentage >= 0.95 ? 'critical' : 'warning',
  }));

  return {
    alerts,
    pagination: {
      page: validatedQuery.page,
      limit: validatedQuery.limit,
      total: companies.length,
      totalPages: Math.ceil(companies.length / validatedQuery.limit),
    },
    threshold: (threshold * 100).toFixed(0) + '%',
  };
}

/**
 * Get companies that have exceeded their usage limit
 * @returns {Promise<Object>}
 */
export async function getExceededLimitAlerts() {
  const companies = await usageRepository.getExceededLimitCompanies();

  // Format for response
  const alerts = companies.map((company) => ({
    companyId: company.companyId,
    companyName: company.companyName,
    metric: company.metric,
    currentValue: company.currentValue.toString(),
    limitValue: company.limitValue.toString(),
    overage: company.overage.toString(),
    usagePercentage: (company.usagePercentage * 100).toFixed(2) + '%',
    severity: 'critical',
  }));

  return {
    alerts,
    total: alerts.length,
  };
}
