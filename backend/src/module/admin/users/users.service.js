/**
 * Users Service
 * Business logic for tenant user management
 */

import * as usersRepository from './users.repository.js';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

// Valid UserStatus enum values from Prisma schema
const VALID_USER_STATUSES = ['INVITED', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'];

// Allowed sort fields (BLOCKER-4 fix)
const ALLOWED_SORT_FIELDS = ['createdAt', 'name', 'email', 'status', 'lastLoginAt'];

// UUID validation regex
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * List users with pagination and filters
 * @param {Object} query
 * @returns {Promise<Object>}
 */
export async function listUsers(query) {
  // Validate and parse companyId (required for tenant isolation)
  const companyId = query.companyId ? String(query.companyId).trim() : null;
  if (!companyId || !UUID_REGEX.test(companyId)) {
    throw new Error('Valid companyId is required');
  }

  // Parse and validate pagination with upper bounds (BLOCKER-7 fix)
  const page = Math.min(10000, Math.max(1, parseInt(query.page) || 1));
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));

  // Parse and validate sortBy against allowlist (BLOCKER-4 fix)
  let sortBy = query.sortBy ? String(query.sortBy).trim() : 'createdAt';
  if (!ALLOWED_SORT_FIELDS.includes(sortBy)) {
    sortBy = 'createdAt'; // Default to safe value
  }

  // Parse sortOrder
  const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

  // Parse and validate status filter
  let status = null;
  if (query.status) {
    const statusUpper = String(query.status).toUpperCase();
    if (VALID_USER_STATUSES.includes(statusUpper)) {
      status = statusUpper;
    } else {
      throw new Error(`Invalid status. Must be one of: ${VALID_USER_STATUSES.join(', ')}`);
    }
  }

  // Parse role filter (slug)
  const role = query.role ? String(query.role).trim().toLowerCase() : null;

  // Parse search
  const search = query.search ? String(query.search).trim() : null;

  // Get users from repository
  const { users, total } = await usersRepository.getUsersByCompany({
    companyId,
    page,
    limit,
    role,
    status,
    search,
    sortBy,
    sortOrder,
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
 * Get user details by ID
 * @param {string} userId
 * @param {string} companyId
 * @returns {Promise<Object>}
 */
export async function getUserDetails(userId, companyId) {
  // Validate UUID formats
  if (!UUID_REGEX.test(userId)) {
    throw new Error('Invalid user ID format');
  }

  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Get user from repository with tenant isolation
  const user = await usersRepository.getUserById(userId, companyId);

  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    error.code = 'USER_NOT_FOUND';
    throw error;
  }

  return user;
}

/**
 * Update user status
 * @param {string} adminId
 * @param {string} userId
 * @param {string} companyId
 * @param {string} status
 * @param {Object} context
 * @returns {Promise<Object>}
 */
export async function updateUserStatus(adminId, userId, companyId, status, context) {
  // Validate UUID formats
  if (!UUID_REGEX.test(userId)) {
    throw new Error('Invalid user ID format');
  }

  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Validate status
  const statusUpper = String(status).toUpperCase();
  if (!VALID_USER_STATUSES.includes(statusUpper)) {
    throw new Error(`Invalid status. Must be one of: ${VALID_USER_STATUSES.join(', ')}`);
  }

  // Update status
  const result = await usersRepository.updateUserStatus(userId, companyId, statusUpper);

  if (!result) {
    const error = new Error('User not found');
    error.statusCode = 404;
    error.code = 'USER_NOT_FOUND';
    throw error;
  }

  // Create audit log (BLOCKER-1 & BLOCKER-5 fix: use tenant AuditLog with actorUserId)
  await usersRepository.createTenantAuditLog({
    companyId,
    actorUserId: adminId,
    action: 'USER_STATUS_CHANGED',
    entityType: 'User',
    entityId: userId,
    oldValues: { status: result.oldStatus },
    newValues: { status: result.status },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return result;
}

/**
 * Force password reset for a user
 * @param {string} adminId
 * @param {string} userId
 * @param {string} companyId
 * @param {Object} context
 * @returns {Promise<Object>}
 */
export async function forcePasswordReset(adminId, userId, companyId, context) {
  // Validate UUID formats
  if (!UUID_REGEX.test(userId)) {
    throw new Error('Invalid user ID format');
  }

  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Generate secure reset token (32 bytes)
  const resetToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = await bcrypt.hash(resetToken, 10);

  // Token expires in 24 hours
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  // Store token hash and set mustChangePassword flag
  const tokenRecord = await usersRepository.createPasswordResetToken(
    userId,
    companyId,
    tokenHash,
    expiresAt
  );

  if (!tokenRecord) {
    const error = new Error('User not found');
    error.statusCode = 404;
    error.code = 'USER_NOT_FOUND';
    throw error;
  }

  // Set mustChangePassword flag
  await usersRepository.setMustChangePassword(userId, companyId);

  // Create audit log (BLOCKER-1 & BLOCKER-5 fix: use tenant AuditLog with actorUserId)
  await usersRepository.createTenantAuditLog({
    companyId,
    actorUserId: adminId,
    action: 'PASSWORD_RESET_FORCED',
    entityType: 'User',
    entityId: userId,
    newValues: {
      resetTokenId: tokenRecord.id,
      expiresAt: tokenRecord.expiresAt,
    },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  // Log intent to send notification (actual email sending would be implemented here)
  console.log(`[NOTIFICATION INTENT] Password reset email should be sent to user ${userId}`);

  // Return plain token (only time it's ever exposed)
  return {
    resetToken,
    expiresAt: tokenRecord.expiresAt,
    userId: tokenRecord.userId,
  };
}

/**
 * Get user sessions
 * @param {string} userId
 * @param {string} companyId
 * @returns {Promise<Array>}
 */
export async function getUserSessions(userId, companyId) {
  // Validate UUID formats
  if (!UUID_REGEX.test(userId)) {
    throw new Error('Invalid user ID format');
  }

  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  const sessions = await usersRepository.getUserSessions(userId, companyId);

  return sessions;
}

/**
 * Revoke a specific user session
 * @param {string} adminId
 * @param {string} userId
 * @param {string} companyId
 * @param {string} sessionId
 * @param {Object} context
 * @returns {Promise<Object>}
 */
export async function revokeUserSession(adminId, userId, companyId, sessionId, context) {
  // Validate UUID formats
  if (!UUID_REGEX.test(userId)) {
    throw new Error('Invalid user ID format');
  }

  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  if (!UUID_REGEX.test(sessionId)) {
    throw new Error('Invalid session ID format');
  }

  // Revoke session
  const result = await usersRepository.revokeUserSession(sessionId, userId, companyId);

  if (!result) {
    const error = new Error('Session not found or already revoked');
    error.statusCode = 404;
    error.code = 'SESSION_NOT_FOUND';
    throw error;
  }

  // Create audit log (BLOCKER-1 & BLOCKER-5 fix: use tenant AuditLog with actorUserId)
  await usersRepository.createTenantAuditLog({
    companyId,
    actorUserId: adminId,
    action: 'USER_SESSION_REVOKED',
    entityType: 'UserSession',
    entityId: sessionId,
    newValues: {
      userId,
      sessionId,
      revokedAt: result.revokedAt,
    },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return result;
}

/**
 * Revoke all user sessions
 * @param {string} adminId
 * @param {string} userId
 * @param {string} companyId
 * @param {Object} context
 * @returns {Promise<Object>}
 */
export async function revokeAllUserSessions(adminId, userId, companyId, context) {
  // Validate UUID formats
  if (!UUID_REGEX.test(userId)) {
    throw new Error('Invalid user ID format');
  }

  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Revoke all sessions (BLOCKER-6 fix: returns null if user not found, count if exists)
  const count = await usersRepository.revokeAllUserSessions(userId, companyId);

  if (count === null) {
    const error = new Error('User not found');
    error.statusCode = 404;
    error.code = 'USER_NOT_FOUND';
    throw error;
  }

  // Create audit log (BLOCKER-1 & BLOCKER-5 fix: use tenant AuditLog with actorUserId)
  await usersRepository.createTenantAuditLog({
    companyId,
    actorUserId: adminId,
    action: 'USER_SESSION_REVOKED',
    entityType: 'User',
    entityId: userId,
    newValues: {
      userId,
      revokedCount: count,
      revokedAt: new Date(),
    },
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
  });

  return {
    userId,
    revokedCount: count,
  };
}

/**
 * Get user activity logs
 * @param {string} userId
 * @param {string} companyId
 * @param {Object} query
 * @returns {Promise<Object>}
 */
export async function getUserActivity(userId, companyId, query) {
  // Validate UUID formats
  if (!UUID_REGEX.test(userId)) {
    throw new Error('Invalid user ID format');
  }

  if (!UUID_REGEX.test(companyId)) {
    throw new Error('Invalid company ID format');
  }

  // Parse and validate pagination with upper bounds (BLOCKER-7 fix)
  const page = Math.min(10000, Math.max(1, parseInt(query.page) || 1));
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));

  // Parse action type filter
  const actionType = query.actionType ? String(query.actionType).trim() : null;

  // Get activity logs
  const { logs, total } = await usersRepository.getUserActivityLogs(userId, companyId, {
    page,
    limit,
    actionType,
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
