import fp from 'fastify-plugin';
import helmet from '@fastify/helmet';
import { env } from '../config/env.js';

export default fp(async (fastify) => {
  const isProd = env.NODE_ENV === 'production';
  await fastify.register(helmet, {
    contentSecurityPolicy: isProd
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", 'data:', 'blob:'],
            connectSrc: ["'self'", 'ws:', 'wss:'],
          },
        }
      : false,
    hsts: isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
  });
});
