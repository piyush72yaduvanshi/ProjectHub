/**
 * Tenant Billing & Subscription Portal Routes (/api/v1/tenant/billing/*)
 */

import { prisma } from '../../../config/prisma.js';
import { env } from '../../../config/env.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import {
  calculateGstBreakdown,
  calculateProration,
  generateInvoiceNumber,
  isValidGstin,
  renderInvoiceHtml,
} from '../../../utils/billingMath.js';
import {
  createPaymentOrder,
  getPublicGatewayConfig,
  isLiveGatewayConfigured,
  signSandboxCheckout,
  verifyCheckoutSignature,
} from '../../billing/paymentGateway.js';
import { checkCompanyLimit, getEffectiveSubscription } from '../../billing/subscriptionLimits.js';
import {
  createTenantAuditLog,
  createTenantNotification,
  requireTenantPermission,
} from '../shared/tenant.helpers.js';
import { sendBillingEmail } from '../../../utils/email.js';
import { validateCouponForAmount } from '../../site/siteConfig.service.js';
import { getCompanyReferralSummary, consumeReferralWalletCredit } from '../../site/referral.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply.code(status).send(
    errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message || fallback)
  );
}

function addBillingPeriod(startDate, billingInterval) {
  const end = new Date(startDate);
  if (billingInterval === 'ANNUAL') {
    end.setUTCFullYear(end.getUTCFullYear() + 1);
  } else {
    end.setUTCMonth(end.getUTCMonth() + 1);
  }
  return end;
}

function getPlanPrice(plan, billingInterval) {
  return billingInterval === 'ANNUAL' ? Number(plan.priceYearly) : Number(plan.priceMonthly);
}

export default async function tenantBillingRoutes(fastify) {
  // List available public active plans
  fastify.get(
    '/plans',
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      try {
        const plans = await prisma.plan.findMany({
          where: { status: 'ACTIVE', isPublic: true },
          orderBy: { priceMonthly: 'asc' },
          include: {
            limits: true,
            features: { include: { feature: true } },
          },
        });
        return reply.code(200).send(
          successResponse(
            {
              plans: plans.map((p) => ({
                ...p,
                priceMonthly: Number(p.priceMonthly),
                priceYearly: Number(p.priceYearly),
                limits: p.limits.map((l) => ({
                  ...l,
                  limitValue: Number(l.limitValue),
                })),
              })),
            },
            'Plans retrieved successfully'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to retrieve plans');
      }
    }
  );

  // Get company billing overview: subscription, usage vs limits, billing profile, recent invoices
  fastify.get(
    '/overview',
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const [company, subscription, latestSub, billingCustomer, invoices, userLimit] =
          await Promise.all([
            prisma.company.findUnique({
              where: { id: companyId },
              select: { id: true, name: true, email: true, status: true },
            }),
            getEffectiveSubscription(companyId),
            prisma.subscription.findFirst({
              where: { companyId },
              orderBy: { createdAt: 'desc' },
              include: { plan: { include: { limits: true } } },
            }),
            prisma.billingCustomer.findUnique({ where: { companyId } }),
            prisma.invoice.findMany({
              where: { companyId },
              orderBy: { createdAt: 'desc' },
              take: 10,
              include: { items: true, payments: true },
            }),
            checkCompanyLimit(companyId, 'MAX_USERS', 0),
          ]);

        const activeSub = subscription || latestSub;

        return reply.code(200).send(
          successResponse(
            {
              company,
              subscription: activeSub
                ? {
                    ...activeSub,
                    plan: activeSub.plan
                      ? {
                          ...activeSub.plan,
                          priceMonthly: Number(activeSub.plan.priceMonthly),
                          priceYearly: Number(activeSub.plan.priceYearly),
                          limits: (activeSub.plan.limits || []).map((l) => ({
                            ...l,
                            limitValue: Number(l.limitValue),
                          })),
                        }
                      : null,
                  }
                : null,
              billingProfile: billingCustomer
                ? {
                    id: billingCustomer.id,
                    billingEmail: billingCustomer.billingEmail || company?.email || '',
                    provider: billingCustomer.provider,
                    providerCustomerId: billingCustomer.providerCustomerId,
                  }
                : {
                    billingEmail: company?.email || '',
                  },
              usage: {
                users: userLimit,
              },
              recentInvoices: invoices.map((inv) => ({
                ...inv,
                amount: Number(inv.amount),
              })),
              gateway: getPublicGatewayConfig(),
              platformGst: {
                companyName: env.PLATFORM_COMPANY_NAME,
                gstin: env.PLATFORM_GSTIN,
                stateCode: env.PLATFORM_STATE_CODE,
                defaultGstRate: env.GST_DEFAULT_RATE,
              },
            },
            'Billing overview retrieved successfully'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load billing overview');
      }
    }
  );

  // Update tenant billing email / GST profile
  fastify.patch(
    '/profile',
    { preHandler: [fastify.authenticate, requireTenantPermission('settings.update')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const billingEmail = req.body?.billingEmail
          ? String(req.body.billingEmail).trim().toLowerCase()
          : undefined;
        const gstin = req.body?.gstin ? String(req.body.gstin).trim().toUpperCase() : undefined;

        if (billingEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid billing email'));
        }
        if (gstin && !isValidGstin(gstin)) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Invalid Indian GSTIN format'));
        }

        const existing = await prisma.billingCustomer.findUnique({ where: { companyId } });
        const customer = existing
          ? await prisma.billingCustomer.update({
              where: { companyId },
              data: {
                ...(billingEmail ? { billingEmail } : {}),
              },
            })
          : await prisma.billingCustomer.create({
              data: {
                companyId,
                provider: 'RAZORPAY',
                providerCustomerId: `cust_${companyId.slice(0, 12)}`,
                billingEmail: billingEmail || null,
              },
            });

        await createTenantAuditLog({
          companyId,
          actorUserId: req.user.id,
          action: 'BILLING_PROFILE_UPDATED',
          entityType: 'BillingCustomer',
          entityId: customer.id,
          newValues: { billingEmail: customer.billingEmail, ...(gstin ? { gstin } : {}) },
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
          requestId: req.id,
        });

        return reply
          .code(200)
          .send(successResponse({ billingProfile: customer, gstin: gstin || null }, 'Billing profile updated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to update billing profile');
      }
    }
  );

  // Get company referral code, rewards, and wallet credit
  fastify.get(
    '/referrals',
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      try {
        const data = await getCompanyReferralSummary(req.user.companyId);
        return reply.code(200).send(successResponse(data, 'Referral summary retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to fetch referral summary');
      }
    }
  );

  // Validate promotional coupon code
  fastify.post(
    '/validate-coupon',
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      try {
        const { code, amount = 0 } = req.body || {};
        const result = await validateCouponForAmount(code, Number(amount) || 0);
        return reply.code(200).send(successResponse(result, 'Coupon applied'));
      } catch (err) {
        return handleErr(err, req, reply, 'Invalid coupon code');
      }
    }
  );

  // Subscribe to a plan (creates subscription + GST invoice + payment order)
  fastify.post(
    '/subscribe',
    { preHandler: [fastify.authenticate, requireTenantPermission('settings.update')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const {
          planId,
          billingInterval = 'MONTHLY',
          buyerGstin = '',
          buyerStateCode = '',
          startTrial = false,
          couponCode = '',
          useReferralCredit = true,
        } = req.body || {};

        if (!planId || !UUID_REGEX.test(planId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Valid planId is required'));
        }
        if (!['MONTHLY', 'ANNUAL'].includes(billingInterval)) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'billingInterval must be MONTHLY or ANNUAL'));
        }
        if (buyerGstin && !isValidGstin(buyerGstin)) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Invalid buyer GSTIN format'));
        }

        const plan = await prisma.plan.findFirst({
          where: { id: planId, status: 'ACTIVE' },
        });
        if (!plan) {
          return reply.code(404).send(errorResponse('NOT_FOUND', 'Active plan not found'));
        }

        const company = await prisma.company.findUnique({
          where: { id: companyId },
          select: { id: true, name: true, email: true },
        });

        const basePrice = getPlanPrice(plan, billingInterval);
        const isTrial = Boolean(startTrial && plan.trialDays > 0);
        const couponInfo =
          !isTrial && couponCode && basePrice > 0
            ? await validateCouponForAmount(couponCode, basePrice)
            : { valid: false, discountAmount: 0, finalAmount: basePrice };
        const walletInfo =
          !isTrial && useReferralCredit && couponInfo.finalAmount > 1
            ? await consumeReferralWalletCredit(companyId, couponInfo.finalAmount)
            : { creditApplied: 0 };
        const effectiveBase = isTrial
          ? 0
          : Math.max(1, Number((couponInfo.finalAmount - walletInfo.creditApplied).toFixed(2)));
        const now = new Date();
        const trialEnd = isTrial ? new Date(now.getTime() + plan.trialDays * 24 * 60 * 60 * 1000) : null;
        const periodEnd = isTrial ? trialEnd : addBillingPeriod(now, billingInterval);

        const gst = isTrial
          ? calculateGstBreakdown({ baseAmount: 0, isTaxExempt: true })
          : calculateGstBreakdown({
              baseAmount: effectiveBase,
              buyerGstin,
              buyerStateCode,
            });

        const created = await prisma.$transaction(async (tx) => {
          // Cancel prior active/trialing subscriptions before creating new
          await tx.subscription.updateMany({
            where: { companyId, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
            data: { status: 'CANCELLED', cancelledAt: now },
          });

          const subscription = await tx.subscription.create({
            data: {
              companyId,
              planId: plan.id,
              status: isTrial ? 'TRIALING' : basePrice === 0 ? 'ACTIVE' : 'PAST_DUE',
              billingInterval,
              provider: 'RAZORPAY',
              trialStart: isTrial ? now : null,
              trialEnd,
              currentPeriodStart: now,
              currentPeriodEnd: periodEnd,
            },
            include: { plan: true },
          });

          await tx.subscriptionEvent.create({
            data: {
              subscriptionId: subscription.id,
              eventType: isTrial ? 'TRIAL_STARTED' : 'CREATED',
              newPlanId: plan.id,
              metadata: { billingInterval, initiatedBy: req.user.id },
            },
          });

          let invoice = null;
          let payment = null;

          if (!isTrial && gst.totalAmount > 0) {
            const invoiceNumber = generateInvoiceNumber();
            invoice = await tx.invoice.create({
              data: {
                companyId,
                subscriptionId: subscription.id,
                invoiceNumber,
                amount: gst.totalAmount,
                currency: plan.currency || 'INR',
                status: 'OPEN',
                issuedAt: now,
                dueAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
                metadata: { gst, billingInterval, planName: plan.name },
                items: {
                  create: [
                    {
                      description: `${plan.name} (${billingInterval}) Subscription`,
                      quantity: 1,
                      unitPrice: gst.subtotal,
                      amount: gst.subtotal,
                    },
                  ],
                },
              },
              include: { items: true },
            });

            payment = await tx.payment.create({
              data: {
                companyId,
                subscriptionId: subscription.id,
                invoiceId: invoice.id,
                provider: 'RAZORPAY',
                status: 'PENDING',
                amount: gst.totalAmount,
                currency: plan.currency || 'INR',
                metadata: { initiatedBy: req.user.id },
              },
            });
          } else if (basePrice === 0 && !isTrial) {
            await tx.company.update({
              where: { id: companyId },
              data: { status: 'ACTIVE' },
            });
          }

          await createTenantAuditLog(
            {
              companyId,
              actorUserId: req.user.id,
              action: 'SUBSCRIPTION_INITIATED',
              entityType: 'Subscription',
              entityId: subscription.id,
              newValues: { planId: plan.id, billingInterval, isTrial, totalAmount: gst.totalAmount },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );

          return { subscription, invoice, payment };
        });

        let checkoutOrder = null;
        if (created.invoice && created.payment && gst.totalAmount > 0) {
          checkoutOrder = await createPaymentOrder({
            amount: gst.totalAmount,
            currency: plan.currency || 'INR',
            receipt: created.invoice.invoiceNumber,
            notes: {
              companyId,
              invoiceId: created.invoice.id,
              subscriptionId: created.subscription.id,
            },
          });

          await prisma.payment.update({
            where: { id: created.payment.id },
            data: {
              metadata: {
                ...(created.payment.metadata && typeof created.payment.metadata === 'object'
                  ? created.payment.metadata
                  : {}),
                orderId: checkoutOrder.orderId,
                gatewayMode: checkoutOrder.mode,
              },
            },
          });
        }

        return reply.code(201).send(
          successResponse(
            {
              subscription: created.subscription,
              invoice: created.invoice
                ? { ...created.invoice, amount: Number(created.invoice.amount) }
                : null,
              payment: created.payment
                ? { ...created.payment, amount: Number(created.payment.amount) }
                : null,
              checkoutOrder,
              gstBreakdown: gst,
            },
            isTrial ? 'Trial started successfully' : 'Subscription checkout created'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create subscription');
      }
    }
  );

  // Upgrade / downgrade plan with proration
  fastify.post(
    '/change-plan',
    { preHandler: [fastify.authenticate, requireTenantPermission('settings.update')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const { planId, billingInterval, buyerGstin = '', buyerStateCode = '' } = req.body || {};

        if (!planId || !UUID_REGEX.test(planId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Valid planId is required'));
        }

        const currentSub = await getEffectiveSubscription(companyId);
        if (!currentSub) {
          return reply
            .code(404)
            .send(errorResponse('NO_SUBSCRIPTION', 'No active subscription to change'));
        }

        const newPlan = await prisma.plan.findFirst({ where: { id: planId, status: 'ACTIVE' } });
        if (!newPlan) {
          return reply.code(404).send(errorResponse('NOT_FOUND', 'Target plan not found'));
        }

        const targetInterval = billingInterval || currentSub.billingInterval;
        const oldPrice = getPlanPrice(currentSub.plan, currentSub.billingInterval);
        const newPrice = getPlanPrice(newPlan, targetInterval);
        const proration = calculateProration({
          currentPlanPrice: oldPrice,
          newPlanPrice: newPrice,
          periodStart: currentSub.currentPeriodStart,
          periodEnd: currentSub.currentPeriodEnd,
        });

        const isUpgrade = newPrice >= oldPrice;
        const gst =
          proration.netAmount > 0
            ? calculateGstBreakdown({
                baseAmount: proration.netAmount,
                buyerGstin,
                buyerStateCode,
              })
            : calculateGstBreakdown({ baseAmount: 0, isTaxExempt: true });

        const now = new Date();
        const result = await prisma.$transaction(async (tx) => {
          const updatedSub = await tx.subscription.update({
            where: { id: currentSub.id },
            data: {
              planId: newPlan.id,
              billingInterval: targetInterval,
            },
            include: { plan: true },
          });

          await tx.subscriptionEvent.create({
            data: {
              subscriptionId: currentSub.id,
              eventType: isUpgrade ? 'UPGRADED' : 'DOWNGRADED',
              previousPlanId: currentSub.planId,
              newPlanId: newPlan.id,
              metadata: { proration },
            },
          });

          let invoice = null;
          let payment = null;
          if (gst.totalAmount > 0) {
            invoice = await tx.invoice.create({
              data: {
                companyId,
                subscriptionId: currentSub.id,
                invoiceNumber: generateInvoiceNumber(),
                amount: gst.totalAmount,
                currency: newPlan.currency || 'INR',
                status: 'OPEN',
                issuedAt: now,
                dueAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
                metadata: { gst, proration, planChange: `${currentSub.plan.name} -> ${newPlan.name}` },
                items: {
                  create: [
                    {
                      description: `Prorated plan change: ${currentSub.plan.name} to ${newPlan.name}`,
                      quantity: 1,
                      unitPrice: gst.subtotal,
                      amount: gst.subtotal,
                    },
                  ],
                },
              },
              include: { items: true },
            });

            payment = await tx.payment.create({
              data: {
                companyId,
                subscriptionId: currentSub.id,
                invoiceId: invoice.id,
                provider: 'RAZORPAY',
                status: 'PENDING',
                amount: gst.totalAmount,
                currency: newPlan.currency || 'INR',
              },
            });
          }

          await createTenantAuditLog(
            {
              companyId,
              actorUserId: req.user.id,
              action: isUpgrade ? 'SUBSCRIPTION_UPGRADED' : 'SUBSCRIPTION_DOWNGRADED',
              entityType: 'Subscription',
              entityId: currentSub.id,
              oldValues: { planId: currentSub.planId },
              newValues: { planId: newPlan.id, proration },
            },
            tx
          );

          return { subscription: updatedSub, invoice, payment };
        });

        let checkoutOrder = null;
        if (result.invoice && result.payment && gst.totalAmount > 0) {
          checkoutOrder = await createPaymentOrder({
            amount: gst.totalAmount,
            currency: newPlan.currency || 'INR',
            receipt: result.invoice.invoiceNumber,
            notes: { companyId, invoiceId: result.invoice.id },
          });
          await prisma.payment.update({
            where: { id: result.payment.id },
            data: {
              metadata: { orderId: checkoutOrder.orderId, gatewayMode: checkoutOrder.mode },
            },
          });
        }

        return reply.code(200).send(
          successResponse(
            {
              ...result,
              proration,
              gstBreakdown: gst,
              checkoutOrder,
            },
            'Subscription plan updated'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to change subscription plan');
      }
    }
  );

  // Verify Razorpay checkout signature and activate subscription/invoice
  fastify.post(
    '/checkout/verify',
    { preHandler: [fastify.authenticate, requireTenantPermission('settings.update')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const { invoiceId, orderId, paymentId, signature } = req.body || {};

        if (!invoiceId || !UUID_REGEX.test(invoiceId) || !orderId || !paymentId || !signature) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'invoiceId, orderId, paymentId and signature are required'));
        }

        if (!verifyCheckoutSignature({ orderId, paymentId, signature })) {
          return reply
            .code(400)
            .send(errorResponse('INVALID_PAYMENT_SIGNATURE', 'Payment signature verification failed'));
        }

        const invoice = await prisma.invoice.findFirst({
          where: { id: invoiceId, companyId },
          include: { payments: true, subscription: true, company: true },
        });
        if (!invoice) {
          return reply.code(404).send(errorResponse('NOT_FOUND', 'Invoice not found'));
        }

        if (invoice.status === 'PAID') {
          return reply
            .code(200)
            .send(successResponse({ invoice, alreadyPaid: true }, 'Invoice already paid'));
        }

        const now = new Date();
        const updated = await prisma.$transaction(async (tx) => {
          const pendingPayment = invoice.payments[0];
          const savedPayment = pendingPayment
            ? await tx.payment.update({
                where: { id: pendingPayment.id },
                data: {
                  status: 'SUCCESS',
                  providerPaymentId: paymentId,
                  paidAt: now,
                  metadata: {
                    ...(pendingPayment.metadata && typeof pendingPayment.metadata === 'object'
                      ? pendingPayment.metadata
                      : {}),
                    orderId,
                    verifiedByUserId: req.user.id,
                  },
                },
              })
            : await tx.payment.create({
                data: {
                  companyId,
                  subscriptionId: invoice.subscriptionId,
                  invoiceId: invoice.id,
                  provider: 'RAZORPAY',
                  providerPaymentId: paymentId,
                  status: 'SUCCESS',
                  amount: invoice.amount,
                  currency: invoice.currency,
                  paidAt: now,
                  metadata: { orderId },
                },
              });

          const savedInvoice = await tx.invoice.update({
            where: { id: invoice.id },
            data: { status: 'PAID', paidAt: now },
          });

          if (invoice.subscriptionId && invoice.subscription) {
            await tx.subscription.update({
              where: { id: invoice.subscriptionId },
              data: {
                status: 'ACTIVE',
                currentPeriodStart: now,
                currentPeriodEnd: addBillingPeriod(now, invoice.subscription.billingInterval),
                cancelAtPeriodEnd: false,
              },
            });
            await tx.subscriptionEvent.create({
              data: {
                subscriptionId: invoice.subscriptionId,
                eventType: 'ACTIVATED',
                metadata: { invoiceId: invoice.id, paymentId: savedPayment.id },
              },
            });
          }

          await tx.company.update({
            where: { id: companyId },
            data: { status: 'ACTIVE' },
          });

          await createTenantAuditLog(
            {
              companyId,
              actorUserId: req.user.id,
              action: 'PAYMENT_VERIFIED',
              entityType: 'Invoice',
              entityId: invoice.id,
              newValues: { status: 'PAID', paymentId: savedPayment.id },
            },
            tx
          );

          await createTenantNotification(
            {
              companyId,
              recipientId: req.user.id,
              type: 'PAYMENT_SUCCESS',
              priority: 'NORMAL',
              title: 'Subscription Activated',
              message: `Payment for invoice ${invoice.invoiceNumber} was verified.`,
              entityType: 'Invoice',
              entityId: invoice.id,
            },
            tx
          );

          return { invoice: savedInvoice, payment: savedPayment };
        });

        if (invoice.company?.email) {
          void sendBillingEmail({
            to: invoice.company.email,
            companyName: invoice.company.name,
            subject: `Invoice ${invoice.invoiceNumber} Paid`,
            title: 'Payment Confirmed',
            message: 'Thank you for your payment. Your subscription is now active.',
            invoiceNumber: invoice.invoiceNumber,
            amount: String(invoice.amount),
            currency: invoice.currency,
            idempotencyKey: `checkout-verified:${invoice.id}`,
          }).catch(() => {});
        }

        return reply.code(200).send(successResponse(updated, 'Payment verified and subscription activated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to verify payment');
      }
    }
  );

  // Non-production local sandbox helper to generate a valid HMAC signature for testing
  fastify.post(
    '/checkout/sandbox-sign',
    { preHandler: [fastify.authenticate, requireTenantPermission('settings.update')] },
    async (req, reply) => {
      if (env.NODE_ENV === 'production' || isLiveGatewayConfigured()) {
        return reply
          .code(403)
          .send(errorResponse('FORBIDDEN', 'Sandbox signing is only available in local sandbox mode'));
      }
      const { orderId } = req.body || {};
      if (!orderId) {
        return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'orderId is required'));
      }
      const paymentId = `pay_sbx_${Date.now()}`;
      const signature = signSandboxCheckout({ orderId, paymentId });
      return reply.code(200).send(successResponse({ orderId, paymentId, signature }, 'Sandbox signature generated'));
    }
  );

  // Cancel subscription
  fastify.post(
    '/cancel',
    { preHandler: [fastify.authenticate, requireTenantPermission('settings.update')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const immediate = Boolean(req.body?.immediate);
        const sub = await getEffectiveSubscription(companyId);
        if (!sub) {
          return reply.code(404).send(errorResponse('NOT_FOUND', 'No active subscription found'));
        }

        const now = new Date();
        const updated = await prisma.$transaction(async (tx) => {
          const saved = await tx.subscription.update({
            where: { id: sub.id },
            data: immediate
              ? { status: 'CANCELLED', cancelledAt: now, cancelAtPeriodEnd: false }
              : { cancelAtPeriodEnd: true },
          });
          await tx.subscriptionEvent.create({
            data: {
              subscriptionId: sub.id,
              eventType: 'CANCELLED',
              metadata: { immediate, cancelledBy: req.user.id },
            },
          });
          await createTenantAuditLog(
            {
              companyId,
              actorUserId: req.user.id,
              action: 'SUBSCRIPTION_CANCELLED',
              entityType: 'Subscription',
              entityId: sub.id,
              newValues: { immediate, cancelAtPeriodEnd: !immediate },
            },
            tx
          );
          return saved;
        });

        return reply.code(200).send(
          successResponse(
            { subscription: updated },
            immediate
              ? 'Subscription cancelled immediately'
              : 'Subscription scheduled for cancellation at period end'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to cancel subscription');
      }
    }
  );

  // Reactivate subscription scheduled for cancellation
  fastify.post(
    '/reactivate',
    { preHandler: [fastify.authenticate, requireTenantPermission('settings.update')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const sub = await prisma.subscription.findFirst({
          where: { companyId, status: { in: ['ACTIVE', 'TRIALING'] }, cancelAtPeriodEnd: true },
          orderBy: { createdAt: 'desc' },
        });
        if (!sub) {
          return reply
            .code(404)
            .send(errorResponse('NOT_FOUND', 'No subscription pending cancellation found'));
        }

        const updated = await prisma.subscription.update({
          where: { id: sub.id },
          data: { cancelAtPeriodEnd: false },
        });

        await prisma.subscriptionEvent.create({
          data: {
            subscriptionId: sub.id,
            eventType: 'RESUMED',
            metadata: { resumedBy: req.user.id },
          },
        });

        return reply.code(200).send(successResponse({ subscription: updated }, 'Subscription reactivated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to reactivate subscription');
      }
    }
  );

  // List company invoices
  fastify.get(
    '/invoices',
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const page = Math.max(1, parseInt(req.query?.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(req.query?.limit, 10) || 10));

        const [invoices, total] = await Promise.all([
          prisma.invoice.findMany({
            where: { companyId },
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * limit,
            take: limit,
            include: { items: true, payments: true },
          }),
          prisma.invoice.count({ where: { companyId } }),
        ]);

        return reply.code(200).send(
          successResponse(
            {
              invoices: invoices.map((inv) => ({ ...inv, amount: Number(inv.amount) })),
              pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
            },
            'Invoices retrieved successfully'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to retrieve invoices');
      }
    }
  );

  // Download Tax Invoice HTML (tenant-scoped)
  fastify.get(
    '/invoices/:invoiceId/download',
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      try {
        const { invoiceId } = req.params;
        if (!UUID_REGEX.test(invoiceId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid invoiceId'));
        }
        const invoice = await prisma.invoice.findFirst({
          where: { id: invoiceId, companyId: req.user.companyId },
          include: { items: true, company: { select: { id: true, name: true, email: true } } },
        });
        if (!invoice) {
          return reply.code(404).send(errorResponse('NOT_FOUND', 'Invoice not found'));
        }

        const html = renderInvoiceHtml(invoice);
        const filename = `${invoice.invoiceNumber || invoice.id}.html`;
        return reply
          .header('Content-Type', 'text/html; charset=utf-8')
          .header('Content-Disposition', `attachment; filename="${filename}"`)
          .code(200)
          .send(html);
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to download invoice');
      }
    }
  );
}
