/**
 * Company Service
 * Business logic for company management
 */

import { prisma } from '../../../config/prisma.js';
import * as companyRepository from './company.repository.js';
import { createAuditLog } from '../../admin/auth/auth.repository.js';
import {
  createCompanySchema,
  updateCompanySchema,
  changeCompanyStatusSchema,
} from '../../../validators/admin.validator.js';

// Valid CompanyStatus enum values from Prisma schema
const VALID_STATUSES = ['PENDING', 'ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED', 'CANCELLED'];

// Valid sort fields (allowlist)
const VALID_SORT_FIELDS = ['createdAt', 'updatedAt', 'name', 'status'];

// Status transition rules
const STATUS_TRANSITIONS = {
  PENDING: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['SUSPENDED', 'ARCHIVED', 'CANCELLED'],
  SUSPENDED: ['ACTIVE', 'CANCELLED'],
  TRIAL: ['ACTIVE', 'CANCELLED'],
  ARCHIVED: ['CANCELLED'],
  CANCELLED: [],
};

/**
 * UUID validation regex
 */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Get list of companies with pagination, search, filter, and sorting
 * @param {Object} query
 * @returns {Promise<Object>}
 */
export async function listCompanies(query) {
  // Parse and validate pagination
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));

  // Parse and validate search
  const search = query.search ? String(query.search).trim() : null;

  // Parse and validate status filter
  let status = null;
  if (query.status) {
    const statusUpper = String(query.status).toUpperCase();
    if (VALID_STATUSES.includes(statusUpper)) {
      status = statusUpper;
    } else {
      throw new Error(`Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`);
    }
  }

  // Parse and validate sorting
  let sortBy = query.sortBy ? String(query.sortBy).toLowerCase() : 'createdAt';
  let sortOrder = query.sortOrder ? String(query.sortOrder).toLowerCase() : 'desc';

  // Validate sortBy against allowlist
  if (!VALID_SORT_FIELDS.includes(sortBy)) {
    sortBy = 'createdAt'; // Default to safe field
  }

  // Validate sortOrder
  if (!['asc', 'desc'].includes(sortOrder)) {
    sortOrder = 'desc'; // Default to descending
  }

  // Get companies from repository
  const { companies, total } = await companyRepository.getCompanies({
    page,
    limit,
    search,
    status,
    sortBy,
    sortOrder,
  });

  // Calculate pagination metadata
  const totalPages = Math.ceil(total / limit);

  return {
    companies,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

/**
 * Get company details by ID
 * @param {string} companyId
 * @returns {Promise<Object>}
 */
export async function getCompanyDetails(companyId) {
  // Validate UUID format
  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Get company from repository
  const company = await companyRepository.getCompanyWithSummary(companyId);

  if (!company) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    error.code = 'COMPANY_NOT_FOUND';
    throw error;
  }

  return company;
}

/**
 * Create a new company
 * @param {string} adminId - Admin UUID
 * @param {Object} data - Company data
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Created company
 */
export async function createCompany(adminId, data, context = {}) {
  // Validate input with Zod
  const validatedData = createCompanySchema.parse(data);

  return await prisma.$transaction(async (tx) => {
    // Check for duplicate company name or email
    const existing = await companyRepository.findExistingCompanyByNameOrEmail(
      { name: validatedData.name, email: validatedData.email },
      tx
    );

    if (existing) {
      const isDuplicateEmail = existing.email.toLowerCase() === validatedData.email.toLowerCase();
      const error = new Error(
        isDuplicateEmail
          ? 'Company with this email already exists'
          : 'Company with this name already exists'
      );
      error.statusCode = 409;
      error.code = 'DUPLICATE_ENTRY';
      throw error;
    }

    // Generate unique slug
    const slug = await companyRepository.generateUniqueSlug(validatedData.name, tx);

    // Create company
    const company = await companyRepository.createCompany(
      {
        ...validatedData,
        slug,
      },
      tx
    );

    // Create audit log inside transaction
    await createAuditLog(
      {
        adminId,
        companyId: company.id,
        action: 'COMPANY_CREATED',
        entityType: 'Company',
        entityId: company.id,
        newValues: {
          name: company.name,
          slug: company.slug,
          email: company.email,
          phone: company.phone,
          status: company.status,
          timezone: company.timezone,
          currency: company.currency,
        },
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
      },
      tx
    );

    return company;
  });
}

/**
 * Update company details
 * @param {string} adminId - Admin UUID
 * @param {string} companyId - Company UUID
 * @param {Object} data - Update data
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated company
 */
export async function updateCompany(adminId, companyId, data, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Validate input with Zod
  const validatedData = updateCompanySchema.parse(data);

  // Check if company exists
  const existing = await companyRepository.getCompanyById(companyId);
  if (!existing) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    error.code = 'COMPANY_NOT_FOUND';
    throw error;
  }

  // Prepare update data (only include provided fields)
  const updateData = {};
  Object.keys(validatedData).forEach((key) => {
    if (validatedData[key] !== undefined) {
      updateData[key] = validatedData[key];
    }
  });

  // Update company
  const company = await companyRepository.updateCompanyById(companyId, updateData);

  // Create audit log
  await createAuditLog({
    adminId,
    companyId: company.id,
    action: 'COMPANY_UPDATED',
    entityType: 'Company',
    entityId: company.id,
    oldValues: existing,
    newValues: updateData,
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return company;
}

/**
 * Change company status
 * @param {string} adminId - Admin UUID
 * @param {string} companyId - Company UUID
 * @param {string} status - New status
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated company
 */
export async function changeCompanyStatus(adminId, companyId, status, context) {
  // Validate UUID format
  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Validate status with Zod
  const { status: validatedStatus } = changeCompanyStatusSchema.parse({ status });

  // Check if company exists
  const existing = await companyRepository.getCompanyById(companyId);
  if (!existing) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    error.code = 'COMPANY_NOT_FOUND';
    throw error;
  }

  // Validate status transition
  const allowedTransitions = STATUS_TRANSITIONS[existing.status] || [];
  if (!allowedTransitions.includes(validatedStatus)) {
    const error = new Error(
      `Invalid status transition from ${existing.status} to ${validatedStatus}. Allowed: ${allowedTransitions.join(', ')}`
    );
    error.statusCode = 400;
    error.code = 'INVALID_STATUS_TRANSITION';
    throw error;
  }

  // Update status
  const result = await companyRepository.updateCompanyStatus(companyId, validatedStatus);

  // Create audit log
  await createAuditLog({
    adminId,
    companyId,
    action: 'COMPANY_STATUS_CHANGED',
    entityType: 'Company',
    entityId: companyId,
    oldValues: { status: result.oldStatus },
    newValues: { status: result.status },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return result;
}

/**
 * Get company users with pagination
 * @param {string} companyId - Company UUID
 * @param {Object} query - Query params (page, limit)
 * @returns {Promise<Object>} Users with pagination
 */
export async function getCompanyUsers(companyId, query) {
  // Validate UUID format
  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Parse and validate pagination
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));

  // Check if company exists
  const company = await companyRepository.getCompanyById(companyId);
  if (!company) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    error.code = 'COMPANY_NOT_FOUND';
    throw error;
  }

  // Get users
  const { users, total } = await companyRepository.getCompanyUsers(companyId, {
    page,
    limit,
  });

  // Calculate pagination metadata
  const totalPages = Math.ceil(total / limit);

  return {
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

/**
 * Get company projects with pagination
 * @param {string} companyId - Company UUID
 * @param {Object} query - Query params (page, limit)
 * @returns {Promise<Object>} Projects with pagination
 */
export async function getCompanyProjects(companyId, query) {
  // Validate UUID format
  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Parse and validate pagination
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));

  // Check if company exists
  const company = await companyRepository.getCompanyById(companyId);
  if (!company) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    error.code = 'COMPANY_NOT_FOUND';
    throw error;
  }

  // Get projects
  const { projects, total } = await companyRepository.getCompanyProjects(companyId, {
    page,
    limit,
  });

  // Calculate pagination metadata
  const totalPages = Math.ceil(total / limit);

  return {
    projects,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

/**
 * Get company activity logs with pagination
 * @param {string} companyId - Company UUID
 * @param {Object} query - Query params (page, limit)
 * @returns {Promise<Object>} Activity logs with pagination
 */
export async function getCompanyActivity(companyId, query) {
  // Validate UUID format
  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Parse and validate pagination
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));

  // Check if company exists
  const company = await companyRepository.getCompanyById(companyId);
  if (!company) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    error.code = 'COMPANY_NOT_FOUND';
    throw error;
  }

  // Get audit logs
  const { logs, total } = await companyRepository.getCompanyAuditLogs(companyId, {
    page,
    limit,
  });

  // Calculate pagination metadata
  const totalPages = Math.ceil(total / limit);

  return {
    logs,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}
