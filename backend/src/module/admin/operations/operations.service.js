/**
 * Operations Service
 * Business logic for system health monitoring and operational tasks
 */

import * as operationsRepository from './operations.repository.js';
import { createAuditLog } from '../auth/auth.repository.js';
import {
  healthCheckQuerySchema,
  jobRetrySchema,
  uuidSchema,
} from '../../../validators/admin.validator.js';

/**
 * Get service health checks
 * @param {Object} query - Health check query parameters
 * @returns {Promise<Object>}
 */
export async function getServiceHealthChecks(query) {
  // Validate query
  const validated = healthCheckQuerySchema.parse(query);
  const { checkType, includeDetails } = validated;

  const results = {
    overall: 'healthy',
    timestamp: new Date().toISOString(),
    checks: {},
  };

  // Check database
  if (checkType === 'all' || checkType === 'database') {
    const dbHealth = await operationsRepository.checkDatabaseHealth();
    results.checks.database = {
      status: dbHealth.status,
      latency: dbHealth.latency,
      connected: dbHealth.connected,
    };

    if (includeDetails && dbHealth.error) {
      results.checks.database.error = dbHealth.error;
    }

    // Update overall status
    if (dbHealth.status === 'down') {
      results.overall = 'down';
    } else if (dbHealth.status !== 'healthy' && results.overall === 'healthy') {
      results.overall = 'degraded';
    }
  }

  // Check Redis
  if (checkType === 'all' || checkType === 'redis') {
    const redisHealth = await operationsRepository.checkRedisHealth();
    results.checks.redis = {
      status: redisHealth.status,
      latency: redisHealth.latency,
      connected: redisHealth.connected,
    };

    if (includeDetails) {
      results.checks.redis.redisStatus = redisHealth.redisStatus;
      if (redisHealth.error) {
        results.checks.redis.error = redisHealth.error;
      }
    }

    // Redis degradation doesn't affect overall (it's cache, not critical)
    if (redisHealth.status === 'down' && results.overall !== 'down') {
      results.overall = 'degraded';
    }
  }

  // Check Storage (MinIO)
  if (checkType === 'all' || checkType === 'storage') {
    const storageHealth = await operationsRepository.checkStorageHealth();
    results.checks.storage = {
      status: storageHealth.status,
      latency: storageHealth.latency,
      connected: storageHealth.connected,
    };

    if (includeDetails) {
      results.checks.storage.bucketsAccessible = storageHealth.bucketsAccessible;
      if (storageHealth.error) {
        results.checks.storage.error = storageHealth.error;
      }
    }

    // Storage degradation affects overall
    if (storageHealth.status === 'down' && results.overall === 'healthy') {
      results.overall = 'degraded';
    }
  }

  return results;
}

/**
 * Get database statistics
 * @returns {Promise<Object>}
 */
export async function getDatabaseStatistics() {
  const stats = await operationsRepository.getDatabaseStatistics();

  return {
    database: {
      connections: {
        active: stats.activeConnections,
        maxConnections: 100, // PostgreSQL default, adjust if needed
        utilization: `${((stats.activeConnections / 100) * 100).toFixed(2)}%`,
      },
      transactions: stats.transactions,
      diskIO: stats.diskIO,
      rows: stats.rows,
      topTables: stats.topTables,
    },
    retrievedAt: new Date().toISOString(),
  };
}

/**
 * Get storage usage report
 * @returns {Promise<Object>}
 */
export async function getStorageUsageReport() {
  const report = await operationsRepository.getStorageUsageReport();

  return {
    topCompanies: report.companies,
    summary: report.summary,
    alerts: {
      nearLimit: report.companies.filter((c) => c.isNearLimit).map((c) => ({
        companyId: c.companyId,
        companyName: c.companyName,
        percentageUsed: c.percentageUsed,
        totalGB: c.totalGB,
        limitGB: c.storageLimitGB,
      })),
      overLimit: report.companies.filter((c) => c.isOverLimit).map((c) => ({
        companyId: c.companyId,
        companyName: c.companyName,
        percentageUsed: c.percentageUsed,
        totalGB: c.totalGB,
        limitGB: c.storageLimitGB,
      })),
    },
    retrievedAt: new Date().toISOString(),
  };
}

/**
 * Get background job status
 * @returns {Promise<Object>}
 */
export async function getBackgroundJobStatus() {
  const status = await operationsRepository.getBackgroundJobStatus();

  // Calculate failure rate
  let failureRate = 0;
  if (status.total > 0) {
    failureRate = ((status.failed / status.total) * 100).toFixed(2);
  }

  return {
    jobs: status,
    health: {
      failureRate: `${failureRate}%`,
      isHealthy: status.failed === 0 || failureRate < 5,
      status: status.pending > 100 ? 'backlog' : 'normal',
    },
    lastProcessedAt: status.lastProcessedAt,
    note: status.note,
    retrievedAt: new Date().toISOString(),
  };
}

/**
 * Retry background job
 * @param {string} adminId - Admin performing the action
 * @param {string} jobId - Job UUID
 * @param {Object} body - Retry parameters
 * @param {Object} context - Request context (IP, user agent)
 * @returns {Promise<Object>}
 */
export async function retryBackgroundJob(adminId, jobId, body, context) {
  // Validate job ID
  const validatedJobId = uuidSchema.parse(jobId);

  // Validate request body
  const validated = jobRetrySchema.parse(body);

  // Retry job
  const result = await operationsRepository.retryBackgroundJob(validatedJobId);

  // Create audit log if job system is available
  if (result.status !== 'NOT_AVAILABLE') {
    await createAuditLog({
      adminId,
      action: 'RETRY_BACKGROUND_JOB',
      entityType: 'BackgroundJob',
      entityId: validatedJobId,
      oldValues: null,
      newValues: {
        retryCount: validated.retryCount,
        retriedAt: new Date().toISOString(),
      },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  return {
    jobId: validatedJobId,
    status: result.status,
    message: result.message,
    note: result.note,
    retriedAt: new Date().toISOString(),
  };
}
