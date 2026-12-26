import { prisma } from '../config/prisma.js';
import { redis } from '../config/redis.js';
import { minioClient } from '../config/minio.js';
import { env } from '../config/env.js';
import { getApiMetrics } from '../plugins/observability.js';
import { getConnectedSocketCount } from '../module/realtime/wsHub.js';

async function checkReadiness() {
  let dbStatus = 'healthy';
  let storageStatus = 'healthy';
  let redisStatus = 'healthy';

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = 'unhealthy';
  }

  try {
    const buckets=await Promise.all([minioClient.bucketExists(env.MINIO_BUCKET_DOCS),minioClient.bucketExists(env.MINIO_BUCKET_ASSETS)]);
    if(!buckets.every(Boolean)) storageStatus="unhealthy";
  } catch {
    storageStatus = 'unhealthy';
  }

  try {
    const pong = await redis.ping();
    if (pong !== 'PONG') redisStatus = 'unhealthy';
  } catch {
    redisStatus = 'unhealthy';
  }

  const overallHealthy = dbStatus === 'healthy' && storageStatus === 'healthy' && redisStatus === 'healthy';
  return {
    overallHealthy,
    services: {
      database: dbStatus,
      storage: storageStatus,
      redis: redisStatus,
    },
  };
}

export default async function healthRoutes(fastify) {
  // Fast liveness probe (no external dependency calls)
  fastify.get('/health/live', async (req, reply) => {
    return reply.code(200).send({
      status: 'alive',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness probe (PostgreSQL + Redis + MinIO)
  fastify.get('/health/ready', async (req, reply) => {
    const { overallHealthy, services } = await checkReadiness();
    return reply.status(overallHealthy ? 200 : 503).send({
      status: overallHealthy ? 'ready' : 'degraded',
      uptime: process.uptime(),
      services,
    });
  });

  // Backward-compatible /api/v1/health
  fastify.get('/health', async (req, reply) => {
    const { overallHealthy, services } = await checkReadiness();
    return reply.status(overallHealthy ? 200 : 503).send({
      status: overallHealthy ? 'ok' : 'degraded',
      uptime: process.uptime(),
      services,
      websocketConnections: getConnectedSocketCount(),
      metrics: getApiMetrics(),
    });
  });
}
