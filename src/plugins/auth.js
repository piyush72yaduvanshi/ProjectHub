import fp from 'fastify-plugin';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';

export default fp(async (fastify) => {
  fastify.decorate('authenticate', async (request, reply) => {
    try {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.code(401).send({
          success: false,
          code: 'UNAUTHORIZED',
          message: 'Missing or malformed Authorization header',
        });
      }

      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, env.JWT_SECRET);

      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, email: true, name: true, role: true, isActive: true },
      });

      if (!user || !user.isActive) {
        return reply.code(401).send({
          success: false,
          code: 'UNAUTHORIZED',
          message: 'User not found or deactivated',
        });
      }

      request.user = user;
    } catch (err) {
      return reply.code(401).send({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired token',
      });
    }
  });
});