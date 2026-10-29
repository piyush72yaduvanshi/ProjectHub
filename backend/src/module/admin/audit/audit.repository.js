import { prisma } from '../../../config/prisma.js';

/**
 * Find audit logs with filters and pagination
 * @param {Object} params - Query parameters
 * @returns {Promise<{ logs: Array, total: number }>}
 */
export async function findAuditLogs({
  page = 1,
  limit = 20,
  adminId,
  companyId,
  action,
  entityType,
  entityId,
  dateFrom,
  dateTo,
  sortBy = 'createdAt',
  sortOrder = 'desc',
}) {
  const skip = (page - 1) * limit;

  // Build where clause
  const where = {};

  if (adminId) {
    where.adminId = adminId;
  }

  if (companyId) {
    where.companyId = companyId;
  }

  if (action) {
    where.action = { contains: action, mode: 'insensitive' };
  }

  if (entityType) {
    where.entityType = { contains: entityType, mode: 'insensitive' };
  }

  if (entityId) {
    where.entityId = entityId;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = new Date(dateFrom);
    }
    if (dateTo) {
      where.createdAt.lte = new Date(dateTo);
    }
  }

  // Execute queries in parallel
  const [logs, total] = await Promise.all([
    prisma.platformAuditLog.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [sortBy]: sortOrder },
      include: {
        admin: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    }),
    prisma.platformAuditLog.count({ where }),
  ]);

  return { logs, total };
}

/**
 * Find audit log by ID
 * @param {string} auditLogId - Audit log ID
 * @returns {Promise<Object|null>}
 */
export async function findAuditLogById(auditLogId) {
  return prisma.platformAuditLog.findUnique({
    where: { id: auditLogId },
    include: {
      admin: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });
}

/**
 * Export audit logs for download (no pagination, capped at maxRecords)
 * @param {Object} params - Export parameters
 * @returns {Promise<Array>}
 */
export async function exportAuditLogs({ filters = {}, maxRecords = 10000 }) {
  const where = {};

  if (filters.adminId) {
    where.adminId = filters.adminId;
  }

  if (filters.companyId) {
    where.companyId = filters.companyId;
  }

  if (filters.action) {
    where.action = { contains: filters.action, mode: 'insensitive' };
  }

  if (filters.entityType) {
    where.entityType = { contains: filters.entityType, mode: 'insensitive' };
  }

  if (filters.entityId) {
    where.entityId = filters.entityId;
  }

  if (filters.dateFrom || filters.dateTo) {
    where.createdAt = {};
    if (filters.dateFrom) {
      where.createdAt.gte = new Date(filters.dateFrom);
    }
    if (filters.dateTo) {
      where.createdAt.lte = new Date(filters.dateTo);
    }
  }

  const logs = await prisma.platformAuditLog.findMany({
    where,
    take: maxRecords,
    orderBy: { createdAt: 'desc' },
    include: {
      admin: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });

  return logs;
}

/**
 * Find security events with filters and pagination
 * @param {Object} params - Query parameters
 * @returns {Promise<{ events: Array, total: number }>}
 */
export async function findSecurityEvents({
  page = 1,
  limit = 20,
  companyId,
  userId,
  type,
  dateFrom,
  dateTo,
  sortBy = 'createdAt',
  sortOrder = 'desc',
}) {
  const skip = (page - 1) * limit;

  const where = {};

  if (companyId) {
    where.companyId = companyId;
  }

  if (userId) {
    where.userId = userId;
  }

  if (type) {
    where.type = type;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = new Date(dateFrom);
    }
    if (dateTo) {
      where.createdAt.lte = new Date(dateTo);
    }
  }

  const [events, total] = await Promise.all([
    prisma.securityEvent.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [sortBy]: sortOrder },
      include: {
        company: {
          select: {
            id: true,
            name: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.securityEvent.count({ where }),
  ]);

  return { events, total };
}

/**
 * Find security event by ID
 * @param {string} eventId - Security event ID
 * @returns {Promise<Object|null>}
 */
export async function findSecurityEventById(eventId) {
  return prisma.securityEvent.findUnique({
    where: { id: eventId },
    include: {
      company: {
        select: {
          id: true,
          name: true,
        },
      },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });
}

/**
 * Find failed login attempts with filters and pagination
 * @param {Object} params - Query parameters
 * @returns {Promise<{ attempts: Array, total: number, aggregated: Object }>}
 */
export async function findFailedLoginAttempts({
  page = 1,
  limit = 20,
  email,
  ipAddress,
  dateFrom,
  dateTo,
  sortBy = 'createdAt',
  sortOrder = 'desc',
}) {
  const skip = (page - 1) * limit;

  const where = {
    type: 'LOGIN_FAILED',
  };

  if (email) {
    where.metadata = {
      path: ['email'],
      string_contains: email,
    };
  }

  if (ipAddress) {
    where.ipAddress = { contains: ipAddress };
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = new Date(dateFrom);
    }
    if (dateTo) {
      where.createdAt.lte = new Date(dateTo);
    }
  }

  const [attempts, total] = await Promise.all([
    prisma.securityEvent.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [sortBy]: sortOrder },
      include: {
        company: {
          select: {
            id: true,
            name: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.securityEvent.count({ where }),
  ]);

  // Aggregate by IP address for pattern detection
  const ipAggregation = await prisma.securityEvent.groupBy({
    by: ['ipAddress'],
    where: {
      type: 'LOGIN_FAILED',
      ...(dateFrom || dateTo
        ? {
            createdAt: {
              ...(dateFrom && { gte: new Date(dateFrom) }),
              ...(dateTo && { lte: new Date(dateTo) }),
            },
          }
        : {}),
    },
    _count: {
      id: true,
    },
    orderBy: {
      _count: {
        id: 'desc',
      },
    },
    take: 10,
  });

  return {
    attempts,
    total,
    aggregated: {
      topIPs: ipAggregation.map((item) => ({
        ipAddress: item.ipAddress,
        count: item._count.id,
      })),
    },
  };
}
