import { prisma } from '../config/prisma.js';
import { redis } from '../config/redis.js';
import { minioClient } from '../config/minio.js';
import { env } from '../config/env.js';

export default async function healthRoutes(fastify) {
  fastify.get('/health', {
    schema: {
      tags: ['System'],
      summary: 'System health check',
      description: 'Returns health status of PostgreSQL, MinIO, and Redis',
      response: {
        200: {
          type: 'object',
          properties: {
            status: { type: 'string' },
            uptime: { type: 'number' },
            services: {
              type: 'object',
              properties: {
                database: { type: 'string' },
                storage: { type: 'string' },
                redis: { type: 'string' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    let dbStatus = 'healthy';
    let storageStatus = 'healthy';
    let redisStatus = 'healthy';

    // Test PostgreSQL
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = 'unhealthy';
    }

    // Test MinIO
    try {
      await minioClient.bucketExists(env.MINIO_BUCKET_DOCS);
    } catch {
      storageStatus = 'unhealthy';
    }

    // Test Redis
    try {
      if (redis.status !== 'ready') {
        redisStatus = 'connecting/offline';
      }
    } catch {
      redisStatus = 'unhealthy';
    }

    const overallHealthy = dbStatus === 'healthy' && storageStatus === 'healthy';

    return reply.status(overallHealthy ? 200 : 503).send({
      status: overallHealthy ? 'ok' : 'degraded',
      uptime: process.uptime(),
      services: {
        database: dbStatus,
        storage: storageStatus,
        redis: redisStatus,
      },
    });
  });
}