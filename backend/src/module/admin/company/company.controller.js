/**
 * Company Controller
 * HTTP request handlers for company management
 */

import * as companyService from './company.service.js';
import { successResponse, errorResponse } from '../../../utils/response.js';

/**
 * GET /api/v1/admin/companies
 * List companies with pagination, search, filter, and sorting
 */
export async function listCompaniesHandler(req, reply) {
  try {
    const result = await companyService.listCompanies(req.query);

    return reply.code(200).send(
      successResponse(result, 'Companies retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to list companies');

    // Check if it's a validation error
    if (error.message && error.message.includes('Invalid status')) {
      return reply.code(400).send(
        errorResponse('INVALID_STATUS', error.message)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve companies')
    );
  }
}

/**
 * GET /api/v1/admin/companies/:companyId
 * Get company details by ID
 */
export async function getCompanyDetailsHandler(req, reply) {
  try {
    const { companyId } = req.params;
    const company = await companyService.getCompanyDetails(companyId);

    return reply.code(200).send(
      successResponse({ company }, 'Company details retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get company details');

    // Handle specific errors
    if (error.statusCode === 404 || error.code === 'COMPANY_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('COMPANY_NOT_FOUND', 'Company not found')
      );
    }

    if (error.message && error.message.includes('Invalid company ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_COMPANY_ID', 'Invalid company ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve company details')
    );
  }
}

/**
 * POST /api/v1/admin/companies
 * Create a new company
 */
export async function createCompanyHandler(req, reply) {
  try {
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id,
    };

    const company = await companyService.createCompany(adminId, req.body, context);

    return reply.code(201).send(
      successResponse({ company }, 'Company created successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to create company');

    // Handle Zod validation errors (Zod v4 uses .issues; v3 used .errors)
    if (error.name === 'ZodError') {
      const issues = error.issues || error.errors || [];
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Validation failed')
      );
    }

    // Handle service-level duplicate conflict errors
    if (error.statusCode === 409 || error.code === 'DUPLICATE_ENTRY') {
      return reply.code(409).send(
        errorResponse('DUPLICATE_ENTRY', error.message || 'Company already exists')
      );
    }

    // Handle Prisma unique constraint errors
    if (error.code === 'P2002') {
      const field = error.meta?.target?.[0] || 'field';
      return reply.code(409).send(
        errorResponse('DUPLICATE_ENTRY', `Company with this ${field} already exists`)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to create company')
    );
  }
}

/**
 * PATCH /api/v1/admin/companies/:companyId
 * Update company details
 */
export async function updateCompanyHandler(req, reply) {
  try {
    const { companyId } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id,
    };

    const company = await companyService.updateCompany(adminId, companyId, req.body, context);

    return reply.code(200).send(
      successResponse({ company }, 'Company updated successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to update company');

    // Handle Zod validation errors (Zod v4 uses .issues; v3 used .errors)
    if (error.name === 'ZodError') {
      const issues = error.issues || error.errors || [];
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Validation failed')
      );
    }

    // Handle service-level validation errors (e.g., empty update payload)
    if (error.statusCode === 400 && error.code === 'VALIDATION_ERROR') {
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', error.message || 'Validation failed')
      );
    }

    // Handle not found
    if (error.statusCode === 404 || error.code === 'COMPANY_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('COMPANY_NOT_FOUND', 'Company not found')
      );
    }

    // Handle invalid UUID
    if (error.code === 'INVALID_COMPANY_ID' || (error.message && error.message.includes('Invalid company ID format'))) {
      return reply.code(400).send(
        errorResponse('INVALID_COMPANY_ID', 'Invalid company ID format')
      );
    }

    // Handle service-level duplicate conflict errors
    if (error.statusCode === 409 || error.code === 'DUPLICATE_ENTRY') {
      return reply.code(409).send(
        errorResponse('DUPLICATE_ENTRY', error.message || 'Company already exists')
      );
    }

    // Handle Prisma unique constraint errors
    if (error.code === 'P2002') {
      const field = error.meta?.target?.[0] || 'field';
      return reply.code(409).send(
        errorResponse('DUPLICATE_ENTRY', `Company with this ${field} already exists`)
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to update company')
    );
  }
}

/**
 * PATCH /api/v1/admin/companies/:companyId/status
 * Change company status
 */
export async function changeCompanyStatusHandler(req, reply) {
  try {
    const { companyId } = req.params;
    const { status, reason } = req.body || {};
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id,
    };

    const company = await companyService.changeCompanyStatus(
      adminId,
      companyId,
      { status, reason },
      context
    );

    return reply.code(200).send(
      successResponse({ company }, 'Company status changed successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to change company status');

    // Handle Zod validation errors (Zod v4 uses .issues; v3 used .errors)
    if (error.name === 'ZodError') {
      const issues = error.issues || error.errors || [];
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Invalid status value')
      );
    }

    // Handle status conflict / duplicate status update
    if (error.statusCode === 409 || error.code === 'STATUS_CONFLICT') {
      return reply.code(409).send(
        errorResponse('STATUS_CONFLICT', error.message)
      );
    }

    // Handle invalid status transition
    if (error.code === 'INVALID_STATUS_TRANSITION') {
      return reply.code(400).send(
        errorResponse('INVALID_STATUS_TRANSITION', error.message)
      );
    }

    // Handle not found
    if (error.statusCode === 404 || error.code === 'COMPANY_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('COMPANY_NOT_FOUND', 'Company not found')
      );
    }

    // Handle invalid UUID
    if (error.code === 'INVALID_COMPANY_ID' || (error.message && error.message.includes('Invalid company ID format'))) {
      return reply.code(400).send(
        errorResponse('INVALID_COMPANY_ID', 'Invalid company ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to change company status')
    );
  }
}

/**
 * Shared error handler for archive/restore lifecycle endpoints
 */
function handleLifecycleError(error, req, reply, fallbackMessage) {
  req.log.error({ error }, fallbackMessage);

  if (error.name === 'ZodError') {
    const issues = error.issues || error.errors || [];
    return reply.code(400).send(
      errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Validation failed')
    );
  }

  if (error.statusCode === 409 || error.code === 'STATUS_CONFLICT' || error.code === 'DEPENDENCY_CONFLICT') {
    return reply.code(409).send(
      errorResponse(error.code || 'STATUS_CONFLICT', error.message)
    );
  }

  if (error.code === 'INVALID_STATUS_TRANSITION') {
    return reply.code(400).send(
      errorResponse('INVALID_STATUS_TRANSITION', error.message)
    );
  }

  if (error.statusCode === 404 || error.code === 'COMPANY_NOT_FOUND') {
    return reply.code(404).send(
      errorResponse('COMPANY_NOT_FOUND', 'Company not found')
    );
  }

  if (error.code === 'INVALID_COMPANY_ID' || (error.message && error.message.includes('Invalid company ID format'))) {
    return reply.code(400).send(
      errorResponse('INVALID_COMPANY_ID', 'Invalid company ID format')
    );
  }

  return reply.code(500).send(
    errorResponse('INTERNAL_SERVER_ERROR', fallbackMessage)
  );
}

/**
 * POST /api/v1/admin/companies/:companyId/archive
 * Archive an eligible company
 */
export async function archiveCompanyHandler(req, reply) {
  try {
    const { companyId } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id,
    };

    const company = await companyService.archiveCompany(
      adminId,
      companyId,
      req.body || {},
      context
    );

    return reply.code(200).send(
      successResponse({ company }, 'Company archived successfully')
    );
  } catch (error) {
    return handleLifecycleError(error, req, reply, 'Failed to archive company');
  }
}

/**
 * POST /api/v1/admin/companies/:companyId/restore
 * Restore an archived company
 */
export async function restoreCompanyHandler(req, reply) {
  try {
    const { companyId } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id,
    };

    const company = await companyService.restoreCompany(
      adminId,
      companyId,
      req.body || {},
      context
    );

    return reply.code(200).send(
      successResponse({ company }, 'Company restored successfully')
    );
  } catch (error) {
    return handleLifecycleError(error, req, reply, 'Failed to restore company');
  }
}

/**
 * GET /api/v1/admin/companies/:companyId/users
 * List company users with pagination, search, role/status filters, and sorting
 */
export async function listCompanyUsersHandler(req, reply) {
  try {
    const { companyId } = req.params;
    const result = await companyService.getCompanyUsers(companyId, req.query);

    return reply.code(200).send(
      successResponse(result, 'Company users retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to list company users');

    if (error.statusCode === 404 || error.code === 'COMPANY_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('COMPANY_NOT_FOUND', 'Company not found')
      );
    }

    if (error.code === 'VALIDATION_ERROR') {
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', error.message)
      );
    }

    if (
      error.code === 'INVALID_COMPANY_ID' ||
      (error.message && error.message.includes('Invalid company ID format'))
    ) {
      return reply.code(400).send(
        errorResponse('INVALID_COMPANY_ID', 'Invalid company ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve company users')
    );
  }
}

/**
 * GET /api/v1/admin/companies/:companyId/users/:userId
 * Get individual company user details
 */
export async function getCompanyUserDetailsHandler(req, reply) {
  try {
    const { companyId, userId } = req.params;
    const user = await companyService.getCompanyUserDetails(companyId, userId);

    return reply.code(200).send(
      successResponse({ user }, 'Company user details retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get company user details');

    if (error.code === 'USER_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('USER_NOT_FOUND', 'User not found in this company')
      );
    }

    if (error.statusCode === 404 || error.code === 'COMPANY_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('COMPANY_NOT_FOUND', 'Company not found')
      );
    }

    if (error.code === 'INVALID_COMPANY_ID') {
      return reply.code(400).send(
        errorResponse('INVALID_COMPANY_ID', 'Invalid company ID format')
      );
    }

    if (error.code === 'INVALID_USER_ID') {
      return reply.code(400).send(
        errorResponse('INVALID_USER_ID', 'Invalid user ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve company user details')
    );
  }
}

/**
 * PATCH /api/v1/admin/companies/:companyId/users/:userId/status
 * Change a company user's account status (Suspend, Deactivate, Reactivate)
 */
export async function changeCompanyUserStatusHandler(req, reply) {
  try {
    const { companyId, userId } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id,
    };

    const user = await companyService.changeCompanyUserStatus(
      adminId,
      companyId,
      userId,
      req.body || {},
      context
    );

    return reply.code(200).send(
      successResponse({ user }, 'Company user status updated successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to update company user status');

    if (error.name === 'ZodError') {
      const issues = error.issues || error.errors || [];
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Invalid status value')
      );
    }

    if (error.statusCode === 409 || error.code === 'STATUS_CONFLICT') {
      return reply.code(409).send(
        errorResponse('STATUS_CONFLICT', error.message)
      );
    }

    if (error.code === 'INVALID_STATUS_TRANSITION') {
      return reply.code(400).send(
        errorResponse('INVALID_STATUS_TRANSITION', error.message)
      );
    }

    if (error.code === 'USER_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('USER_NOT_FOUND', 'User not found in this company')
      );
    }

    if (error.statusCode === 404 || error.code === 'COMPANY_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('COMPANY_NOT_FOUND', 'Company not found')
      );
    }

    if (error.code === 'INVALID_COMPANY_ID') {
      return reply.code(400).send(
        errorResponse('INVALID_COMPANY_ID', 'Invalid company ID format')
      );
    }

    if (error.code === 'INVALID_USER_ID') {
      return reply.code(400).send(
        errorResponse('INVALID_USER_ID', 'Invalid user ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to update company user status')
    );
  }
}

/**
 * PATCH /api/v1/admin/companies/:companyId/users/:userId/role
 * Assign / update tenant roles for a company user
 */
export async function assignCompanyUserRolesHandler(req, reply) {
  try {
    const { companyId, userId } = req.params;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id,
    };

    const user = await companyService.assignCompanyUserRoles(
      adminId,
      companyId,
      userId,
      req.body || {},
      context
    );

    return reply.code(200).send(
      successResponse({ user }, 'Company user roles updated successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to update company user roles');

    if (error.name === 'ZodError') {
      const issues = error.issues || error.errors || [];
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', issues[0]?.message || 'Invalid role assignment payload')
      );
    }

    if (error.statusCode === 409 || error.code === 'ROLE_ASSIGNMENT_CONFLICT') {
      return reply.code(409).send(
        errorResponse('ROLE_ASSIGNMENT_CONFLICT', error.message)
      );
    }

    if (error.code === 'INVALID_ROLE') {
      return reply.code(400).send(
        errorResponse('INVALID_ROLE', error.message)
      );
    }

    if (error.code === 'USER_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('USER_NOT_FOUND', 'User not found in this company')
      );
    }

    if (error.statusCode === 404 || error.code === 'COMPANY_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('COMPANY_NOT_FOUND', 'Company not found')
      );
    }

    if (error.code === 'INVALID_COMPANY_ID') {
      return reply.code(400).send(
        errorResponse('INVALID_COMPANY_ID', 'Invalid company ID format')
      );
    }

    if (error.code === 'INVALID_USER_ID') {
      return reply.code(400).send(
        errorResponse('INVALID_USER_ID', 'Invalid user ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to update company user roles')
    );
  }
}

/**
 * GET /api/v1/admin/companies/:companyId/projects
 * List company projects with pagination
 */
export async function listCompanyProjectsHandler(req, reply) {
  try {
    const { companyId } = req.params;
    const result = await companyService.getCompanyProjects(companyId, req.query);

    return reply.code(200).send(
      successResponse(result, 'Company projects retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to list company projects');

    // Handle not found
    if (error.statusCode === 404 || error.code === 'COMPANY_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('COMPANY_NOT_FOUND', 'Company not found')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid company ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_COMPANY_ID', 'Invalid company ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve company projects')
    );
  }
}

/**
 * GET /api/v1/admin/companies/:companyId/activity
 * Get company activity logs with pagination
 */
export async function getCompanyActivityHandler(req, reply) {
  try {
    const { companyId } = req.params;
    const result = await companyService.getCompanyActivity(companyId, req.query);

    return reply.code(200).send(
      successResponse(result, 'Company activity retrieved successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to get company activity');

    // Handle not found
    if (error.statusCode === 404 || error.code === 'COMPANY_NOT_FOUND') {
      return reply.code(404).send(
        errorResponse('COMPANY_NOT_FOUND', 'Company not found')
      );
    }

    // Handle invalid UUID
    if (error.message && error.message.includes('Invalid company ID format')) {
      return reply.code(400).send(
        errorResponse('INVALID_COMPANY_ID', 'Invalid company ID format')
      );
    }

    return reply.code(500).send(
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve company activity')
    );
  }
}
