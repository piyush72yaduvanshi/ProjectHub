import { hashPassword } from '../../../utils/password.js';
import { createAuditLog, revokeAllAdminSessions } from '../auth/auth.repository.js';
import {
  findAllAdmins,
  createAdmin as createAdminRepo,
  updateAdminById,
  updateAdminStatus as updateAdminStatusRepo,
  updateAdminRole as updateAdminRoleRepo,
  countActiveSuperAdmins,
} from './admins.repository.js';
import {
  listAdminsQuerySchema,
  createAdminSchema,
  updateAdminSchema,
  updateAdminStatusSchema,
  updateAdminRoleSchema,
  uuidSchema,
} from '../../../validators/admin.validator.js';

/**
 * List all admins with pagination and filters
 * @param {object} query - Query parameters
 * @param {object} context - Request context
 * @returns {Promise<object>} Admins list with pagination
 */
export const listAdmins = async (query) => {
  // Validate and parse query
  const validated = listAdminsQuerySchema.parse(query);

  // Fetch admins from repository
  const { admins, total } = await findAllAdmins(validated);

  // Calculate pagination metadata
  const totalPages = Math.ceil(total / validated.limit);

  return {
    admins,
    pagination: {
      page: validated.page,
      limit: validated.limit,
      total,
      totalPages,
    },
  };
};

/**
 * Create a new platform admin
 * @param {object} data - Admin data
 * @param {string} creatorId - ID of admin creating this admin
 * @param {object} context - Request context
 * @returns {Promise<object>} Created admin
 */
export const createAdmin = async (data, creatorId, context = {}) => {
  // Validate input
  const validated = createAdminSchema.parse(data);

  // Hash password
  const passwordHash = await hashPassword(validated.password);

  // Create admin
  const admin = await createAdminRepo({
    name: validated.name,
    email: validated.email,
    passwordHash,
    role: validated.role,
  });

  // Create audit log
  await createAuditLog({
    adminId: creatorId,
    action: 'ADMIN_CREATED',
    entityType: 'PlatformAdmin',
    entityId: admin.id,
    newValues: {
      name: admin.name,
      email: admin.email,
      role: admin.role,
    },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return admin;
};

/**
 * Update admin details
 * @param {string} adminId - Admin UUID to update
 * @param {object} data - Update data
 * @param {string} requesterId - ID of admin making the request
 * @param {object} context - Request context
 * @returns {Promise<object>} Updated admin
 */
export const updateAdmin = async (adminId, data, requesterId, context = {}) => {
  // Validate UUID
  uuidSchema.parse(adminId);

  // Validate input
  const validated = updateAdminSchema.parse(data);

  // Check if trying to update email and it's own account
  if (validated.email && adminId === requesterId) {
    const error = new Error('You cannot change your own email address');
    error.code = 'SELF_EMAIL_CHANGE_FORBIDDEN';
    error.statusCode = 403;
    throw error;
  }

  // Get current admin data for audit log
  const oldAdmin = await updateAdminById(adminId, {});

  // Update admin
  const updatedAdmin = await updateAdminById(adminId, validated);

  // Prepare old and new values for audit log
  const oldValues = {};
  const newValues = {};

  if (validated.name) {
    oldValues.name = oldAdmin.name;
    newValues.name = validated.name;
  }
  if (validated.email) {
    oldValues.email = oldAdmin.email;
    newValues.email = validated.email;
  }

  // Create audit log
  await createAuditLog({
    adminId: requesterId,
    action: 'ADMIN_UPDATED',
    entityType: 'PlatformAdmin',
    entityId: adminId,
    oldValues,
    newValues,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return updatedAdmin;
};

/**
 * Update admin status (activate/deactivate)
 * @param {string} adminId - Admin UUID to update
 * @param {object} data - Status data
 * @param {string} requesterId - ID of admin making the request
 * @param {object} context - Request context
 * @returns {Promise<object>} Updated admin
 */
export const updateAdminStatus = async (adminId, data, requesterId, context = {}) => {
  // Validate UUID
  uuidSchema.parse(adminId);

  // Validate input
  const validated = updateAdminStatusSchema.parse(data);

  // Prevent self-deactivation
  if (adminId === requesterId && !validated.isActive) {
    const error = new Error('You cannot deactivate your own account');
    error.code = 'SELF_DEACTIVATION_FORBIDDEN';
    error.statusCode = 403;
    throw error;
  }

  // Update status
  const result = await updateAdminStatusRepo(adminId, validated.isActive);

  // If deactivating, revoke all sessions
  if (!validated.isActive) {
    await revokeAllAdminSessions(adminId);
  }

  // Create audit log
  await createAuditLog({
    adminId: requesterId,
    action: 'ADMIN_STATUS_CHANGED',
    entityType: 'PlatformAdmin',
    entityId: adminId,
    oldValues: { isActive: result.oldStatus },
    newValues: { isActive: result.newStatus },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  // Remove temporary fields before returning
  const { oldStatus, newStatus, ...admin } = result;
  return admin;
};

/**
 * Update admin role
 * @param {string} adminId - Admin UUID to update
 * @param {object} data - Role data
 * @param {string} requesterId - ID of admin making the request
 * @param {object} context - Request context
 * @returns {Promise<object>} Updated admin
 */
export const updateAdminRole = async (adminId, data, requesterId, context = {}) => {
  // Validate UUID
  uuidSchema.parse(adminId);

  // Validate input
  const validated = updateAdminRoleSchema.parse(data);

  // Prevent self-role change
  if (adminId === requesterId) {
    const error = new Error('You cannot change your own role');
    error.code = 'SELF_ROLE_CHANGE_FORBIDDEN';
    error.statusCode = 403;
    throw error;
  }

  // Get current admin to check if demoting from SUPER_ADMIN
  const result = await updateAdminRoleRepo(adminId, validated.role);

  // Check last SUPER_ADMIN protection (if changing from SUPER_ADMIN to something else)
  if (result.oldRole === 'SUPER_ADMIN' && validated.role !== 'SUPER_ADMIN') {
    const activeSuperAdminCount = await countActiveSuperAdmins();
    if (activeSuperAdminCount === 0) {
      // Rollback - revert the role change
      await updateAdminRoleRepo(adminId, 'SUPER_ADMIN');
      const error = new Error('Cannot demote the last active SUPER_ADMIN');
      error.code = 'LAST_SUPER_ADMIN_PROTECTION';
      error.statusCode = 400;
      throw error;
    }
  }

  // Create audit log
  await createAuditLog({
    adminId: requesterId,
    action: 'ADMIN_ROLE_CHANGED',
    entityType: 'PlatformAdmin',
    entityId: adminId,
    oldValues: { role: result.oldRole },
    newValues: { role: result.newRole },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  // Remove temporary fields before returning
  const { oldRole, newRole, ...admin } = result;
  return admin;
};
