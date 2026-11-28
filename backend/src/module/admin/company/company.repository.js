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
 * Get company by ID (for future use)
 * @param {string} companyId
 * @returns {Promise<Object|null>}
 */
export async function getCompanyById(companyId) {
  return await prisma.company.findUnique({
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
 * @param {string} params.name - Company name
 * @param {string} params.email - Company email
 * @param {Object} [tx=prisma] - Prisma client or transaction client
 * @returns {Promise<Object|null>} Matching company or null
 */
export async function findExistingCompanyByNameOrEmail({ name, email }, tx = prisma) {
  return await tx.company.findFirst({
    where: {
      deletedAt: null,
      OR: [
        { name: { equals: name, mode: 'insensitive' } },
        { email: { equals: email, mode: 'insensitive' } },
      ],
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
 * @returns {Promise<Object>} Updated company
 */
export async function updateCompanyById(companyId, data) {
  return await prisma.company.update({
    where: { id: companyId },
    data: {
      name: data.name,
      legalName: data.legalName,
      email: data.email,
      phone: data.phone,
      website: data.website,
      address: data.address,
      city: data.city,
      state: data.state,
      country: data.country,
      pincode: data.pincode,
      timezone: data.timezone,
      currency: data.currency,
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
 * Update company status
 * @param {string} companyId - Company UUID
 * @param {string} status - New status
 * @returns {Promise<Object>} Updated company with old and new status
 */
export async function updateCompanyStatus(companyId, status) {
  // Get current status first
  const current = await prisma.company.findUnique({
    where: { id: companyId },
    select: { status: true },
  });

  if (!current) {
    return null;
  }

  const updated = await prisma.company.update({
    where: { id: companyId },
    data: { status },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return {
    ...updated,
    oldStatus: current.status,
  };
}

/**
 * Get company users with pagination
 * @param {string} companyId - Company UUID
 * @param {Object} options - Pagination options
 * @returns {Promise<Object>} Users array and total count
 */
export async function getCompanyUsers(companyId, { page, limit }) {
  const skip = (page - 1) * limit;

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where: { companyId },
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
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.user.count({ where: { companyId } }),
  ]);

  return { users, total };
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
