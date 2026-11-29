/**
 * Public & Admin Site CMS + Coupons Routes
 */

import { successResponse, errorResponse } from '../../utils/response.js';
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

export async function publicSiteRoutes(fastify) {
  fastify.get('/site-config', async (_req, reply) => {
    const [data, referralProgram] = await Promise.all([
      getPublicSitePayload(),
      getReferralProgram(),
    ]);
    return reply.code(200).send(
      successResponse(
        {
          ...data,
          referralProgram: referralProgram.enabled && referralProgram.showOnLanding ? referralProgram : null,
        },
        'Site configuration retrieved'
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
