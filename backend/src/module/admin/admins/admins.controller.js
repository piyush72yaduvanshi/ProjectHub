import * as adminsService from './admins.service.js';
import { successResponse } from '../../../utils/response.js';

/**
 * List admins handler
 * GET /api/v1/admin/admins
 */
export const listAdminsHandler = async (request, reply) => {
  try {
    const result = await adminsService.listAdmins(request.query);

    return reply.code(200).send(
      successResponse(result, 'Admins retrieved successfully')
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
    request.log.error(error, 'List admins handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred while retrieving admins',
    });
  }
};

/**
 * Create admin handler
 * POST /api/v1/admin/admins
 */
export const createAdminHandler = async (request, reply) => {
  try {
    const context = {
      ipAddress: request.ip || request.headers['x-forwarded-for'] || request.socket.remoteAddress,
      userAgent: request.headers['user-agent'],
    };

    const admin = await adminsService.createAdmin(
      request.body,
      request.admin.id,
      context
    );

    return reply.code(201).send(
      successResponse(admin, 'Admin created successfully')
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
    request.log.error(error, 'Create admin handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred while creating admin',
    });
  }
};

/**
 * Update admin handler
 * PATCH /api/v1/admin/admins/:id
 */
export const updateAdminHandler = async (request, reply) => {
  try {
    const context = {
      ipAddress: request.ip || request.headers['x-forwarded-for'] || request.socket.remoteAddress,
      userAgent: request.headers['user-agent'],
    };

    const admin = await adminsService.updateAdmin(
      request.params.id,
      request.body,
      request.admin.id,
      context
    );

    return reply.code(200).send(
      successResponse(admin, 'Admin updated successfully')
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
    request.log.error(error, 'Update admin handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred while updating admin',
    });
  }
};

/**
 * Update admin status handler
 * PATCH /api/v1/admin/admins/:id/status
 */
export const updateAdminStatusHandler = async (request, reply) => {
  try {
    const context = {
      ipAddress: request.ip || request.headers['x-forwarded-for'] || request.socket.remoteAddress,
      userAgent: request.headers['user-agent'],
    };

    const admin = await adminsService.updateAdminStatus(
      request.params.id,
      request.body,
      request.admin.id,
      context
    );

    return reply.code(200).send(
      successResponse(admin, 'Admin status updated successfully')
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
    request.log.error(error, 'Update admin status handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred while updating admin status',
    });
  }
};

/**
 * Update admin role handler
 * PATCH /api/v1/admin/admins/:id/role
 */
export const updateAdminRoleHandler = async (request, reply) => {
  try {
    const context = {
      ipAddress: request.ip || request.headers['x-forwarded-for'] || request.socket.remoteAddress,
      userAgent: request.headers['user-agent'],
    };

    const admin = await adminsService.updateAdminRole(
      request.params.id,
      request.body,
      request.admin.id,
      context
    );

    return reply.code(200).send(
      successResponse(admin, 'Admin role updated successfully')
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
    request.log.error(error, 'Update admin role handler error');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'An error occurred while updating admin role',
    });
  }
};
