/**
 * Public & Admin Site CMS + Coupons Routes
 */

import { prisma } from '../../config/prisma.js';
import { successResponse, errorResponse } from '../../utils/response.js';
import { getApiMetrics } from '../../plugins/observability.js';
import { getConnectedSocketCount } from '../realtime/wsHub.js';
import {
  getSiteConfig,
  updateSiteConfig,
  getCoupons,
  getPublicSitePayload,
  createCoupon,
  updateCoupon,
  deleteCoupon,
} from './siteConfig.service.js';
import {
  getReferralProgram,
  updateReferralProgram,
  getAdminReferralStats,
} from './referral.service.js';

async function getPublicPlans() {
  const plans = await prisma.plan.findMany({
    where: { status: 'ACTIVE', isPublic: true },
    orderBy: { priceMonthly: 'asc' },
    include: { limits: true },
  });
  return plans.map((p) => ({
    ...p,
    priceMonthly: Number(p.priceMonthly),
    priceYearly: Number(p.priceYearly),
    limits: (p.limits || []).map((l) => ({
      ...l,
      limitValue: Number(l.limitValue),
    })),
  }));
}

export async function publicSiteRoutes(fastify) {
  fastify.get('/site-config', async (_req, reply) => {
    const [data, referralProgram, plans] = await Promise.all([
      getPublicSitePayload(),
      getReferralProgram(),
      getPublicPlans(),
    ]);
    return reply.code(200).send(
      successResponse(
        {
          ...data,
          plans,
          referralProgram: referralProgram.enabled && referralProgram.showOnLanding ? referralProgram : null,
        },
        'Site configuration retrieved'
      )
    );
  });

  fastify.get('/plans', async (_req, reply) => {
    const plans = await getPublicPlans();
    return reply.code(200).send(successResponse({ plans }, 'Public plans retrieved'));
  });

  fastify.get('/platform-stats', async (_req, reply) => {
    const [
      activeCompanies,
      totalProjects,
      totalTasks,
      completedTasks,
      totalDocuments,
      totalTestCases,
      stageGroups,
    ] = await Promise.all([
      prisma.company.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
      prisma.project.count({ where: { deletedAt: null } }),
      prisma.task.count({ where: { deletedAt: null } }),
      prisma.task.count({ where: { deletedAt: null, status: 'DONE' } }),
      prisma.projectDocument.count(),
      prisma.testCase.count(),
      prisma.project.groupBy({ by: ['stage'], where: { deletedAt: null }, _count: { _all: true } }),
    ]);

    const stages = stageGroups.reduce((acc, row) => {
      acc[row.stage] = row._count._all;
      return acc;
    }, {});

    return reply.code(200).send(
      successResponse(
        {
          stats: {
            activeCompanies,
            totalProjects,
            totalTasks,
            completedTasks,
            totalDocuments,
            totalTestCases,
            stages,
            uptimeSeconds: Math.round(process.uptime()),
            websocketConnections: getConnectedSocketCount(),
            apiMetrics: getApiMetrics(),
          },
        },
        'Live platform stats retrieved'
      )
    );
  });
}

export async function adminSiteRoutes(fastify) {
  fastify.get('/', { preHandler: [fastify.requireAdmin] }, async (_req, reply) => {
    const [config, coupons, referralStats] = await Promise.all([
      getSiteConfig(),
      getCoupons(),
      getAdminReferralStats(),
    ]);
    return reply
      .code(200)
      .send(successResponse({ config, coupons, referralStats }, 'Site CMS config retrieved'));
  });

  fastify.put('/referral', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    try {
      const program = await updateReferralProgram(req.body || {});
      return reply.code(200).send(successResponse({ program }, 'Referral program updated'));
    } catch (err) {
      return reply
        .code(err.statusCode || 500)
        .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message));
    }
  });

  fastify.put('/', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    try {
      const config = await updateSiteConfig(req.body || {});
      return reply.code(200).send(successResponse({ config }, 'Site configuration updated'));
    } catch (err) {
      return reply
        .code(err.statusCode || 500)
        .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message));
    }
  });

  fastify.post('/coupons', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    try {
      const coupon = await createCoupon(req.body || {});
      return reply.code(201).send(successResponse({ coupon }, 'Coupon created'));
    } catch (err) {
      return reply
        .code(err.statusCode || 500)
        .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message));
    }
  });

  fastify.patch('/coupons/:couponId', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    try {
      const coupon = await updateCoupon(req.params.couponId, req.body || {});
      return reply.code(200).send(successResponse({ coupon }, 'Coupon updated'));
    } catch (err) {
      return reply
        .code(err.statusCode || 500)
        .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message));
    }
  });

  fastify.delete('/coupons/:couponId', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    try {
      await deleteCoupon(req.params.couponId);
      return reply.code(200).send(successResponse({ deleted: true }, 'Coupon removed'));
    } catch (err) {
      return reply
        .code(err.statusCode || 500)
        .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message));
    }
  });
}
