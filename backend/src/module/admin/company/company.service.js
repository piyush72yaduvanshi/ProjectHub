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
  companyLifecycleReasonSchema,
  changeCompanyUserStatusSchema,
  assignCompanyUserRolesSchema,
} from '../../../validators/admin.validator.js';

// Valid CompanyStatus enum values from Prisma schema
const VALID_STATUSES = ['PENDING', 'ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED', 'CANCELLED'];

// Valid sort fields (allowlist)
const VALID_SORT_FIELDS = ['createdAt', 'updatedAt', 'name', 'status'];

// Valid UserStatus enum values from Prisma schema
const VALID_USER_STATUSES = ['INVITED', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'];

// Valid user sort fields (allowlist)
const VALID_USER_SORT_FIELDS = ['createdAt', 'name', 'email', 'status', 'lastLoginAt'];

// Allowed user account status transitions
const USER_STATUS_TRANSITIONS = {
  ACTIVE: ['SUSPENDED', 'INACTIVE'],
  SUSPENDED: ['ACTIVE', 'INACTIVE'],
  INACTIVE: ['ACTIVE'],
  INVITED: [],
  DELETED: [],
};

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
        requestId: context.requestId || null,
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
export async function updateCompany(adminId, companyId, data, context = {}) {
  // Validate UUID format
  if (!UUID_REGEX.test(companyId)) {
    const error = new Error('Invalid company ID format');
    error.statusCode = 400;
    error.code = 'INVALID_COMPANY_ID';
    throw error;
  }

  // Validate input with Zod (only editable fields are parsed, preventing mass assignment)
  const validatedData = updateCompanySchema.parse(data);

  // Prepare update data (only include provided fields)
  const updateData = {};
  Object.keys(validatedData).forEach((key) => {
    if (validatedData[key] !== undefined) {
      updateData[key] = validatedData[key];
    }
  });

  if (Object.keys(updateData).length === 0) {
    const error = new Error('At least one editable field must be provided');
    error.statusCode = 400;
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  return await prisma.$transaction(async (tx) => {
    // Check if company exists
    const existing = await companyRepository.getCompanyById(companyId, tx);
    if (!existing) {
      const error = new Error('Company not found');
      error.statusCode = 404;
      error.code = 'COMPANY_NOT_FOUND';
      throw error;
    }

    // Check duplicate name or email excluding current company
    if (updateData.name !== undefined || updateData.email !== undefined) {
      const duplicate = await companyRepository.findExistingCompanyByNameOrEmail(
        {
          name: updateData.name,
          email: updateData.email,
          excludeCompanyId: companyId,
        },
        tx
      );

      if (duplicate) {
        const isDuplicateEmail =
          updateData.email !== undefined &&
          duplicate.email.toLowerCase() === updateData.email.toLowerCase();
        const error = new Error(
          isDuplicateEmail
            ? 'Company with this email already exists'
            : 'Company with this name already exists'
        );
        error.statusCode = 409;
        error.code = 'DUPLICATE_ENTRY';
        throw error;
      }
    }

    // Compute only fields that actually changed
    const changedOldValues = {};
    const changedNewValues = {};
    Object.keys(updateData).forEach((key) => {
      if (updateData[key] !== existing[key]) {
        changedOldValues[key] = existing[key];
        changedNewValues[key] = updateData[key];
      }
    });

    // If nothing actually changed, return existing record without writing an empty audit log
    if (Object.keys(changedNewValues).length === 0) {
      return existing;
    }

    // Update company
    const company = await companyRepository.updateCompanyById(companyId, changedNewValues, tx);

    // Create audit log with only changed fields
    await createAuditLog(
      {
        adminId,
        companyId: company.id,
        action: 'COMPANY_UPDATED',
        entityType: 'Company',
        entityId: company.id,
        oldValues: changedOldValues,
        newValues: changedNewValues,
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
        requestId: context.requestId || null,
      },
      tx
    );

    return company;
  });
}

/**
 * Determine semantic audit action for company status change
 */
function getStatusAuditAction(oldStatus, newStatus) {
  if (newStatus === 'ACTIVE') {
    return oldStatus === 'SUSPENDED' ? 'COMPANY_REACTIVATED' : 'COMPANY_ACTIVATED';
  }
  if (newStatus === 'SUSPENDED') return 'COMPANY_SUSPENDED';
  if (newStatus === 'ARCHIVED') return 'COMPANY_ARCHIVED';
  if (newStatus === 'CANCELLED') return 'COMPANY_CANCELLED';
  return 'COMPANY_STATUS_CHANGED';
}

/**
 * Change company status
 * @param {string} adminId - Admin UUID
 * @param {string} companyId - Company UUID
 * @param {Object|string} payload - { status, reason } or status string
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated company
 */
export async function changeCompanyStatus(adminId, companyId, payload, context = {}) {
  // Validate UUID format
  if (!UUID_REGEX.test(companyId)) {
    const error = new Error('Invalid company ID format');
    error.statusCode = 400;
    error.code = 'INVALID_COMPANY_ID';
    throw error;
  }

  const input = typeof payload === 'string' ? { status: payload } : (payload || {});
  const { status: validatedStatus, reason } = changeCompanyStatusSchema.parse(input);

  return await prisma.$transaction(async (tx) => {
    // Check if company exists
    const existing = await companyRepository.getCompanyById(companyId, tx);
    if (!existing) {
      const error = new Error('Company not found');
      error.statusCode = 404;
      error.code = 'COMPANY_NOT_FOUND';
      throw error;
    }

    // Prevent duplicate / unnecessary status updates
    if (existing.status === validatedStatus) {
      const error = new Error(`Company is already in ${validatedStatus} status`);
      error.statusCode = 409;
      error.code = 'STATUS_CONFLICT';
      throw error;
    }

    // Validate status transition
    const allowedTransitions = STATUS_TRANSITIONS[existing.status] || [];
    if (!allowedTransitions.includes(validatedStatus)) {
      const error = new Error(
        `Invalid status transition from ${existing.status} to ${validatedStatus}. Allowed: ${allowedTransitions.join(', ') || 'none'}`
      );
      error.statusCode = 400;
      error.code = 'INVALID_STATUS_TRANSITION';
      throw error;
    }

    // Update status with optimistic concurrency check
    const updated = await companyRepository.updateCompanyStatus(
      companyId,
      validatedStatus,
      existing.status,
      tx
    );

    if (!updated) {
      const error = new Error('Company status was modified concurrently. Please refresh and try again.');
      error.statusCode = 409;
      error.code = 'STATUS_CONFLICT';
      throw error;
    }

    // Create audit log atomically
    await createAuditLog(
      {
        adminId,
        companyId,
        action: getStatusAuditAction(existing.status, validatedStatus),
        entityType: 'Company',
        entityId: companyId,
        oldValues: { status: existing.status },
        newValues: {
          status: updated.status,
          ...(reason ? { reason } : {}),
        },
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
        requestId: context.requestId || null,
      },
      tx
    );

    return updated;
  });
}

/**
 * Archive an eligible company (ACTIVE -> ARCHIVED)
 * Checks for active subscriptions or ongoing projects before archiving.
 * @param {string} adminId - Admin UUID
 * @param {string} companyId - Company UUID
 * @param {Object} payload - { reason }
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Archived company
 */
export async function archiveCompany(adminId, companyId, payload = {}, context = {}) {
  if (!UUID_REGEX.test(companyId)) {
    const error = new Error('Invalid company ID format');
    error.statusCode = 400;
    error.code = 'INVALID_COMPANY_ID';
    throw error;
  }

  const { reason } = companyLifecycleReasonSchema.parse(payload || {});

  return await prisma.$transaction(async (tx) => {
    const existing = await companyRepository.getCompanyById(companyId, tx);
    if (!existing) {
      const error = new Error('Company not found');
      error.statusCode = 404;
      error.code = 'COMPANY_NOT_FOUND';
      throw error;
    }

    if (existing.status === 'ARCHIVED') {
      const error = new Error('Company is already archived');
      error.statusCode = 409;
      error.code = 'STATUS_CONFLICT';
      throw error;
    }

    const allowedTransitions = STATUS_TRANSITIONS[existing.status] || [];
    if (!allowedTransitions.includes('ARCHIVED')) {
      const error = new Error(
        `Cannot archive company with status ${existing.status}. Only ACTIVE companies can be archived.`
      );
      error.statusCode = 400;
      error.code = 'INVALID_STATUS_TRANSITION';
      throw error;
    }

    // Check active dependencies (active/trialing subscriptions and ongoing projects)
    const { activeSubscriptions, ongoingProjects } =
      await companyRepository.getCompanyArchiveBlockers(companyId, tx);

    if (activeSubscriptions > 0 || ongoingProjects > 0) {
      const parts = [];
      if (activeSubscriptions > 0) {
        parts.push(`${activeSubscriptions} active subscription(s)`);
      }
      if (ongoingProjects > 0) {
        parts.push(`${ongoingProjects} ongoing project(s)`);
      }
      const error = new Error(
        `Cannot archive company because it has ${parts.join(' and ')}.`
      );
      error.statusCode = 409;
      error.code = 'DEPENDENCY_CONFLICT';
      throw error;
    }

    const archived = await companyRepository.updateCompanyStatus(
      companyId,
      'ARCHIVED',
      existing.status,
      tx
    );

    if (!archived) {
      const error = new Error(
        'Company status was modified concurrently. Please refresh and try again.'
      );
      error.statusCode = 409;
      error.code = 'STATUS_CONFLICT';
      throw error;
    }

    await createAuditLog(
      {
        adminId,
        companyId,
        action: 'COMPANY_ARCHIVED',
        entityType: 'Company',
        entityId: companyId,
        oldValues: { status: existing.status },
        newValues: {
          status: 'ARCHIVED',
          ...(reason ? { reason } : {}),
        },
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
        requestId: context.requestId || null,
      },
      tx
    );

    return archived;
  });
}

/**
 * Restore an archived company (ARCHIVED -> ACTIVE)
 * Does not automatically reactivate subscriptions or alter project states.
 * @param {string} adminId - Admin UUID
 * @param {string} companyId - Company UUID
 * @param {Object} payload - { reason }
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Restored company
 */
export async function restoreCompany(adminId, companyId, payload = {}, context = {}) {
  if (!UUID_REGEX.test(companyId)) {
    const error = new Error('Invalid company ID format');
    error.statusCode = 400;
    error.code = 'INVALID_COMPANY_ID';
    throw error;
  }

  const { reason } = companyLifecycleReasonSchema.parse(payload || {});

  return await prisma.$transaction(async (tx) => {
    const existing = await companyRepository.getCompanyById(companyId, tx);
    if (!existing) {
      const error = new Error('Company not found');
      error.statusCode = 404;
      error.code = 'COMPANY_NOT_FOUND';
      throw error;
    }

    if (existing.status !== 'ARCHIVED') {
      const error = new Error(
        `Only ARCHIVED companies can be restored. Current status: ${existing.status}`
      );
      error.statusCode = 409;
      error.code = 'STATUS_CONFLICT';
      throw error;
    }

    const restoredStatus = 'ACTIVE';
    const restored = await companyRepository.updateCompanyStatus(
      companyId,
      restoredStatus,
      'ARCHIVED',
      tx
    );

    if (!restored) {
      const error = new Error(
        'Company status was modified concurrently. Please refresh and try again.'
      );
      error.statusCode = 409;
      error.code = 'STATUS_CONFLICT';
      throw error;
    }

    await createAuditLog(
      {
        adminId,
        companyId,
        action: 'COMPANY_RESTORED',
        entityType: 'Company',
        entityId: companyId,
        oldValues: { status: 'ARCHIVED' },
        newValues: {
          status: restoredStatus,
          ...(reason ? { reason } : {}),
        },
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
        requestId: context.requestId || null,
      },
      tx
    );

    return restored;
  });
}

/**
 * Get company users with pagination, search, role/status filters, and sorting
 * @param {string} companyId - Company UUID
 * @param {Object} query - Query params
 * @returns {Promise<Object>} Company context, users, roles, and pagination
 */
export async function getCompanyUsers(companyId, query = {}) {
  if (!UUID_REGEX.test(companyId)) {
    const error = new Error('Invalid company ID format');
    error.statusCode = 400;
    error.code = 'INVALID_COMPANY_ID';
    throw error;
  }

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const search = query.search ? String(query.search).trim() : null;
  const role = query.role ? String(query.role).trim() : null;

  let status = null;
  if (query.status) {
    const statusUpper = String(query.status).trim().toUpperCase();
    if (!VALID_USER_STATUSES.includes(statusUpper)) {
      const error = new Error(
        `Invalid user status. Must be one of: ${VALID_USER_STATUSES.join(', ')}`
      );
      error.statusCode = 400;
      error.code = 'VALIDATION_ERROR';
      throw error;
    }
    status = statusUpper;
  }

  let sortBy = query.sortBy ? String(query.sortBy).trim() : 'createdAt';
  if (!VALID_USER_SORT_FIELDS.includes(sortBy)) {
    sortBy = 'createdAt';
  }
  const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

  const company = await companyRepository.getCompanyById(companyId);
  if (!company) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    error.code = 'COMPANY_NOT_FOUND';
    throw error;
  }

  const { users: rawUsers, total, roles } = await companyRepository.getCompanyUsers(
    companyId,
    {
      page,
      limit,
      search,
      status,
      role,
      sortBy,
      sortOrder,
    }
  );

  const users = rawUsers.map(({ memberships = [], teamMemberships = [], ...rest }) => ({
    ...rest,
    roles: memberships.map((m) => m.role).filter(Boolean),
    teams: teamMemberships.map((tm) => tm.team).filter(Boolean),
  }));

  const totalPages = Math.ceil(total / limit);

  return {
    company: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      status: company.status,
    },
    users,
    roles: roles || [],
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

/**
 * Get individual company user details with strict tenant isolation
 * @param {string} companyId - Company UUID
 * @param {string} userId - User UUID
 * @returns {Promise<Object>} Safe user details
 */
export async function getCompanyUserDetails(companyId, userId) {
  if (!UUID_REGEX.test(companyId)) {
    const error = new Error('Invalid company ID format');
    error.statusCode = 400;
    error.code = 'INVALID_COMPANY_ID';
    throw error;
  }

  if (!UUID_REGEX.test(userId)) {
    const error = new Error('Invalid user ID format');
    error.statusCode = 400;
    error.code = 'INVALID_USER_ID';
    throw error;
  }

  const company = await companyRepository.getCompanyById(companyId);
  if (!company) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    error.code = 'COMPANY_NOT_FOUND';
    throw error;
  }

  const user = await companyRepository.getCompanyUserById(companyId, userId);
  if (!user) {
    const error = new Error('User not found in this company');
    error.statusCode = 404;
    error.code = 'USER_NOT_FOUND';
    throw error;
  }

  const {
    memberships = [],
    teamMemberships = [],
    projectMemberships = [],
    _count,
    ...userData
  } = user;

  return {
    ...userData,
    roles: memberships.map((m) => m.role).filter(Boolean),
    teams: teamMemberships.map((tm) => tm.team).filter(Boolean),
    projectSummary: {
      totalProjects: _count?.projectMemberships ?? projectMemberships.length,
      recentProjects: projectMemberships.map((pm) => ({
        access: pm.access,
        ...pm.project,
      })),
    },
  };
}

/**
 * Determine semantic audit action for user account status change
 */
function getUserStatusAuditAction(newStatus) {
  if (newStatus === 'SUSPENDED') return 'USER_SUSPENDED';
  if (newStatus === 'INACTIVE') return 'USER_DEACTIVATED';
  if (newStatus === 'ACTIVE') return 'USER_REACTIVATED';
  return 'USER_STATUS_CHANGED';
}

/**
 * Change a company user's account status (Suspend, Deactivate, Reactivate)
 * Revokes active sessions when suspending or deactivating, and writes PlatformAuditLog atomically.
 * @param {string} adminId - Admin UUID
 * @param {string} companyId - Company UUID
 * @param {string} userId - User UUID
 * @param {Object} payload - { status, reason }
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated safe user
 */
export async function changeCompanyUserStatus(
  adminId,
  companyId,
  userId,
  payload = {},
  context = {}
) {
  if (!UUID_REGEX.test(companyId)) {
    const error = new Error('Invalid company ID format');
    error.statusCode = 400;
    error.code = 'INVALID_COMPANY_ID';
    throw error;
  }

  if (!UUID_REGEX.test(userId)) {
    const error = new Error('Invalid user ID format');
    error.statusCode = 400;
    error.code = 'INVALID_USER_ID';
    throw error;
  }

  const { status: validatedStatus, reason } = changeCompanyUserStatusSchema.parse(
    payload || {}
  );

  return await prisma.$transaction(async (tx) => {
    const company = await companyRepository.getCompanyById(companyId, tx);
    if (!company) {
      const error = new Error('Company not found');
      error.statusCode = 404;
      error.code = 'COMPANY_NOT_FOUND';
      throw error;
    }

    const existingUser = await companyRepository.getCompanyUserById(companyId, userId, tx);
    if (!existingUser) {
      const error = new Error('User not found in this company');
      error.statusCode = 404;
      error.code = 'USER_NOT_FOUND';
      throw error;
    }

    if (existingUser.status === validatedStatus) {
      const error = new Error(`User is already in ${validatedStatus} status`);
      error.statusCode = 409;
      error.code = 'STATUS_CONFLICT';
      throw error;
    }

    const allowedTransitions = USER_STATUS_TRANSITIONS[existingUser.status] || [];
    if (!allowedTransitions.includes(validatedStatus)) {
      const error = new Error(
        `Invalid user status transition from ${existingUser.status} to ${validatedStatus}. Allowed: ${allowedTransitions.join(', ') || 'none'}`
      );
      error.statusCode = 400;
      error.code = 'INVALID_STATUS_TRANSITION';
      throw error;
    }

    const updatedUser = await companyRepository.updateCompanyUserStatus(
      companyId,
      userId,
      validatedStatus,
      existingUser.status,
      tx
    );

    if (!updatedUser) {
      const error = new Error(
        'User status was modified concurrently. Please refresh and try again.'
      );
      error.statusCode = 409;
      error.code = 'STATUS_CONFLICT';
      throw error;
    }

    let revokedSessionsCount = 0;
    if (validatedStatus === 'SUSPENDED' || validatedStatus === 'INACTIVE') {
      revokedSessionsCount = await companyRepository.revokeUserActiveSessions(
        companyId,
        userId,
        tx
      );
    }

    await createAuditLog(
      {
        adminId,
        companyId,
        action: getUserStatusAuditAction(validatedStatus),
        entityType: 'User',
        entityId: userId,
        oldValues: { status: existingUser.status },
        newValues: {
          status: updatedUser.status,
          ...(reason ? { reason } : {}),
          ...(revokedSessionsCount > 0 ? { revokedSessionsCount } : {}),
        },
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
        requestId: context.requestId || null,
      },
      tx
    );

    return updatedUser;
  });
}

/**
 * Assign / update tenant roles for a company user
 * @param {string} adminId - Admin UUID
 * @param {string} companyId - Company UUID
 * @param {string} userId - User UUID
 * @param {Object} payload - { roleIds, reason }
 * @param {Object} context - Request context (ipAddress, userAgent)
 * @returns {Promise<Object>} Updated safe user with roles
 */
export async function assignCompanyUserRoles(
  adminId,
  companyId,
  userId,
  payload = {},
  context = {}
) {
  if (!UUID_REGEX.test(companyId)) {
    const error = new Error('Invalid company ID format');
    error.statusCode = 400;
    error.code = 'INVALID_COMPANY_ID';
    throw error;
  }

  if (!UUID_REGEX.test(userId)) {
    const error = new Error('Invalid user ID format');
    error.statusCode = 400;
    error.code = 'INVALID_USER_ID';
    throw error;
  }

  const { roleIds, reason } = assignCompanyUserRolesSchema.parse(payload || {});
  const uniqueRoleIds = [...new Set(roleIds)];

  return await prisma.$transaction(async (tx) => {
    const company = await companyRepository.getCompanyById(companyId, tx);
    if (!company) {
      const error = new Error('Company not found');
      error.statusCode = 404;
      error.code = 'COMPANY_NOT_FOUND';
      throw error;
    }

    const existingUser = await companyRepository.getCompanyUserById(companyId, userId, tx);
    if (!existingUser) {
      const error = new Error('User not found in this company');
      error.statusCode = 404;
      error.code = 'USER_NOT_FOUND';
      throw error;
    }

    const validRoles = await companyRepository.getCompanyRolesByIds(
      companyId,
      uniqueRoleIds,
      tx
    );
    if (validRoles.length !== uniqueRoleIds.length) {
      const error = new Error(
        'One or more selected roles are invalid, inactive, or do not belong to this company'
      );
      error.statusCode = 400;
      error.code = 'INVALID_ROLE';
      throw error;
    }

    const existingRoles = (existingUser.memberships || [])
      .map((m) => m.role)
      .filter(Boolean);
    const existingRoleIds = existingRoles.map((r) => r.id);

    const rolesToAdd = uniqueRoleIds.filter((id) => !existingRoleIds.includes(id));
    const rolesToRemove = existingRoleIds.filter((id) => !uniqueRoleIds.includes(id));

    if (rolesToAdd.length === 0 && rolesToRemove.length === 0) {
      const error = new Error('User already has the selected role(s) assigned');
      error.statusCode = 409;
      error.code = 'ROLE_ASSIGNMENT_CONFLICT';
      throw error;
    }

    const updated = await companyRepository.replaceCompanyUserRoles(
      companyId,
      userId,
      rolesToRemove,
      rolesToAdd,
      tx
    );

    await createAuditLog(
      {
        adminId,
        companyId,
        action: 'USER_ROLES_UPDATED',
        entityType: 'User',
        entityId: userId,
        oldValues: {
          roles: existingRoles.map((r) => ({ id: r.id, name: r.name, slug: r.slug })),
        },
        newValues: {
          roles: validRoles.map((r) => ({ id: r.id, name: r.name, slug: r.slug })),
          ...(reason ? { reason } : {}),
        },
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
        requestId: context.requestId || null,
      },
      tx
    );

    const {
      memberships = [],
      teamMemberships = [],
      projectMemberships = [],
      _count,
      ...userData
    } = updated;

    return {
      ...userData,
      roles: memberships.map((m) => m.role).filter(Boolean),
      teams: teamMemberships.map((tm) => tm.team).filter(Boolean),
      projectSummary: {
        totalProjects: _count?.projectMemberships ?? projectMemberships.length,
        recentProjects: projectMemberships.map((pm) => ({
          access: pm.access,
          ...pm.project,
        })),
      },
    };
  });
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
