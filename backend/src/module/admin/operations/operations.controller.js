/**
 * Operations Controller
 * HTTP handlers for system health monitoring and operational tasks
 */

import * as operationsService from './operations.service.js';
import { successResponse } from '../../../utils/response.js';

/**
 * Get service health checks handler
 * GET /api/v1/admin/operations/health
 */
export async function getServiceHealthChecksHandler(req, reply) {
  try {
    const result = await operationsService.getServiceHealthChecks(req.query);
    
    // Return appropriate status code based on health
    const statusCode = result.overall === 'down' ? 503 : result.overall === 'degraded' ? 200 : 200;
    
    return reply.code(statusCode).send(
      successResponse(result, 'Service health checks completed')
    );
  } catch (error) {
    req.log.error(error);
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: error.errors,
      });
    }
    throw error;
  }
}

/**
 * Get database statistics handler
 * GET /api/v1/admin/operations/database/stats
 */
export async function getDatabaseStatisticsHandler(req, reply) {
  try {
    const stats = await operationsService.getDatabaseStatistics();
    return reply.code(200).send(
      successResponse(stats, 'Database statistics retrieved successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.message.includes('Failed to get database statistics')) {
      return reply.code(500).send({
        success: false,
        code: 'DATABASE_ERROR',
        message: error.message,
      });
    }
    throw error;
  }
}

/**
 * Get storage usage report handler
 * GET /api/v1/admin/operations/storage/usage
 */
export async function getStorageUsageReportHandler(req, reply) {
  try {
    const report = await operationsService.getStorageUsageReport();
    return reply.code(200).send(
      successResponse(report, 'Storage usage report retrieved successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.message.includes('Failed to get storage usage report')) {
      return reply.code(500).send({
        success: false,
        code: 'STORAGE_ERROR',
        message: error.message,
      });
    }
    throw error;
  }
}

/**
 * Get background job status handler
 * GET /api/v1/admin/operations/jobs/status
 */
export async function getBackgroundJobStatusHandler(req, reply) {
  try {
    const status = await operationsService.getBackgroundJobStatus();
    return reply.code(200).send(
      successResponse(status, 'Background job status retrieved successfully')
    );
  } catch (error) {
    req.log.error(error);
    throw error;
  }
}

/**
 * Retry background job handler
 * POST /api/v1/admin/operations/jobs/:jobId/retry
 */
export async function retryBackgroundJobHandler(req, reply) {
  try {
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      adminId: req.admin.id,
    };

    const result = await operationsService.retryBackgroundJob(
      req.admin.id,
      req.params.jobId,
      req.body,
      context
    );

    return reply.code(200).send(
      successResponse(result, 'Background job retry initiated')
    );
  } catch (error) {
    req.log.error(error);
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        errors: error.errors,
      });
    }
    if (error.message.includes('Invalid UUID')) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: error.message,
      });
    }
    if (error.statusCode === 404) {
      return reply.code(404).send({
        success: false,
        code: 'NOT_FOUND',
        message: error.message,
      });
    }
    throw error;
  }
}
