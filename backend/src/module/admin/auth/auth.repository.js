import { prisma } from '../../../config/prisma.js';

/**
 * Find a platform admin by email
 * @param {string} email - Admin email
 * @returns {Promise<object|null>} Admin with passwordHash for authentication
 */
export const findAdminByEmail = async (email) => {
  return await prisma.platformAdmin.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });
};

/**
 * Find a platform admin by ID
 * @param {string} adminId - Admin UUID
 * @returns {Promise<object|null>} Admin without passwordHash
 */
export const findAdminById = async (adminId) => {
  return await prisma.platformAdmin.findUnique({
    where: { id: adminId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });
};

/**
 * Find a platform admin by ID with passwordHash (for password verification)
 * @param {string} adminId - Admin UUID
 * @returns {Promise<object|null>} Admin with passwordHash
 */
export const findAdminByIdWithPassword = async (adminId) => {
  return await prisma.platformAdmin.findUnique({
    where: { id: adminId },
    select: {
      id: true,
      email: true,
      passwordHash: true,
    },
  });
};

/**
 * Create a new admin session
 * @param {object} data - Session data
 * @param {string} data.adminId - Admin UUID
 * @param {string} data.refreshTokenHash - Hashed refresh token
 * @param {string} data.ipAddress - Client IP address
 * @param {string} data.userAgent - Client user agent
 * @param {Date} data.expiresAt - Session expiration date
 * @returns {Promise<object>} Created session
 */
export const createAdminSession = async (data) => {
  return await prisma.platformAdminSession.create({
    data: {
      adminId: data.adminId,
      refreshTokenHash: data.refreshTokenHash,
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
      expiresAt: data.expiresAt,
    },
    select: {
      id: true,
      adminId: true,
      ipAddress: true,
      userAgent: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
    },
  });
};

/**
 * Find an active admin session by refresh token hash
 * @param {string} refreshTokenHash - Hashed refresh token
 * @returns {Promise<object|null>} Active session or null
 */
export const findActiveAdminSession = async (refreshTokenHash) => {
  return await prisma.platformAdminSession.findFirst({
    where: {
      refreshTokenHash,
      revokedAt: null,
      expiresAt: {
        gt: new Date(),
      },
    },
    select: {
      id: true,
      adminId: true,
      refreshTokenHash: true,
      ipAddress: true,
      userAgent: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
    },
  });
};

/**
 * Revoke an admin session
 * @param {string} sessionId - Session UUID
 * @returns {Promise<object>} Updated session
 */
export const revokeAdminSession = async (sessionId) => {
  return await prisma.platformAdminSession.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
    select: {
      id: true,
      revokedAt: true,
    },
  });
};

/**
 * Update admin's last login timestamp
 * @param {string} adminId - Admin UUID
 * @returns {Promise<object>} Updated admin
 */
export const updateLastLogin = async (adminId) => {
  return await prisma.platformAdmin.update({
    where: { id: adminId },
    data: { lastLoginAt: new Date() },
    select: {
      id: true,
      lastLoginAt: true,
    },
  });
};

/**
 * Update admin password
 * @param {string} adminId - Admin UUID
 * @param {string} passwordHash - New hashed password
 * @returns {Promise<object>} Updated admin
 */
export const updateAdminPassword = async (adminId, passwordHash) => {
  return await prisma.platformAdmin.update({
    where: { id: adminId },
    data: { passwordHash },
    select: {
      id: true,
      updatedAt: true,
    },
  });
};

/**
 * Find all sessions for an admin
 * @param {string} adminId - Admin UUID
 * @returns {Promise<array>} Array of sessions
 */
export const findAdminSessions = async (adminId) => {
  return await prisma.platformAdminSession.findMany({
    where: { adminId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      ipAddress: true,
      userAgent: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });
};

/**
 * Revoke a specific session by ID
 * @param {string} sessionId - Session UUID
 * @returns {Promise<object>} Revoked session
 */
export const revokeSessionById = async (sessionId) => {
  return await prisma.platformAdminSession.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
    select: {
      id: true,
      adminId: true,
      revokedAt: true,
    },
  });
};

/**
 * Revoke all active sessions for an admin
 * @param {string} adminId - Admin UUID
 * @returns {Promise<number>} Count of revoked sessions
 */
export const revokeAllAdminSessions = async (adminId) => {
  const result = await prisma.platformAdminSession.updateMany({
    where: {
      adminId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
  return result.count;
};

/**
 * Find a session by ID
 * @param {string} sessionId - Session UUID
 * @returns {Promise<object|null>} Session or null
 */
export const findSessionById = async (sessionId) => {
  return await prisma.platformAdminSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      adminId: true,
      ipAddress: true,
      userAgent: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
    },
  });
};

/**
 * Create a platform audit log entry
 * @param {object} data - Audit log data
 * @param {string} data.adminId - Admin UUID (optional)
 * @param {string} data.companyId - Company UUID (optional)
 * @param {string} data.action - Action performed
 * @param {string} data.entityType - Entity type
 * @param {string} data.entityId - Entity UUID (optional)
 * @param {object} data.oldValues - Previous values (optional)
 * @param {object} data.newValues - New values (optional)
 * @param {string} data.ipAddress - Client IP address (optional)
 * @param {string} data.userAgent - Client user agent (optional)
 * @param {string} data.requestId - Request ID (optional)
 * @param {object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<object>} Created audit log
 */
export const createAuditLog = async (data, tx = prisma) => {
  return await tx.platformAuditLog.create({
    data: {
      adminId: data.adminId || null,
      companyId: data.companyId || null,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId || null,
      oldValues: data.oldValues || null,
      newValues: data.newValues || null,
      ipAddress: data.ipAddress || null,
      userAgent: data.userAgent || null,
      requestId: data.requestId || null,
    },
    select: {
      id: true,
      action: true,
      entityType: true,
      createdAt: true,
    },
  });
};
