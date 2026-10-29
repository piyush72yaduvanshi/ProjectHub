/**
 * Admin Authentication Plugin
 * Decorates fastify instance with requireAdmin and requireSuperAdmin middleware
 */

import fp from 'fastify-plugin';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js';

export default fp(async (fastify) => {
  // Decorate fastify instance with requireAdmin middleware
  fastify.decorate('requireAdmin', requireAdmin);
  
  // Decorate fastify instance with requireSuperAdmin middleware
  fastify.decorate('requireSuperAdmin', requireSuperAdmin);
});
