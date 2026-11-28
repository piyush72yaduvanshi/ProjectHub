import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { env } from '../config/env.js';

/**
 * Sign an admin access token (short-lived)
 * @param {object} payload - { adminId, email, role }
 * @returns {string} JWT access token
 */
export const signAdminAccessToken = (payload) => {
  return jwt.sign(
    {
      adminId: payload.adminId,
      email: payload.email,
      role: payload.role,
      type: 'admin',
    },
    env.JWT_SECRET,
    { expiresIn: '15m' } // 15 minutes
  );
};

/**
 * Sign an admin refresh token (long-lived)
 * @param {object} payload - { adminId }
 * @returns {string} JWT refresh token
 */
export const signAdminRefreshToken = (payload) => {
  return jwt.sign(
    {
      adminId: payload.adminId,
      type: 'admin_refresh',
    },
    env.JWT_SECRET,
    { expiresIn: '30d' } // 30 days
  );
};

/**
 * Verify an admin access token
 * @param {string} token - JWT access token
 * @returns {object} Decoded payload
 * @throws {Error} If token is invalid or expired
 */
export const verifyAdminAccessToken = (token) => {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  
  if (decoded.type !== 'admin') {
    throw new Error('Invalid token type');
  }
  
  return decoded;
};

/**
 * Verify an admin refresh token
 * @param {string} token - JWT refresh token
 * @returns {object} Decoded payload
 * @throws {Error} If token is invalid or expired
 */
export const verifyAdminRefreshToken = (token) => {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  
  if (decoded.type !== 'admin_refresh') {
    throw new Error('Invalid token type');
  }
  
  return decoded;
};

/**
 * Hash a refresh token for database storage (deterministic SHA-256)
 * @param {string} token - JWT refresh token
 * @returns {string} SHA-256 hash
 */
export const hashRefreshToken = (token) => {
  return crypto.createHash('sha256').update(token).digest('hex');
};
