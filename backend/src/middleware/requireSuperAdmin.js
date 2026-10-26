import { requireAdmin } from './requireAdmin.js';

/**
 * Middleware to require SUPER_ADMIN role
 * First authenticates admin, then checks role
 * @param {object} request - Fastify request
 * @param {object} reply - Fastify reply
 */
export const requireSuperAdmin = async (request, reply) => {
  // First authenticate the admin
  await requireAdmin(request, reply);

  // Check if reply was already sent (authentication failed)
  if (reply.sent) {
    return;
  }

  // Check if admin has SUPER_ADMIN role
  if (request.admin.role !== 'SUPER_ADMIN') {
    return reply.code(403).send({
      success: false,
      code: 'FORBIDDEN',
      message: 'This action requires SUPER_ADMIN role',
    });
  }
};
