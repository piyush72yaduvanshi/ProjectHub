import * as authService from './auth.service.js';
import { adminLoginSchema, refreshTokenSchema } from '../../../validators/admin.validator.js';
import { successResponse } from '../../../utils/response.js';

/**
 * Admin login handler
 * POST /api/v1/admin/auth/login
 */
export const loginHandler = async (request, reply) => {
  try {
    // Validate request body
    const validatedData = adminLoginSchema.parse(request.body);
    
    // Extract context from request
    const context = {
      ipAddress: request.ip || request.headers['x-forwarded-for'] || request.socket.remoteAddress,
      userAgent: request.headers['user-agent'],
    };

    // Call service
    const result = await authService.login(
      validatedData.email,
      validatedData.password,
      context
    );

    // Return success response
    return reply.code(200).send(
      successResponse(result, 'Login successful')
    );
  } catch (error) {
    // Handle validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: error.errors[0].message,
        errors: error.errors,
      });
    }

    // Handle service errors with statusCode
    if (error.statusCode) {
      return reply.code(error.statusCode).send({
        success: false,
        code: error.code || 'ERROR',
        message: error.message,
      });
    }

    // Handle unexpected errors
    request.log.error(error, 'Login handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred during login',
    });
  }
};

/**
 * Refresh access token handler
 * POST /api/v1/admin/auth/refresh
 */
export const refreshHandler = async (request, reply) => {
  try {
    // Validate request body
    const validatedData = refreshTokenSchema.parse(request.body);

    // Call service
    const result = await authService.refreshAccessToken(validatedData.refreshToken);

    // Return success response
    return reply.code(200).send(
      successResponse(result, 'Access token refreshed')
    );
  } catch (error) {
    // Handle validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: error.errors[0].message,
        errors: error.errors,
      });
    }

    // Handle service errors with statusCode
    if (error.statusCode) {
      return reply.code(error.statusCode).send({
        success: false,
        code: error.code || 'ERROR',
        message: error.message,
      });
    }

    // Handle unexpected errors
    request.log.error(error, 'Refresh handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred during token refresh',
    });
  }
};

/**
 * Admin logout handler
 * POST /api/v1/admin/auth/logout
 * Requires authentication
 */
export const logoutHandler = async (request, reply) => {
  try {
    // Validate request body
    const validatedData = refreshTokenSchema.parse(request.body);

    // Extract context
    const context = {
      ipAddress: request.ip || request.headers['x-forwarded-for'] || request.socket.remoteAddress,
      userAgent: request.headers['user-agent'],
    };

    // Call service (adminId from requireAdmin middleware)
    const result = await authService.logout(
      request.admin.id,
      validatedData.refreshToken,
      context
    );

    // Return success response
    return reply.code(200).send({
      success: true,
      message: result.message,
    });
  } catch (error) {
    // Handle validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: error.errors[0].message,
        errors: error.errors,
      });
    }

    // Handle service errors with statusCode
    if (error.statusCode) {
      return reply.code(error.statusCode).send({
        success: false,
        code: error.code || 'ERROR',
        message: error.message,
      });
    }

    // Handle unexpected errors
    request.log.error(error, 'Logout handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred during logout',
    });
  }
};

/**
 * Get admin profile handler
 * GET /api/v1/admin/auth/me
 * Requires authentication
 */
export const profileHandler = async (request, reply) => {
  try {
    // Call service (adminId from requireAdmin middleware)
    const profile = await authService.getProfile(request.admin.id);

    // Return success response
    return reply.code(200).send(
      successResponse(profile, 'Profile retrieved successfully')
    );
  } catch (error) {
    // Handle service errors with statusCode
    if (error.statusCode) {
      return reply.code(error.statusCode).send({
        success: false,
        code: error.code || 'ERROR',
        message: error.message,
      });
    }

    // Handle unexpected errors
    request.log.error(error, 'Profile handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred while retrieving profile',
    });
  }
};

/**
 * Change password handler
 * PATCH /api/v1/admin/auth/change-password
 * Requires authentication
 */
export const changePasswordHandler = async (request, reply) => {
  try {
    const context = {
      ipAddress: request.ip || request.headers['x-forwarded-for'] || request.socket.remoteAddress,
      userAgent: request.headers['user-agent'],
    };

    const { changeAdminPasswordSchema } = await import('../../../validators/admin.validator.js');
    const validatedData = changeAdminPasswordSchema.parse(request.body);

    const result = await authService.changePassword(
      request.admin.id,
      validatedData,
      context
    );

    return reply.code(200).send({
      success: true,
      message: result.message,
    });
  } catch (error) {
    // Handle validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: error.errors[0].message,
        errors: error.errors,
      });
    }

    // Handle service errors with statusCode
    if (error.statusCode) {
      return reply.code(error.statusCode).send({
        success: false,
        code: error.code || 'ERROR',
        message: error.message,
      });
    }

    // Handle unexpected errors
    request.log.error(error, 'Change password handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred while changing password',
    });
  }
};

/**
 * Get admin sessions handler
 * GET /api/v1/admin/admins/:id/sessions
 * Requires authentication
 */
export const getAdminSessionsHandler = async (request, reply) => {
  try {
    const sessions = await authService.getAdminSessions(
      request.params.id,
      request.admin
    );

    return reply.code(200).send(
      successResponse({ sessions }, 'Sessions retrieved successfully')
    );
  } catch (error) {
    // Handle validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: error.errors[0].message,
        errors: error.errors,
      });
    }

    // Handle service errors with statusCode
    if (error.statusCode) {
      return reply.code(error.statusCode).send({
        success: false,
        code: error.code || 'ERROR',
        message: error.message,
      });
    }

    // Handle unexpected errors
    request.log.error(error, 'Get admin sessions handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred while retrieving sessions',
    });
  }
};

/**
 * Revoke admin session handler
 * DELETE /api/v1/admin/admins/:id/sessions/:sessionId
 * Requires authentication
 */
export const revokeAdminSessionHandler = async (request, reply) => {
  try {
    const context = {
      ipAddress: request.ip || request.headers['x-forwarded-for'] || request.socket.remoteAddress,
      userAgent: request.headers['user-agent'],
    };

    const result = await authService.revokeAdminSession(
      request.params.id,
      request.params.sessionId,
      request.admin,
      context
    );

    return reply.code(200).send({
      success: true,
      message: result.message,
    });
  } catch (error) {
    // Handle validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: error.errors[0].message,
        errors: error.errors,
      });
    }

    // Handle service errors with statusCode
    if (error.statusCode) {
      return reply.code(error.statusCode).send({
        success: false,
        code: error.code || 'ERROR',
        message: error.message,
      });
    }

    // Handle unexpected errors
    request.log.error(error, 'Revoke admin session handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred while revoking session',
    });
  }
};
