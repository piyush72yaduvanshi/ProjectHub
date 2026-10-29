import * as auditService from './audit.service.js';
import { successResponse } from '../../../utils/response.js';
import { ZodError } from 'zod';
import {
  auditLogQuerySchema,
  exportAuditLogsSchema,
  securityEventsQuerySchema,
  failedLoginQuerySchema,
  uuidSchema,
} from '../../../validators/admin.validator.js';

/**
 * List audit logs with filters and pagination
 * @route GET /api/v1/admin/audit/logs
 */
export async function listAuditLogsHandler(req, reply) {
  try {
    const query = auditLogQuerySchema.parse(req.query);
    const result = await auditService.listAuditLogs(query);

    return reply.code(200).send(
      successResponse(result, 'Audit logs retrieved successfully')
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
    throw error;
  }
}

/**
 * Get audit log details by ID
 * @route GET /api/v1/admin/audit/logs/:id
 */
export async function getAuditLogDetailsHandler(req, reply) {
  try {
    const auditLogId = uuidSchema.parse(req.params.id);
    const log = await auditService.getAuditLogDetails(auditLogId);

    return reply.code(200).send(successResponse(log, 'Audit log details retrieved successfully'));
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid audit log ID format',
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
    throw error;
  }
}

/**
 * Export audit logs to CSV or JSON
 * @route POST /api/v1/admin/audit/logs/export
 */
export async function exportAuditLogsHandler(req, reply) {
  try {
    // Role authorization check - only SUPER_ADMIN and OPERATIONS_ADMIN can export
    if (!['SUPER_ADMIN', 'OPERATIONS_ADMIN'].includes(req.admin.role)) {
      return reply.code(403).send({
        success: false,
        code: 'FORBIDDEN',
        message: 'Insufficient permissions to export audit logs',
      });
    }

    const exportParams = exportAuditLogsSchema.parse(req.body);
    const { data, filename, contentType } = await auditService.exportAuditLogs(
      exportParams,
      exportParams.format
    );

    reply.header('Content-Disposition', `attachment; filename="${filename}"`);
    reply.header('Content-Type', contentType);

    if (exportParams.format === 'JSON') {
      return reply.code(200).send(data);
    }

    return reply.code(200).send(data);
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        errors: error.errors,
      });
    }
    throw error;
  }
}

/**
 * List security events with filters and pagination
 * @route GET /api/v1/admin/audit/security-events
 */
export async function listSecurityEventsHandler(req, reply) {
  try {
    const query = securityEventsQuerySchema.parse(req.query);
    const result = await auditService.listSecurityEvents(query);

    return reply.code(200).send(
      successResponse(result, 'Security events retrieved successfully')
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
    throw error;
  }
}

/**
 * Get security event details by ID
 * @route GET /api/v1/admin/audit/security-events/:id
 */
export async function getSecurityEventDetailsHandler(req, reply) {
  try {
    const eventId = uuidSchema.parse(req.params.id);
    const event = await auditService.getSecurityEventDetails(eventId);

    return reply.code(200).send(successResponse(event, 'Security event details retrieved successfully'));
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid event ID format',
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
    throw error;
  }
}

/**
 * List failed login attempts with aggregation
 * @route GET /api/v1/admin/audit/failed-logins
 */
export async function listFailedLoginAttemptsHandler(req, reply) {
  try {
    const query = failedLoginQuerySchema.parse(req.query);
    const result = await auditService.listFailedLoginAttempts(query);

    return reply.code(200).send(
      successResponse(result, 'Failed login attempts retrieved successfully')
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
    throw error;
  }
}
