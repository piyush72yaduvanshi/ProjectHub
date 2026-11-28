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
    };

    const company = await companyService.updateCompany(adminId, companyId, req.body, context);

    return reply.code(200).send(
      successResponse({ company }, 'Company updated successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to update company');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', error.errors[0]?.message || 'Validation failed')
      );
    }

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
    const { status } = req.body;
    const adminId = req.admin.id;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const company = await companyService.changeCompanyStatus(adminId, companyId, status, context);

    return reply.code(200).send(
      successResponse({ company }, 'Company status changed successfully')
    );
  } catch (error) {
    req.log.error({ error }, 'Failed to change company status');

    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('VALIDATION_ERROR', error.errors[0]?.message || 'Invalid status value')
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
    if (error.message && error.message.includes('Invalid company ID format')) {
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
 * GET /api/v1/admin/companies/:companyId/users
 * List company users with pagination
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
      errorResponse('INTERNAL_SERVER_ERROR', 'Failed to retrieve company users')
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
