/**
 * Payment Gateway Webhooks (/api/v1/webhooks/*)
 * Verifies Razorpay HMAC-SHA256 signatures and enforces idempotent processing via BillingEvent.
 */

import { prisma } from '../../config/prisma.js';
import { successResponse, errorResponse } from '../../utils/response.js';
import { verifyWebhookSignature } from './paymentGateway.js';
import { createTenantAuditLog, createTenantNotification } from '../tenant/shared/tenant.helpers.js';
import { sendBillingEmail } from '../../utils/email.js';

function addBillingPeriod(startDate, billingInterval) {
  const end = new Date(startDate);
  if (billingInterval === 'ANNUAL') {
    end.setUTCFullYear(end.getUTCFullYear() + 1);
  } else {
    end.setUTCMonth(end.getUTCMonth() + 1);
  }
  return end;
}

export default async function webhookRoutes(fastify) {
  fastify.post('/razorpay', async (req, reply) => {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});

    if (!verifyWebhookSignature({ rawBody, signature })) {
      return reply.code(401).send(
        errorResponse('INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature')
      );
    }

    const payload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const eventType = payload.event || 'unknown';
    const paymentEntity = payload.payload?.payment?.entity || {};
    const orderEntity = payload.payload?.order?.entity || {};
    const refundEntity = payload.payload?.refund?.entity || {};

    const providerEventId =
      req.headers['x-razorpay-event-id'] ||
      payload.id ||
      `${eventType}:${paymentEntity.id || orderEntity.id || refundEntity.id || Date.now()}`;

    // Idempotency check via unique (provider, providerEventId)
    const existingEvent = await prisma.billingEvent.findUnique({
      where: {
        provider_providerEventId: {
          provider: 'RAZORPAY',
          providerEventId: String(providerEventId),
        },
      },
    });

    if (existingEvent?.processedAt) {
      return reply.code(200).send(
        successResponse({ deduplicated: true, eventId: existingEvent.id }, 'Webhook already processed')
      );
    }

    const orderId = paymentEntity.order_id || orderEntity.id || paymentEntity.notes?.orderId;
    const providerPaymentId = paymentEntity.id || refundEntity.payment_id || null;
    const invoiceIdFromNotes = paymentEntity.notes?.invoiceId || orderEntity.notes?.invoiceId || null;

    const payment = await prisma.payment.findFirst({
      where: {
        OR: [
          ...(invoiceIdFromNotes ? [{ invoiceId: invoiceIdFromNotes }] : []),
          ...(providerPaymentId ? [{ providerPaymentId }] : []),
          ...(orderId ? [{ metadata: { path: ['orderId'], equals: orderId } }] : []),
        ],
      },
      include: {
        invoice: true,
        subscription: { include: { plan: true } },
        company: { select: { id: true, name: true, email: true } },
      },
    });

    const billingEvent =
      existingEvent ||
      (await prisma.billingEvent.create({
        data: {
          companyId: payment?.companyId || null,
          provider: 'RAZORPAY',
          providerEventId: String(providerEventId),
          eventType,
          payload,
        },
      }));

    try {
      const now = new Date();

      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        if (payment) {
          await prisma.$transaction(async (tx) => {
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                status: 'SUCCESS',
                providerPaymentId: providerPaymentId || payment.providerPaymentId,
                paidAt: now,
                metadata: {
                  ...(payment.metadata && typeof payment.metadata === 'object' ? payment.metadata : {}),
                  webhookEventId: providerEventId,
                },
              },
            });

            if (payment.invoiceId) {
              await tx.invoice.update({
                where: { id: payment.invoiceId },
                data: { status: 'PAID', paidAt: now },
              });
            }

            if (payment.subscriptionId && payment.subscription) {
              const periodStart = now;
              const periodEnd = addBillingPeriod(now, payment.subscription.billingInterval);
              await tx.subscription.update({
                where: { id: payment.subscriptionId },
                data: {
                  status: 'ACTIVE',
                  currentPeriodStart: periodStart,
                  currentPeriodEnd: periodEnd,
                  cancelAtPeriodEnd: false,
                },
              });

              await tx.subscriptionEvent.create({
                data: {
                  subscriptionId: payment.subscriptionId,
                  eventType: 'PAYMENT_SUCCESS',
                  providerEventId: String(providerEventId),
                  metadata: { paymentId: payment.id, invoiceId: payment.invoiceId },
                },
              });
            }

            await tx.company.update({
              where: { id: payment.companyId },
              data: { status: 'ACTIVE' },
            });

            await createTenantAuditLog(
              {
                companyId: payment.companyId,
                action: 'PAYMENT_CAPTURED_WEBHOOK',
                entityType: 'Payment',
                entityId: payment.id,
                newValues: { status: 'SUCCESS', invoiceId: payment.invoiceId },
              },
              tx
            );

            const admins = await tx.user.findMany({
              where: { companyId: payment.companyId, deletedAt: null, status: 'ACTIVE' },
              take: 3,
              select: { id: true, email: true },
            });

            for (const adm of admins) {
              await createTenantNotification(
                {
                  companyId: payment.companyId,
                  recipientId: adm.id,
                  type: 'PAYMENT_SUCCESS',
                  priority: 'NORMAL',
                  title: 'Payment Received',
                  message: `Payment of ${payment.currency} ${payment.amount} was confirmed.`,
                  entityType: 'Invoice',
                  entityId: payment.invoiceId || payment.id,
                },
                tx
              );
            }
          });

          if (payment.company?.email) {
            void sendBillingEmail({
              to: payment.company.email,
              companyName: payment.company.name,
              subject: `Payment confirmed for ${payment.company.name}`,
              title: 'Payment Received',
              message: 'Your subscription payment has been confirmed and your workspace is active.',
              invoiceNumber: payment.invoice?.invoiceNumber,
              amount: String(payment.amount),
              currency: payment.currency,
              idempotencyKey: `webhook-paid:${billingEvent.id}`,
            }).catch(() => {});
          }
        }
      } else if (eventType === 'payment.failed') {
        if (payment) {
          await prisma.$transaction(async (tx) => {
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                status: 'FAILED',
                providerPaymentId: providerPaymentId || payment.providerPaymentId,
                metadata: {
                  ...(payment.metadata && typeof payment.metadata === 'object' ? payment.metadata : {}),
                  failureReason: paymentEntity.error_description || 'Payment failed',
                },
              },
            });

            if (payment.invoiceId) {
              await tx.invoice.updateMany({
                where: { id: payment.invoiceId, status: { in: ['DRAFT', 'OPEN'] } },
                data: { status: 'FAILED' },
              });
            }

            if (payment.subscriptionId) {
              await tx.subscriptionEvent.create({
                data: {
                  subscriptionId: payment.subscriptionId,
                  eventType: 'PAYMENT_FAILED',
                  providerEventId: String(providerEventId),
                  metadata: { paymentId: payment.id },
                },
              });
            }
          });

          if (payment.company?.email) {
            void sendBillingEmail({
              to: payment.company.email,
              companyName: payment.company.name,
              subject: `Payment failed for ${payment.company.name}`,
              title: 'Payment Failed',
              message: 'We could not process your recent subscription payment. Please retry from your billing portal.',
              invoiceNumber: payment.invoice?.invoiceNumber,
              amount: String(payment.amount),
              currency: payment.currency,
              idempotencyKey: `webhook-failed:${billingEvent.id}`,
            }).catch(() => {});
          }
        }
      }

      await prisma.billingEvent.update({
        where: { id: billingEvent.id },
        data: { processedAt: now },
      });

      return reply.code(200).send(
        successResponse({ processed: true, eventId: billingEvent.id, eventType }, 'Webhook processed')
      );
    } catch (err) {
      await prisma.billingEvent.update({
        where: { id: billingEvent.id },
        data: { failedAt: new Date(), errorMessage: err.message },
      });
      req.log.error({ err }, 'Webhook processing failed');
      return reply.code(500).send(errorResponse('WEBHOOK_PROCESSING_FAILED', err.message));
    }
  });
}
