import { comparePassword } from '../../../utils/password.js';
import {
  signAdminAccessToken,
  signAdminRefreshToken,
  verifyAdminRefreshToken,
  hashRefreshToken,
} from '../../../utils/jwt.js';
import {
  findAdminByEmail,
  findAdminById,
  createAdminSession,
  findActiveAdminSession,
  revokeAdminSession as revokeAdminSessionRepo,
  updateLastLogin,
  createAuditLog,
} from './auth.repository.js';

/**
 * Admin login service
 * @param {string} email - Admin email
 * @param {string} password - Plain-text password
 * @param {object} context - Request context { ipAddress, userAgent }
 * @returns {Promise<object>} Login result with tokens and admin data
 * @throws {Error} Authentication errors
 */
export const login = async (email, password, context = {}) => {
  // 1. Find admin by email
  const admin = await findAdminByEmail(email);

  // 2. Check if admin exists
  if (!admin) {
    const error = new Error('Invalid email or password');
    error.code = 'INVALID_CREDENTIALS';
    error.statusCode = 401;
    throw error;
  }

  // 3. Check if admin is active
  if (!admin.isActive) {
    const error = new Error('Your admin account has been deactivated');
    error.code = 'ACCOUNT_DEACTIVATED';
    error.statusCode = 403;
    throw error;
  }

  // 4. Compare password
  const isPasswordValid = await comparePassword(password, admin.passwordHash);

  if (!isPasswordValid) {
    const error = new Error('Invalid email or password');
    error.code = 'INVALID_CREDENTIALS';
    error.statusCode = 401;
    throw error;
  }

  // 5. Generate access token
  const accessToken = signAdminAccessToken({
    adminId: admin.id,
    email: admin.email,
    role: admin.role,
  });

  // 6. Generate refresh token
  const refreshToken = signAdminRefreshToken({
    adminId: admin.id,
  });

  // 7. Hash refresh token for database storage (SHA-256, deterministic)
  const refreshTokenHash = hashRefreshToken(refreshToken);

  // 8. Calculate session expiration (30 days)
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30);

  // 9. Create admin session
  const session = await createAdminSession({
    adminId: admin.id,
    refreshTokenHash,
    ipAddress: context.ipAddress || null,
    userAgent: context.userAgent || null,
    expiresAt,
  });

  // 10. Update last login timestamp
  await updateLastLogin(admin.id);

  // 11. Create audit log for login
  await createAuditLog({
    adminId: admin.id,
    action: 'ADMIN_LOGIN',
    entityType: 'PlatformAdmin',
    entityId: admin.id,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  // 12. Return login result (without passwordHash)
  return {
    admin: {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      isActive: admin.isActive,
    },
    accessToken,
    refreshToken,
    session: {
      id: session.id,
      expiresAt: session.expiresAt,
    },
  };
};

/**
 * Refresh access token using refresh token
 * @param {string} refreshToken - JWT refresh token
 * @returns {Promise<object>} New access token
 * @throws {Error} Invalid or expired refresh token
 */
export const refreshAccessToken = async (refreshToken) => {
  // 1. Verify JWT refresh token (signature, expiration, type)
  let decoded;
  try {
    decoded = verifyAdminRefreshToken(refreshToken);
  } catch (err) {
    const error = new Error('Invalid or expired refresh token');
    error.code = 'INVALID_REFRESH_TOKEN';
    error.statusCode = 401;
    throw error;
  }

  // 2. Extract adminId from token
  const { adminId } = decoded;

  if (!adminId) {
    const error = new Error('Invalid refresh token payload');
    error.code = 'INVALID_REFRESH_TOKEN';
    error.statusCode = 401;
    throw error;
  }

  // 3. Hash refresh token for database lookup (SHA-256, deterministic)
  const refreshTokenHash = hashRefreshToken(refreshToken);

  // 4. Find active session by hashed refresh token
  const session = await findActiveAdminSession(refreshTokenHash);

  if (!session) {
    const error = new Error('Session not found, expired, or revoked');
    error.code = 'INVALID_REFRESH_TOKEN';
    error.statusCode = 401;
    throw error;
  }

  // 5. Find admin to verify existence and status
  const admin = await findAdminById(adminId);

  if (!admin) {
    const error = new Error('Admin not found');
    error.code = 'UNAUTHORIZED';
    error.statusCode = 401;
    throw error;
  }

  // 6. Check if admin is still active
  if (!admin.isActive) {
    const error = new Error('Your admin account has been deactivated');
    error.code = 'ACCOUNT_DEACTIVATED';
    error.statusCode = 403;
    throw error;
  }

  // 7. Generate new access token
  const newAccessToken = signAdminAccessToken({
    adminId: admin.id,
    email: admin.email,
    role: admin.role,
  });

  // 8. Return new access token
  return {
    accessToken: newAccessToken,
  };
};

/**
 * Admin logout service
 * @param {string} adminId - Admin UUID
 * @param {string} refreshToken - JWT refresh token to revoke
 * @param {object} context - Request context { ipAddress, userAgent }
 * @returns {Promise<object>} Logout result
 */
export const logout = async (adminId, refreshToken, context = {}) => {
  // 1. Hash refresh token to find session
  const refreshTokenHash = hashRefreshToken(refreshToken);

  // 2. Find active session
  const session = await findActiveAdminSession(refreshTokenHash);

  if (!session) {
    // Session already revoked or doesn't exist - idempotent success
    return {
      success: true,
      message: 'Logged out successfully',
    };
  }

  // 3. Revoke session
  await revokeAdminSessionRepo(session.id);

  // 4. Create audit log for logout
  await createAuditLog({
    adminId,
    action: 'ADMIN_LOGOUT',
    entityType: 'PlatformAdmin',
    entityId: adminId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return {
    success: true,
    message: 'Logged out successfully',
  };
};

/**
 * Get admin profile
 * @param {string} adminId - Admin UUID
 * @returns {Promise<object>} Admin profile (without sensitive data)
 * @throws {Error} Admin not found
 */
export const getProfile = async (adminId) => {
  const admin = await findAdminById(adminId);

  if (!admin) {
    const error = new Error('Admin not found');
    error.code = 'UNAUTHORIZED';
    error.statusCode = 401;
    throw error;
  }

  // Return profile without passwordHash
  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
    isActive: admin.isActive,
    lastLoginAt: admin.lastLoginAt,
  };
};

/**
 * Change admin password
 * @param {string} adminId - Admin UUID
 * @param {object} data - Password change data
 * @param {string} data.oldPassword - Current password
 * @param {string} data.newPassword - New password
 * @param {object} context - Request context
 * @returns {Promise<object>} Success message
 */
export const changePassword = async (adminId, data, context = {}) => {
  const { oldPassword, newPassword } = data;

  // Get admin with passwordHash using dedicated repository function
  const { findAdminByIdWithPassword } = await import('../auth/auth.repository.js');
  const admin = await findAdminByIdWithPassword(adminId);

  if (!admin) {
    const error = new Error('Admin not found');
    error.code = 'UNAUTHORIZED';
    error.statusCode = 401;
    throw error;
  }

  // Verify old password
  const isOldPasswordValid = await comparePassword(oldPassword, admin.passwordHash);

  if (!isOldPasswordValid) {
    const error = new Error('Current password is incorrect');
    error.code = 'INVALID_CREDENTIALS';
    error.statusCode = 401;
    throw error;
  }

  // Hash new password
  const { hashPassword } = await import('../../../utils/password.js');
  const newPasswordHash = await hashPassword(newPassword);

  // Update password
  const { updateAdminPassword, revokeAllAdminSessions } = await import('../auth/auth.repository.js');
  await updateAdminPassword(adminId, newPasswordHash);

  // Revoke all sessions (force re-login)
  await revokeAllAdminSessions(adminId);

  // Create audit log
  await createAuditLog({
    adminId,
    action: 'ADMIN_PASSWORD_CHANGED',
    entityType: 'PlatformAdmin',
    entityId: adminId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return {
    success: true,
    message: 'Password changed successfully. Please login again with your new password.',
  };
};

/**
 * Get admin sessions
 * @param {string} adminId - Admin UUID whose sessions to fetch
 * @param {object} requester - Requesting admin
 * @returns {Promise<array>} Array of sessions
 */
export const getAdminSessions = async (adminId, requester) => {
  // Authorization: can view own sessions OR SUPER_ADMIN can view any
  if (adminId !== requester.id && requester.role !== 'SUPER_ADMIN') {
    const error = new Error('You can only view your own sessions');
    error.code = 'FORBIDDEN';
    error.statusCode = 403;
    throw error;
  }

  // Verify admin exists
  const admin = await findAdminById(adminId);
  if (!admin) {
    const error = new Error('Admin not found');
    error.code = 'ADMIN_NOT_FOUND';
    error.statusCode = 404;
    throw error;
  }

  // Get sessions
  const { findAdminSessions } = await import('../auth/auth.repository.js');
  const sessions = await findAdminSessions(adminId);

  // Add isActive computed field
  const now = new Date();
  return sessions.map((session) => ({
    id: session.id,
    ipAddress: session.ipAddress,
    userAgent: session.userAgent,
    expiresAt: session.expiresAt,
    revokedAt: session.revokedAt,
    createdAt: session.createdAt,
    isActive: session.revokedAt === null && session.expiresAt > now,
  }));
};

/**
 * Revoke admin session
 * @param {string} adminId - Admin UUID
 * @param {string} sessionId - Session UUID to revoke
 * @param {object} requester - Requesting admin
 * @param {object} context - Request context
 * @returns {Promise<object>} Success message
 */
export const revokeAdminSession = async (adminId, sessionId, requester, context = {}) => {
  // Authorization: can revoke own session OR SUPER_ADMIN can revoke any
  if (adminId !== requester.id && requester.role !== 'SUPER_ADMIN') {
    const error = new Error('You can only revoke your own sessions');
    error.code = 'FORBIDDEN';
    error.statusCode = 403;
    throw error;
  }

  // Get session to verify it belongs to the admin
  const { findSessionById, revokeSessionById } = await import('../auth/auth.repository.js');
  const session = await findSessionById(sessionId);

  if (!session) {
    const error = new Error('Session not found');
    error.code = 'SESSION_NOT_FOUND';
    error.statusCode = 404;
    throw error;
  }

  if (session.adminId !== adminId) {
    const error = new Error('Session does not belong to this admin');
    error.code = 'FORBIDDEN';
    error.statusCode = 403;
    throw error;
  }

  // Revoke session
  await revokeSessionById(sessionId);

  // Create audit log
  await createAuditLog({
    adminId: requester.id,
    action: 'ADMIN_SESSION_REVOKED',
    entityType: 'PlatformAdminSession',
    entityId: sessionId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return {
    success: true,
    message: 'Session revoked successfully',
  };
};
