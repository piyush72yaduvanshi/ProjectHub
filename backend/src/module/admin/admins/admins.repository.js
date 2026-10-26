import { prisma } from '../../../config/prisma.js';

/**
 * Find all admins with pagination and filters
 * @param {object} filters - Query filters
 * @param {number} filters.page - Page number
 * @param {number} filters.limit - Items per page
 * @param {string} filters.role - Filter by role
 * @param {string} filters.search - Search by name or email
 * @param {boolean} filters.status - Filter by isActive status
 * @param {string} filters.sortBy - Sort field
 * @param {string} filters.sortOrder - Sort order (asc/desc)
 * @returns {Promise<object>} Admins array and total count
 */
export const findAllAdmins = async (filters) => {
  const { page, limit, role, search, status, sortBy, sortOrder } = filters;

  // Build where clause
  const where = {};

  if (role) {
    where.role = role;
  }

  if (typeof status === 'boolean') {
    where.isActive = status;
  }

  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
  }

  // Calculate pagination
  const skip = (page - 1) * limit;

  // Execute query
  const [admins, total] = await Promise.all([
    prisma.platformAdmin.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [sortBy]: sortOrder },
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
    }),
    prisma.platformAdmin.count({ where }),
  ]);

  return { admins, total };
};

/**
 * Create a new platform admin
 * @param {object} data - Admin data
 * @param {string} data.name - Admin name
 * @param {string} data.email - Admin email
 * @param {string} data.passwordHash - Hashed password
 * @param {string} data.role - Admin role
 * @returns {Promise<object>} Created admin
 */
export const createAdmin = async (data) => {
  try {
    return await prisma.platformAdmin.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        role: data.role,
        isActive: true,
      },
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
  } catch (error) {
    // Handle unique constraint violation (duplicate email)
    if (error.code === 'P2002') {
      const err = new Error('Admin with this email already exists');
      err.code = 'DUPLICATE_EMAIL';
      err.statusCode = 409;
      throw err;
    }
    throw error;
  }
};

/**
 * Update admin by ID
 * @param {string} adminId - Admin UUID
 * @param {object} data - Update data
 * @param {string} data.name - Admin name (optional)
 * @param {string} data.email - Admin email (optional)
 * @returns {Promise<object>} Updated admin
 */
export const updateAdminById = async (adminId, data) => {
  try {
    return await prisma.platformAdmin.update({
      where: { id: adminId },
      data,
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
  } catch (error) {
    // Handle unique constraint violation (duplicate email)
    if (error.code === 'P2002') {
      const err = new Error('Admin with this email already exists');
      err.code = 'DUPLICATE_EMAIL';
      err.statusCode = 409;
      throw err;
    }
    // Handle not found
    if (error.code === 'P2025') {
      const err = new Error('Admin not found');
      err.code = 'ADMIN_NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }
    throw error;
  }
};

/**
 * Update admin status
 * @param {string} adminId - Admin UUID
 * @param {boolean} isActive - New status
 * @returns {Promise<object>} Updated admin with old and new status
 */
export const updateAdminStatus = async (adminId, isActive) => {
  try {
    // First get current status for audit log
    const currentAdmin = await prisma.platformAdmin.findUnique({
      where: { id: adminId },
      select: { isActive: true },
    });

    if (!currentAdmin) {
      const err = new Error('Admin not found');
      err.code = 'ADMIN_NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }

    const updatedAdmin = await prisma.platformAdmin.update({
      where: { id: adminId },
      data: { isActive },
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

    return {
      ...updatedAdmin,
      oldStatus: currentAdmin.isActive,
      newStatus: isActive,
    };
  } catch (error) {
    if (error.statusCode) throw error;
    // Handle not found
    if (error.code === 'P2025') {
      const err = new Error('Admin not found');
      err.code = 'ADMIN_NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }
    throw error;
  }
};

/**
 * Update admin role
 * @param {string} adminId - Admin UUID
 * @param {string} role - New role
 * @returns {Promise<object>} Updated admin with old and new role
 */
export const updateAdminRole = async (adminId, role) => {
  try {
    // First get current role for audit log
    const currentAdmin = await prisma.platformAdmin.findUnique({
      where: { id: adminId },
      select: { role: true },
    });

    if (!currentAdmin) {
      const err = new Error('Admin not found');
      err.code = 'ADMIN_NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }

    const updatedAdmin = await prisma.platformAdmin.update({
      where: { id: adminId },
      data: { role },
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

    return {
      ...updatedAdmin,
      oldRole: currentAdmin.role,
      newRole: role,
    };
  } catch (error) {
    if (error.statusCode) throw error;
    // Handle not found
    if (error.code === 'P2025') {
      const err = new Error('Admin not found');
      err.code = 'ADMIN_NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }
    throw error;
  }
};

/**
 * Count active SUPER_ADMINs
 * @returns {Promise<number>} Count of active SUPER_ADMINs
 */
export const countActiveSuperAdmins = async () => {
  return await prisma.platformAdmin.count({
    where: {
      role: 'SUPER_ADMIN',
      isActive: true,
    },
  });
};
