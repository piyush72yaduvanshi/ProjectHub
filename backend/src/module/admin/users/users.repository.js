/**
 * Users Repository
 * Database queries for tenant user management
 */

import { prisma } from '../../../config/prisma.js';

/**
 * Get users by company with pagination and filters
 * @param {Object} options
 * @returns {Promise<Object>}
 */
export async function getUsersByCompany({ companyId, page, limit, role, status, search }) {
  const skip = (page - 1) * limit;

  // Build where clause with tenant isolation
  const where = {
    companyId, // CRITICAL: Always filter by companyId
  };

  // Status filter
  if (status) {
    where.status = status;
  }

  // Search filter (name, email, phone)
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search, mode: 'insensitive' } },
    ];
  }

  // Role filter - query through UserRole junction table
  let roleFilter = undefined;
  if (role) {
    roleFilter = {
      some: {
        role: {
          slug: role,
        },
      },
    };
  }

  if (roleFilter) {
    where.memberships = roleFilter;
  }

  // Execute queries in parallel
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatarUrl: true,
        status: true,
        scope: true,
        lastLoginAt: true,
        emailVerifiedAt: true,
        mustChangePassword: true,
        createdAt: true,
        updatedAt: true,
        manager: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        memberships: {
          select: {
            role: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users,
    total,
  };
}

/**
 * Get user by ID with company validation (tenant isolation)
 * @param {string} userId
 * @param {string} companyId
 * @returns {Promise<Object|null>}
 */
export async function getUserById(userId, companyId) {
  return await prisma.user.findFirst({
    where: {
      id: userId,
      companyId, // CRITICAL: Enforce tenant isolation
    },
    select: {
      id: true,
      companyId: true,
      name: true,
      email: true,
      phone: true,
      avatarUrl: true,
      status: true,
      scope: true,
      lastLoginAt: true,
      emailVerifiedAt: true,
      mustChangePassword: true,
      createdAt: true,
      updatedAt: true,
      manager: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      company: {
        select: {
          id: true,
          name: true,
          slug: true,
          email: true,
          status: true,
        },
      },
      memberships: {
        select: {
          role: {
            select: {
              id: true,
              name: true,
              slug: true,
              description: true,
            },
          },
        },
      },
      projectMemberships: {
        select: {
          projectId: true,
          project: {
            select: {
              id: true,
              name: true,
              slug: true,
              status: true,
            },
          },
        },
        take: 10, // Limit to recent projects
      },
    },
  });
}

/**
 * Update user status
 * @param {string} userId
 * @param {string} companyId
 * @param {string} status
 * @returns {Promise<Object|null>}
 */
export async function updateUserStatus(userId, companyId, status) {
  // Get current status first
  const current = await prisma.user.findFirst({
    where: {
      id: userId,
      companyId, // CRITICAL: Enforce tenant isolation
    },
    select: { status: true },
  });

  if (!current) {
    return null;
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { status },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      updatedAt: true,
    },
  });

  return {
    ...updated,
    oldStatus: current.status,
  };
}

/**
 * Generate and store password reset token
 * @param {string} userId
 * @param {string} companyId
 * @param {string} tokenHash
 * @param {Date} expiresAt
 * @returns {Promise<Object>}
 */
export async function createPasswordResetToken(userId, companyId, tokenHash, expiresAt) {
  // Verify user belongs to company
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      companyId, // CRITICAL: Enforce tenant isolation
    },
    select: { id: true },
  });

  if (!user) {
    return null;
  }

  // Invalidate existing tokens for this user
  await prisma.passwordResetToken.updateMany({
    where: {
      userId,
      usedAt: null,
    },
    data: {
      usedAt: new Date(),
    },
  });

  // Create new token
  return await prisma.passwordResetToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      createdAt: true,
    },
  });
}

/**
 * Set user must change password flag
 * @param {string} userId
 * @param {string} companyId
 * @returns {Promise<Object|null>}
 */
export async function setMustChangePassword(userId, companyId) {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      companyId, // CRITICAL: Enforce tenant isolation
    },
    select: { id: true },
  });

  if (!user) {
    return null;
  }

  return await prisma.user.update({
    where: { id: userId },
    data: { mustChangePassword: true },
    select: {
      id: true,
      mustChangePassword: true,
    },
  });
}

/**
 * Get user sessions
 * @param {string} userId
 * @param {string} companyId
 * @returns {Promise<Array>}
 */
export async function getUserSessions(userId, companyId) {
  return await prisma.userSession.findMany({
    where: {
      userId,
      companyId, // CRITICAL: Enforce tenant isolation
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      userId: true,
      ipAddress: true,
      userAgent: true,
      expiresAt: true,
      revokedAt: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });
}

/**
 * Revoke a specific user session
 * @param {string} sessionId
 * @param {string} userId
 * @param {string} companyId
 * @returns {Promise<Object|null>}
 */
export async function revokeUserSession(sessionId, userId, companyId) {
  // Verify session belongs to user and company
  const session = await prisma.userSession.findFirst({
    where: {
      id: sessionId,
      userId,
      companyId, // CRITICAL: Enforce tenant isolation
      revokedAt: null, // Only revoke active sessions
    },
  });

  if (!session) {
    return null;
  }

  return await prisma.userSession.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
    select: {
      id: true,
      userId: true,
      revokedAt: true,
    },
  });
}

/**
 * Revoke all user sessions
 * @param {string} userId
 * @param {string} companyId
 * @returns {Promise<number>}
 */
export async function revokeAllUserSessions(userId, companyId) {
  // Verify user belongs to company
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      companyId, // CRITICAL: Enforce tenant isolation
    },
    select: { id: true },
  });

  if (!user) {
    return 0;
  }

  const result = await prisma.userSession.updateMany({
    where: {
      userId,
      companyId,
      revokedAt: null, // Only revoke active sessions
    },
    data: {
      revokedAt: new Date(),
    },
  });

  return result.count;
}

/**
 * Get user activity logs from AuditLog table
 * @param {string} userId
 * @param {string} companyId
 * @param {Object} options
 * @returns {Promise<Object>}
 */
export async function getUserActivityLogs(userId, companyId, { page, limit, actionType }) {
  const skip = (page - 1) * limit;

  // Build where clause
  const where = {
    companyId, // CRITICAL: Enforce tenant isolation
    actorUserId: userId, // Filter by user as actor
  };

  // Action type filter
  if (actionType) {
    where.action = actionType;
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        oldValues: true,
        newValues: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { logs, total };
}
