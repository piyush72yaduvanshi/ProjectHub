/**
 * Company Repository
 * Database queries for company management
 */

import { prisma } from '../../../config/prisma.js';

/**
 * Get companies with pagination, search, filter, and sorting
 * @param {Object} options
 * @returns {Promise<Object>}
 */
export async function getCompanies({ page, limit, search, status, sortBy, sortOrder }) {
  const skip = (page - 1) * limit;

  // Build where clause
  const where = {};

  // Search filter (name, email, slug)
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
      { slug: { contains: search, mode: 'insensitive' } },
    ];
  }

  // Status filter
  if (status) {
    where.status = status;
  }

  // Build orderBy clause
  const orderBy = {};
  if (sortBy && sortOrder) {
    orderBy[sortBy] = sortOrder;
  }

  // Execute queries in parallel
  const [companies, total] = await Promise.all([
    prisma.company.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      select: {
        id: true,
        name: true,
        slug: true,
        email: true,
        phone: true,
        website: true,
        status: true,
        onboardingCompleted: true,
        createdAt: true,
        updatedAt: true,
        // Exclude sensitive fields
        // Do not include: users, roles, etc.
      },
    }),
    prisma.company.count({ where }),
  ]);

  return {
    companies,
    total,
  };
}

/**
 * Get company by ID
 * @param {string} companyId
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<Object|null>}
 */
export async function getCompanyById(companyId, tx = prisma) {
  return await tx.company.findFirst({
    where: { id: companyId, deletedAt: null },
    select: {
      id: true,
      name: true,
      slug: true,
      legalName: true,
      email: true,
      phone: true,
      website: true,
      address: true,
      city: true,
      state: true,
      country: true,
      pincode: true,
      status: true,
      timezone: true,
      currency: true,
      logoUrl: true,
      onboardingCompleted: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Get company with summary counts
 * @param {string} companyId
 * @returns {Promise<Object|null>}
 */
export async function getCompanyWithSummary(companyId) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      name: true,
      slug: true,
      legalName: true,
      email: true,
      phone: true,
      website: true,
      address: true,
      city: true,
      state: true,
      country: true,
      pincode: true,
      status: true,
      timezone: true,
      currency: true,
      logoUrl: true,
      onboardingCompleted: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          users: true,
          projects: true,
          subscriptions: true,
        },
      },
    },
  });

  if (!company) {
    return null;
  }

  // Restructure response
  const { _count, ...companyData } = company;
  
  return {
    ...companyData,
    summary: {
      totalUsers: _count.users,
      totalProjects: _count.projects,
      totalSubscriptions: _count.subscriptions,
    },
  };
}

/**
 * Find an existing non-deleted company by name or email (case-insensitive)
 * @param {Object} params
 * @param {string} [params.name] - Company name
 * @param {string} [params.email] - Company email
 * @param {string} [params.excludeCompanyId] - Company UUID to exclude (for updates)
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<Object|null>} Matching company or null
 */
export async function findExistingCompanyByNameOrEmail({ name, email, excludeCompanyId }, tx = prisma) {
  const orConditions = [];
  if (name !== undefined) {
    orConditions.push({ name: { equals: name, mode: 'insensitive' } });
  }
  if (email !== undefined) {
    orConditions.push({ email: { equals: email, mode: 'insensitive' } });
  }
  if (orConditions.length === 0) {
    return null;
  }

  return await tx.company.findFirst({
    where: {
      deletedAt: null,
      ...(excludeCompanyId ? { id: { not: excludeCompanyId } } : {}),
      OR: orConditions,
    },
    select: {
      id: true,
      name: true,
      email: true,
    },
  });
}

/**
 * Generate unique slug from company name
 * @param {string} name - Company name
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<string>} Unique slug
 */
export async function generateUniqueSlug(name, tx = prisma) {
  let slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!slug) {
    slug = 'company';
  }

  // Check if slug exists, if so append number
  let uniqueSlug = slug;
  let counter = 1;

  while (await tx.company.findUnique({ where: { slug: uniqueSlug }, select: { id: true } })) {
    uniqueSlug = `${slug}-${counter}`;
    counter++;
  }

  return uniqueSlug;
}

/**
 * Create a new company
 * @param {Object} data - Company data
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<Object>} Created company
 */
export async function createCompany(data, tx = prisma) {
  return await tx.company.create({
    data: {
      name: data.name,
      slug: data.slug,
      legalName: data.legalName || null,
      email: data.email,
      phone: data.phone,
      website: data.website || null,
      address: data.address || null,
      city: data.city || null,
      state: data.state || null,
      country: data.country || null,
      pincode: data.pincode || null,
      timezone: data.timezone || 'Asia/Kolkata',
      currency: data.currency || 'INR',
      status: 'PENDING',
    },
    select: {
      id: true,
      name: true,
      slug: true,
      legalName: true,
      email: true,
      phone: true,
      website: true,
      address: true,
      city: true,
      state: true,
      country: true,
      pincode: true,
      status: true,
      timezone: true,
      currency: true,
      logoUrl: true,
      onboardingCompleted: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Update company by ID
 * @param {string} companyId - Company UUID
 * @param {Object} data - Update data
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<Object>} Updated company
 */
export async function updateCompanyById(companyId, data, tx = prisma) {
  return await tx.company.update({
    where: { id: companyId },
    data,
    select: {
      id: true,
      name: true,
      slug: true,
      legalName: true,
      email: true,
      phone: true,
      website: true,
      address: true,
      city: true,
      state: true,
      country: true,
      pincode: true,
      status: true,
      timezone: true,
      currency: true,
      logoUrl: true,
      onboardingCompleted: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Update company status with optional optimistic concurrency check
 * @param {string} companyId - Company UUID
 * @param {string} status - New status
 * @param {string} [expectedCurrentStatus] - Expected current status to prevent race conditions
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<Object|null>} Updated company or null if conflict/not found
 */
export async function updateCompanyStatus(
  companyId,
  status,
  expectedCurrentStatus,
  tx = prisma
) {
  const result = await tx.company.updateMany({
    where: {
      id: companyId,
      deletedAt: null,
      ...(expectedCurrentStatus ? { status: expectedCurrentStatus } : {}),
    },
    data: { status },
  });

  if (result.count === 0) {
    return null;
  }

  return await tx.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Count active dependencies that block company archival
 * @param {string} companyId - Company UUID
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<{ activeSubscriptions: number, ongoingProjects: number }>}
 */
export async function getCompanyArchiveBlockers(companyId, tx = prisma) {
  const [activeSubscriptions, ongoingProjects] = await Promise.all([
    tx.subscription.count({
      where: {
        companyId,
        status: { in: ['ACTIVE', 'TRIALING'] },
      },
    }),
    tx.project.count({
      where: {
        companyId,
        status: { in: ['ACTIVE', 'ON_HOLD'] },
      },
    }),
  ]);

  return { activeSubscriptions, ongoingProjects };
}

/**
 * Get company users with pagination, search, filters, and sorting
 * @param {string} companyId - Company UUID
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Users array, total count, and available company roles
 */
export async function getCompanyUsers(
  companyId,
  { page, limit, search, status, role, sortBy = 'createdAt', sortOrder = 'desc' }
) {
  const skip = (page - 1) * limit;

  const where = {
    companyId,
    deletedAt: null,
  };

  if (status) {
    where.status = status;
  }

  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
  }

  if (role) {
    where.memberships = {
      some: {
        role: {
          OR: [
            { slug: { equals: role, mode: 'insensitive' } },
            { name: { equals: role, mode: 'insensitive' } },
          ],
        },
      },
    };
  }

  const [users, total, roles] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [sortBy]: sortOrder },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatarUrl: true,
        status: true,
        scope: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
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
        teamMemberships: {
          select: {
            team: {
              select: {
                id: true,
                name: true,
                department: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.user.count({ where }),
    prisma.role.findMany({
      where: { companyId, isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
      },
    }),
  ]);

  return { users, total, roles };
}

/**
 * Get a single company user by ID with strict tenant isolation
 * Never selects sensitive authentication fields (passwordHash, tokens, etc.)
 * @param {string} companyId - Company UUID
 * @param {string} userId - User UUID
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<Object|null>} Safe user details or null
 */
export async function getCompanyUserById(companyId, userId, tx = prisma) {
  return await tx.user.findFirst({
    where: {
      id: userId,
      companyId,
      deletedAt: null,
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
      emailVerifiedAt: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
      company: {
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
        },
      },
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
              description: true,
            },
          },
        },
      },
      teamMemberships: {
        select: {
          team: {
            select: {
              id: true,
              name: true,
              code: true,
              department: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                },
              },
            },
          },
        },
      },
      projectMemberships: {
        take: 10,
        select: {
          access: true,
          project: {
            select: {
              id: true,
              name: true,
              code: true,
              status: true,
            },
          },
        },
      },
      _count: {
        select: {
          projectMemberships: true,
        },
      },
    },
  });
}

/**
 * Update a company user's status with optimistic concurrency and tenant isolation
 * @param {string} companyId - Company UUID
 * @param {string} userId - User UUID
 * @param {string} newStatus - Target UserStatus
 * @param {string} expectedCurrentStatus - Expected current status
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<Object|null>} Updated safe user or null if conflict
 */
export async function updateCompanyUserStatus(
  companyId,
  userId,
  newStatus,
  expectedCurrentStatus,
  tx = prisma
) {
  const result = await tx.user.updateMany({
    where: {
      id: userId,
      companyId,
      deletedAt: null,
      status: expectedCurrentStatus,
    },
    data: { status: newStatus },
  });

  if (result.count === 0) {
    return null;
  }

  return await tx.user.findFirst({
    where: { id: userId, companyId, deletedAt: null },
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
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Revoke all active sessions for a user across Session and UserSession tables
 * @param {string} companyId - Company UUID
 * @param {string} userId - User UUID
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<number>} Total revoked sessions count
 */
export async function revokeUserActiveSessions(companyId, userId, tx = prisma) {
  const now = new Date();
  const [sessionsRes, userSessionsRes] = await Promise.all([
    tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    }),
    tx.userSession.updateMany({
      where: { userId, companyId, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);

  return (sessionsRes?.count || 0) + (userSessionsRes?.count || 0);
}

/**
 * Fetch active tenant roles belonging to a specific company by IDs
 * @param {string} companyId - Company UUID
 * @param {string[]} roleIds - Role UUIDs
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<Array>} Matching active Role records
 */
export async function getCompanyRolesByIds(companyId, roleIds, tx = prisma) {
  return await tx.role.findMany({
    where: {
      companyId,
      id: { in: roleIds },
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
    },
  });
}

/**
 * Update a company user's UserRole memberships inside a transaction
 * @param {string} companyId - Company UUID
 * @param {string} userId - User UUID
 * @param {string[]} rolesToRemove - Role IDs to remove
 * @param {string[]} rolesToAdd - Role IDs to add
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<Object|null>} Updated user with relations
 */
export async function replaceCompanyUserRoles(
  companyId,
  userId,
  rolesToRemove,
  rolesToAdd,
  tx = prisma
) {
  if (rolesToRemove.length > 0) {
    await tx.userRole.deleteMany({
      where: {
        companyId,
        userId,
        roleId: { in: rolesToRemove },
      },
    });
  }

  if (rolesToAdd.length > 0) {
    await tx.userRole.createMany({
      data: rolesToAdd.map((roleId) => ({
        companyId,
        userId,
        roleId,
      })),
      skipDuplicates: true,
    });
  }

  return await getCompanyUserById(companyId, userId, tx);
}

/**
 * Get company projects with pagination
 * @param {string} companyId - Company UUID
 * @param {Object} options - Pagination options
 * @returns {Promise<Object>} Projects array and total count
 */
export async function getCompanyProjects(companyId, { page, limit }) {
  const skip = (page - 1) * limit;

  const [projects, total] = await Promise.all([
    prisma.project.findMany({
      where: { companyId },
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        stage: true,
        description: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.project.count({ where: { companyId } }),
  ]);

  return { projects, total };
}

/**
 * Get company audit logs with pagination
 * @param {string} companyId - Company UUID
 * @param {Object} options - Pagination options
 * @returns {Promise<Object>} Audit logs array and total count
 */
export async function getCompanyAuditLogs(companyId, { page, limit }) {
  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    prisma.platformAuditLog.findMany({
      where: { companyId },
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
        admin: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.platformAuditLog.count({ where: { companyId } }),
  ]);

  return { logs, total };
}
