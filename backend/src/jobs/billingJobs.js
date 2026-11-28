/**
 * Idempotent Billing Lifecycle Background Jobs
 * Handles trial expiration, trial-expiring reminders, and period-end renewals/cancellations.
 */

import { prisma } from '../config/prisma.js';
import { createTenantNotification } from '../module/tenant/shared/tenant.helpers.js';
import { sendBillingEmail } from '../utils/email.js';

export async function runBillingLifecycleJobs(now = new Date()) {
  const summary = {
    trialsExpired: 0,
    trialRemindersSent: 0,
    subscriptionsCancelledAtPeriodEnd: 0,
    subscriptionsMarkedPastDue: 0,
  };

  // 1. Expire TRIALING subscriptions past trialEnd
  const expiredTrials = await prisma.subscription.findMany({
    where: {
      status: 'TRIALING',
      trialEnd: { lt: now },
    },
    include: {
      company: { select: { id: true, name: true, email: true } },
      plan: { select: { name: true } },
    },
  });

  for (const sub of expiredTrials) {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.subscription.updateMany({
        where: { id: sub.id, status: 'TRIALING' },
        data: { status: 'EXPIRED' },
      });
      if (updated.count === 0) return;

      await tx.subscriptionEvent.create({
        data: {
          subscriptionId: sub.id,
          eventType: 'TRIAL_ENDED',
          metadata: { expiredAt: now.toISOString() },
        },
      });

      const admins = await tx.user.findMany({
        where: { companyId: sub.companyId, deletedAt: null, status: 'ACTIVE' },
        take: 2,
        select: { id: true },
      });
      for (const adm of admins) {
        await createTenantNotification(
          {
            companyId: sub.companyId,
            recipientId: adm.id,
            type: 'TRIAL_EXPIRED',
            priority: 'HIGH',
            title: 'Trial Ended',
            message: `Your ${sub.plan?.name || ''} trial has ended. Subscribe to keep full access.`,
            entityType: 'Subscription',
            entityId: sub.id,
          },
          tx
        );
      }
      summary.trialsExpired += 1;
    });

    if (sub.company?.email) {
      void sendBillingEmail({
        to: sub.company.email,
        companyName: sub.company.name,
        subject: `Your ProjectHub trial has ended`,
        title: 'Trial Expired',
        message: `Your trial for the ${sub.plan?.name || 'ProjectHub'} plan has ended. Visit the Billing Portal to activate a paid plan.`,
        idempotencyKey: `job-trial-expired:${sub.id}`,
      }).catch(() => {});
    }
  }

  // 2. Trial expiring soon reminders (within 3 days)
  const threeDaysOut = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const expiringTrials = await prisma.subscription.findMany({
    where: {
      status: 'TRIALING',
      trialEnd: { gte: now, lte: threeDaysOut },
    },
    include: {
      company: { select: { id: true, name: true, email: true } },
      plan: { select: { name: true } },
    },
  });

  const dateKey = now.toISOString().slice(0, 10);
  for (const sub of expiringTrials) {
    if (sub.company?.email) {
      const res = await sendBillingEmail({
        to: sub.company.email,
        companyName: sub.company.name,
        subject: `Your ProjectHub trial expires soon`,
        title: 'Trial Expiring Soon',
        message: `Your ${sub.plan?.name || ''} trial ends on ${new Date(sub.trialEnd).toISOString().slice(0, 10)}. Choose a plan to avoid interruption.`,
        idempotencyKey: `job-trial-reminder:${sub.id}:${dateKey}`,
      }).catch(() => ({ sent: false }));
      if (!res?.deduplicated) {
        summary.trialRemindersSent += 1;
      }
    }
  }

  // 3. Process ACTIVE subscriptions past currentPeriodEnd
  const endedActive = await prisma.subscription.findMany({
    where: {
      status: 'ACTIVE',
      currentPeriodEnd: { lt: now },
    },
    include: {
      company: { select: { id: true, name: true, email: true } },
      plan: { select: { name: true } },
    },
  });

  for (const sub of endedActive) {
    const nextStatus = sub.cancelAtPeriodEnd ? 'CANCELLED' : 'PAST_DUE';
    await prisma.$transaction(async (tx) => {
      const updated = await tx.subscription.updateMany({
        where: { id: sub.id, status: 'ACTIVE' },
        data: {
          status: nextStatus,
          ...(nextStatus === 'CANCELLED' && !sub.cancelledAt ? { cancelledAt: now } : {}),
        },
      });
      if (updated.count === 0) return;

      await tx.subscriptionEvent.create({
        data: {
          subscriptionId: sub.id,
          eventType: nextStatus === 'CANCELLED' ? 'CANCELLED' : 'EXPIRED',
          metadata: { processedAt: now.toISOString(), reason: 'period_ended' },
        },
      });

      if (nextStatus === 'CANCELLED') summary.subscriptionsCancelledAtPeriodEnd += 1;
      else summary.subscriptionsMarkedPastDue += 1;
    });
  }

  return summary;
}

let jobTimer = null;

export function startBillingJobScheduler(intervalMs = 15 * 60 * 1000) {
  if (jobTimer || process.env.NODE_ENV === 'test') return;
  jobTimer = setInterval(() => {
    void runBillingLifecycleJobs().catch((err) => {
      console.error('[BillingJobs] Scheduled run failed:', err.message);
    });
  }, intervalMs);
  if (typeof jobTimer.unref === 'function') {
    jobTimer.unref();
  }
}
