/**
 * Usage Controller
 * HTTP handlers for usage and quota management
 */

import * as usageService from './usage.service.js';
import { successResponse } from '../../../utils/response.js';
import { ZodError } from 'zod';

/**
 * Get company usage overview
 * GET /api/v1/admin/usage/companies/:companyId/overview
 */
export async function getCompanyUsageOverviewHandler(req, reply) {
  try {
    const { companyId } = req.params;
    const result = await usageService.getCompanyUsageOverview(companyId, req.query);

    return reply.code(200).send(
      successResponse('Company usage overview retrieved successfully', result)
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        errors: error.errors,
      });
    }

    if (error.statusCode === 404) {
      return reply.code(404).send({
        success: false,
        code: 'NOT_FOUND',
        message: error.message,
      });
    }

    req.log.error(error);
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Failed to retrieve company usage overview',
    });
  }
}

/**
 * Get detailed usage by metric
 * GET /api/v1/admin/usage/companies/:companyId/metrics/:metric
 */
export async function getDetailedUsageByMetricHandler(req, reply) {
  try {
    const { companyId, metric } = req.params;
    const result = await usageService.getDetailedUsageByMetric(companyId, metric, req.query);

    return reply.code(200).send(
      successResponse('Detailed usage by metric retrieved successfully', result)
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        errors: error.errors,
      });
    }

    if (error.statusCode === 404) {
      return reply.code(404).send({
        success: false,
        code: 'NOT_FOUND',
        message: error.message,
      });
    }

    req.log.error(error);
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Failed to retrieve detailed usage',
    });
  }
}

/**
 * Reset usage counter (SUPER_ADMIN only)
 * POST /api/v1/admin/usage/companies/:companyId/metrics/:metric/reset
 */
export async function resetUsageCounterHandler(req, reply) {
  try {
    const { companyId, metric } = req.params;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      adminId: req.admin.id,
    };

    const result = await usageService.resetUsageCounter(
      req.admin.id,
      req.admin,
      companyId,
      metric,
      req.body,
      context
    );

    return reply.code(200).send(successResponse('Usage counter reset successfully', result));
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        errors: error.errors,
      });
    }

    if (error.statusCode === 403) {
      return reply.code(403).send({
        success: false,
        code: 'FORBIDDEN',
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

    req.log.error(error);
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Failed to reset usage counter',
    });
  }
}

/**
 * Get usage history
 * GET /api/v1/admin/usage/history
 */
export async function getUsageHistoryHandler(req, reply) {
  try {
    const result = await usageService.getUsageHistory(req.query);

    return reply.code(200).send(
      successResponse('Usage history retrieved successfully', result)
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        errors: error.errors,
      });
    }

    req.log.error(error);
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Failed to retrieve usage history',
    });
  }
}

/**
 * Get companies near limit alerts
 * GET /api/v1/admin/usage/alerts/near-limit
 */
export async function getNearLimitAlertsHandler(req, reply) {
  try {
    const result = await usageService.getNearLimitAlerts(req.query);

    return reply.code(200).send(
      successResponse('Near limit alerts retrieved successfully', result)
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        errors: error.errors,
      });
    }

    req.log.error(error);
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Failed to retrieve near limit alerts',
    });
  }
}

/**
 * Get exceeded limit alerts
 * GET /api/v1/admin/usage/alerts/exceeded
 */
export async function getExceededLimitAlertsHandler(req, reply) {
  try {
    const result = await usageService.getExceededLimitAlerts();

    return reply.code(200).send(
      successResponse('Exceeded limit alerts retrieved successfully', result)
    );
  } catch (error) {
    req.log.error(error);
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Failed to retrieve exceeded limit alerts',
    });
  }
}
