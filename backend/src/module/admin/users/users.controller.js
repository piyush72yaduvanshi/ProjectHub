/**
 * Users Controller
 * HTTP request handlers for tenant user management
 */

import * as usersService from './users.service.js';
import { successResponse, errorResponse } from '../../../utils/response.js';

/**
 * GET /api/v1/admin/users
 * List users with pagination and filters
 */
export async function listUsersHandler(req, reply) {
  try {
    const result = await usersService.listUsers(req.query);

    return reply.code(200).send(
      successResponse(result, 'Users retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to list users');

    // Check if it's a validation error
    if (error.message && (error.message.includes('Invalid status') || error.message.includes('companyId is required'))) {
      return reply.code(400).send(
        errorResponse('INVALID_QUERY_PARAMS', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve users')
    );
  }
}

/**
 * GET /api/v1/admin/users/:id
 * Get user details by ID
 */
export async function getUserDetailsHandler(req, reply) {
  try {
    const { id } = req.params;
    const { companyId } = req.query;

    // Validate companyId is provided
    if (!companyId) {
      return reply.code(400).send(
        errorResponse('MISSING_COMPANY_ID', 'companyId query parameter is required')
      );
    }

    const user = await usersService.getUserDetails(id, companyId);

    return reply.code(200).send(
      successResponse({ user }, 'User details retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get user details');

    // Handle specific errors
    if (error.statusCode === 404 || error.code === 'USER_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('USER_NOT_FOUND', 'User not found')
      );
    }

    if (error.message && (error.message.includes('Invalid user ID format') || error.message.includes('Invalid company ID format'))) {
      return reply.code(400).send(
        errorResponse('INVALID_ID_FORMAT', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve user details')
    );
  }
}

/**
 * PATCH /api/v1/admin/users/:id/status
 * Update user status
 */
export async function updateUserStatusHandler(req, reply) {
  try {
    const { id } = req.params;
    const { status, companyId } = req.body;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    // Validate required fields
    if (!status) {
      return reply.code(400).send(
        errorResponse('MISSING_STATUS', 'status is required')
      );
    }

    if (!companyId) {
      return reply.code(400).send(
        errorResponse('MISSING_COMPANY_ID', 'companyId is required')
      );
    }

    const user = await usersService.updateUserStatus(adminId, id, companyId, status, context);

    return reply.code(200).send(
      successResponse({ user }, 'User status updated successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to update user status');

    // Handle specific errors
    if (error.statusCode === 404 || error.code === 'USER_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('USER_NOT_FOUND', 'User not found')
      );
    }

    if (error.message && error.message.includes('Invalid')) {
      return reply.code(400).send(
        errorResponse('INVALID_INPUT', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to update user status')
    );
  }
}

/**
 * POST /api/v1/admin/users/:id/reset-password
 * Force password reset for a user
 */
export async function forcePasswordResetHandler(req, reply) {
  try {
    const { id } = req.params;
    const { companyId } = req.body;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    // Validate required fields
    if (!companyId) {
      return reply.code(400).send(
        errorResponse('MISSING_COMPANY_ID', 'companyId is required')
      );
    }

    const result = await usersService.forcePasswordReset(adminId, id, companyId, context);

    return reply.code(200).send(
      successResponse(result, 'Password reset initiated successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to force password reset');

    // Handle specific errors
    if (error.statusCode === 404 || error.code === 'USER_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('USER_NOT_FOUND', 'User not found')
      );
    }

    if (error.message && error.message.includes('Invalid')) {
      return reply.code(400).send(
        errorResponse('INVALID_INPUT', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to force password reset')
    );
  }
}

/**
 * GET /api/v1/admin/users/:id/sessions
 * Get user sessions
 */
export async function getUserSessionsHandler(req, reply) {
  try {
    const { id } = req.params;
    const { companyId } = req.query;

    // Validate companyId is provided
    if (!companyId) {
      return reply.code(400).send(
        errorResponse('MISSING_COMPANY_ID', 'companyId query parameter is required')
      );
    }

    const sessions = await usersService.getUserSessions(id, companyId);

    return reply.code(200).send(
      successResponse({ sessions }, 'User sessions retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get user sessions');

    if (error.message && error.message.includes('Invalid')) {
      return reply.code(400).send(
        errorResponse('INVALID_INPUT', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve user sessions')
    );
  }
}

/**
 * DELETE /api/v1/admin/users/:id/sessions/:sessionId
 * Revoke a specific user session
 */
export async function revokeUserSessionHandler(req, reply) {
  try {
    const { id, sessionId } = req.params;
    const { companyId } = req.body;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    // Validate required fields
    if (!companyId) {
      return reply.code(400).send(
        errorResponse('MISSING_COMPANY_ID', 'companyId is required')
      );
    }

    const result = await usersService.revokeUserSession(adminId, id, companyId, sessionId, context);

    return reply.code(200).send(
      successResponse(result, 'User session revoked successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to revoke user session');

    // Handle specific errors
    if (error.statusCode === 404 || error.code === 'SESSION_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('SESSION_NOT_FOUND', 'Session not found or already revoked')
      );
    }

    if (error.message && error.message.includes('Invalid')) {
      return reply.code(400).send(
        errorResponse('INVALID_INPUT', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to revoke user session')
    );
  }
}

/**
 * DELETE /api/v1/admin/users/:id/sessions
 * Revoke all user sessions
 */
export async function revokeAllUserSessionsHandler(req, reply) {
  try {
    const { id } = req.params;
    const { companyId } = req.body;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    // Validate required fields
    if (!companyId) {
      return reply.code(400).send(
        errorResponse('MISSING_COMPANY_ID', 'companyId is required')
      );
    }

    const result = await usersService.revokeAllUserSessions(adminId, id, companyId, context);

    return reply.code(200).send(
      successResponse(result, 'All user sessions revoked successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to revoke all user sessions');

    // Handle specific errors
    if (error.statusCode === 404 || error.code === 'USER_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('USER_NOT_FOUND', 'User not found or no active sessions')
      );
    }

    if (error.message && error.message.includes('Invalid')) {
      return reply.code(400).send(
        errorResponse('INVALID_INPUT', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to revoke all user sessions')
    );
  }
}

/**
 * GET /api/v1/admin/users/:id/activity
 * Get user activity logs
 */
export async function getUserActivityHandler(req, reply) {
  try {
    const { id } = req.params;
    const { companyId, ...queryParams } = req.query;

    // Validate companyId is provided
    if (!companyId) {
      return reply.code(400).send(
        errorResponse('MISSING_COMPANY_ID', 'companyId query parameter is required')
      );
    }

    const result = await usersService.getUserActivity(id, companyId, queryParams);

    return reply.code(200).send(
      successResponse(result, 'User activity retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get user activity');

    if (error.message && error.message.includes('Invalid')) {
      return reply.code(400).send(
        errorResponse('INVALID_INPUT', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve user activity')
    );
  }
}
