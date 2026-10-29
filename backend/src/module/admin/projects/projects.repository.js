/**
 * Projects Repository
 * Prisma queries for Project model - admin oversight
 */

import { prisma } from '../../../config/prisma.js';

/**
 * Find projects with filters
 * @param {Object} params - Query parameters
 * @param {number} params.page - Page number
 * @param {number} params.limit - Items per page
 * @param {string} [params.companyId] - Filter by company ID
 * @param {string} [params.status] - Filter by status
 * @param {string} [params.stage] - Filter by stage
 * @param {string} [params.ownerId] - Filter by owner ID
 * @param {Date} [params.dateFrom] - Filter from date
 * @param {Date} [params.dateTo] - Filter to date
 * @param {string} [params.sortBy] - Sort field
 * @param {string} [params.sortOrder] - Sort direction
 * @returns {Promise<Object>}
 */
export async function findProjects({
  page,
  limit,
  companyId,
  status,
  stage,
  ownerId,
  dateFrom,
  dateTo,
  sortBy = 'createdAt',
  sortOrder = 'desc',
}) {
  const skip = (page - 1) * limit;
  
  const where = {
    deletedAt: null,
  };

  if (companyId) {
    where.companyId = companyId;
  }

  if (status) {
    where.status = status;
  }

  if (stage) {
    where.stage = stage;
  }

  if (ownerId) {
    where.ownerId = ownerId;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = dateFrom;
    }
    if (dateTo) {
      where.createdAt.lte = dateTo;
    }
  }

  const [projects, total] = await Promise.all([
    prisma.project.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        [sortBy]: sortOrder,
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        _count: {
          select: {
            members: true,
            tasks: true,
            documents: true,
          },
        },
      },
    }),
    prisma.project.count({ where }),
  ]);

  return {
    projects,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Find project by ID with full details
 * @param {string} projectId - Project UUID
 * @returns {Promise<Object|null>}
 */
export async function findProjectById(projectId) {
  return prisma.project.findUnique({
    where: { id: projectId },
    include: {
      company: {
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
        },
      },
      client: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      lead: {
        select: {
          id: true,
          leadName: true,
          email: true,
          status: true,
        },
      },
      owner: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      createdBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
      assignments: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
      _count: {
        select: {
          documents: true,
          tasks: true,
          members: true,
          assignments: true,
          designs: true,
          testCases: true,
          queries: true,
          conflicts: true,
        },
      },
    },
  });
}

/**
 * Get project stage distribution
 * @param {Object} params - Query parameters
 * @param {string} [params.companyId] - Filter by company
 * @param {Date} [params.dateFrom] - Filter from date
 * @param {Date} [params.dateTo] - Filter to date
 * @returns {Promise<Array>}
 */
export async function getProjectStageDistribution({ companyId, dateFrom, dateTo }) {
  const where = {
    deletedAt: null,
  };

  if (companyId) {
    where.companyId = companyId;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = dateFrom;
    }
    if (dateTo) {
      where.createdAt.lte = dateTo;
    }
  }

  const distribution = await prisma.project.groupBy({
    by: ['stage'],
    where,
    _count: {
      id: true,
    },
  });

  return distribution.map((item) => ({
    stage: item.stage,
    count: item._count.id,
  }));
}

/**
 * Get project status distribution
 * @param {Object} params - Query parameters
 * @param {string} [params.companyId] - Filter by company
 * @param {Date} [params.dateFrom] - Filter from date
 * @param {Date} [params.dateTo] - Filter to date
 * @returns {Promise<Array>}
 */
export async function getProjectStatusDistribution({ companyId, dateFrom, dateTo }) {
  const where = {
    deletedAt: null,
  };

  if (companyId) {
    where.companyId = companyId;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = dateFrom;
    }
    if (dateTo) {
      where.createdAt.lte = dateTo;
    }
  }

  const distribution = await prisma.project.groupBy({
    by: ['status'],
    where,
    _count: {
      id: true,
    },
  });

  return distribution.map((item) => ({
    status: item.status,
    count: item._count.id,
  }));
}
