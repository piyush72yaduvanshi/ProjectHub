import { verifyAdminAccessToken } from '../utils/jwt.js';
import { findAdminById } from '../module/admin/auth/auth.repository.js';

/**
 * Middleware to protect platform admin routes
 * Verifies JWT access token and validates admin status
 * @param {object} request - Fastify request
 * @param {object} reply - Fastify reply
 */
export const requireAdmin = async (request, reply) => {
  try {
    // Extract Authorization header
    const authHeader = request.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Missing or malformed Authorization header',
      });
    }

    // Extract token
    const token = authHeader.split(' ')[1];
    
    if (!token) {
      return reply.code(401).send({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'No token provided',
      });
    }

    // Verify JWT token
    let decoded;
    try {
      decoded = verifyAdminAccessToken(token);
    } catch (err) {
      return reply.code(401).send({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired token',
      });
    }

    // Validate token type (should be "admin")
    if (decoded.type !== 'admin') {
      return reply.code(401).send({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid token type',
      });
    }

    // Extract adminId from token
    const { adminId } = decoded;

    if (!adminId) {
      return reply.code(401).send({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid token payload',
      });
    }

    // Find admin in database
    const admin = await findAdminById(adminId);

    if (!admin) {
      return reply.code(401).send({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Admin not found',
      });
    }

    // Check if admin is active
    if (!admin.isActive) {
      return reply.code(403).send({
        success: false,
        code: 'ACCOUNT_DEACTIVATED',
        message: 'Your admin account has been deactivated',
      });
    }

    // Attach admin to request (without passwordHash)
    request.admin = {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      isActive: admin.isActive,
    };

  } catch (error) {
    // Log error for debugging (without exposing to client)
    request.log.error(error, 'Admin authentication error');
    
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Authentication failed',
    });
  }
};
