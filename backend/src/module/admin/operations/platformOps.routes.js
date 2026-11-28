/**
 * Platform Operations Extended Routes (/api/v1/admin/operations/*)
 * Operational telemetry, company overview, and idempotent background job monitoring/retries.
 */

import { prisma } from '../../../config/prisma.js';
import { env } from '../../../config/env.js';
import { redis } from '../../../config/redis.js';
import { minioClient } from '../../../config/minio.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { getConnectedSocketCount } from '../../realtime/wsHub.js';
import { isLiveGatewayConfigured } from '../../billing/paymentGateway.js';
import { runBillingLifecycleJobs } from '../../../jobs/billingJobs.js';
import { createAuditLog } from '../auth/auth.repository.js';

export default async function platformOpsExtendedRoutes(fastify) {
  // Operational health & platform summary
  fastify.get('/overview', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    let dbOk = false;
    let redisOk = false;
    let minioOk = false;

    try {
      await prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }
    try {
      const pong = await redis.ping();
      redisOk = pong === 'PONG';
    } catch {
      redisOk = false;
    }
    try {
      await minioClient.bucketExists(env.MINIO_BUCKET_DOCS);
      minioOk = true;
    } catch {
      minioOk = false;
    }

    const [
      companiesCount,
      activeSubscriptions,
      failedBillingEvents,
      openTickets,
      recentJobs,
    ] = await Promise.all([
      prisma.company.count({ where: { deletedAt: null } }),
      prisma.subscription.count({ where: { status: { in: ['ACTIVE', 'TRIALING'] } } }),
      prisma.billingEvent.count({ where: { failedAt: { not: null } } }),
      prisma.supportTicket.count({ where: { status: { notIn: ['RESOLVED', 'CLOSED'] } } }),
      prisma.backgroundJobRun.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
    ]);

    return reply.code(200).send(
      successResponse(
        {
          telemetry: {
            database: dbOk ? 'HEALTHY' : 'DOWN',
            redis: redisOk ? 'HEALTHY' : 'DOWN',
            objectStorage: minioOk ? 'HEALTHY' : 'DOWN',
            websocketConnections: getConnectedSocketCount(),
            emailProvider: env.SMTP_HOST ? 'SMTP_CONFIGURED' : 'DEV_FALLBACK',
            paymentGateway: isLiveGatewayConfigured() ? 'RAZORPAY_LIVE_OR_TEST' : 'SANDBOX_LOCAL',
          },
          metrics: {
            companiesCount,
            activeSubscriptions,
            failedBillingEvents,
            openTickets,
          },
          recentJobs,
        },
        'Platform operations overview retrieved'
      )
    );
  });

  // List background job runs
  fastify.get('/jobs', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    const jobs = await prisma.backgroundJobRun.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return reply.code(200).send(successResponse({ jobs }, 'Background job history retrieved'));
  });

  // Safely execute / retry an idempotent background job (Super Admin only)
  fastify.post('/jobs/:jobName/run', { preHandler: [fastify.requireSuperAdmin] }, async (req, reply) => {
    const jobName = String(req.params.jobName || '').toUpperCase();
    if (!['BILLING_LIFECYCLE'].includes(jobName)) {
      return reply.code(400).send(errorResponse('UNSUPPORTED_JOB', `Job ${jobName} is not an allowed idempotent job`));
    }

    const startedAt = new Date();
    try {
      const summary = await runBillingLifecycleJobs();
      const jobRun = await prisma.backgroundJobRun.create({
        data: {
          jobName,
          status: 'SUCCESS',
          attempts: 1,
          summary,
          startedAt,
          finishedAt: new Date(),
        },
      });

      await createAuditLog({
        adminId: req.admin.id,
        action: 'BACKGROUND_JOB_EXECUTED',
        entityType: 'BackgroundJobRun',
        entityId: jobRun.id,
        newValues: { jobName, summary },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });

      return reply.code(200).send(successResponse({ jobRun }, 'Background job executed successfully'));
    } catch (err) {
      const jobRun = await prisma.backgroundJobRun.create({
        data: {
          jobName,
          status: 'FAILED',
          attempts: 1,
          errorMessage: err.message,
          startedAt,
          finishedAt: new Date(),
        },
      });
      return reply.code(500).send(errorResponse('JOB_EXECUTION_FAILED', err.message, { jobRun }));
    }
  });
}
