/**
 * Subscription Limit & Quota Enforcement Helper
 */

import { prisma } from '../../config/prisma.js';

/**
 * Get the company's current effective subscription (ACTIVE or TRIALING).
 */
export async function getEffectiveSubscription(companyId, db = prisma) {
  return db.subscription.findFirst({
    where: {
      companyId,
      status: { in: ['ACTIVE', 'TRIALING'] },
    },
    orderBy: { createdAt: 'desc' },
    include: {
      plan: {
        include: {
          limits: true,
          features: { include: { feature: true } },
        },
      },
    },
  });
}

/**
 * Check whether adding `incrementBy` to `metricCode` (e.g., MAX_USERS, MAX_TEAMS)
 * stays within the active subscription's PlanLimit.
 * Returns { allowed, current, limit, metricCode, planName }.
 */
export async function checkCompanyLimit(companyId, metricCode, incrementBy = 1, db = prisma) {
  const subscription = await getEffectiveSubscription(companyId, db);
  if (!subscription || !subscription.plan) {
    return { allowed: true, current: 0, limit: null, metricCode, planName: null };
  }

  const planLimit = subscription.plan.limits.find(
    (l) => l.code.toUpperCase() === String(metricCode).toUpperCase()
  );
  if (!planLimit) {
    return {
      allowed: true,
      current: 0,
      limit: null,
      metricCode,
      planName: subscription.plan.name,
    };
  }

  const limitNum = Number(planLimit.limitValue);
  let current = 0;

  if (metricCode.toUpperCase() === 'MAX_USERS') {
    const [activeUsers, pendingInvites] = await Promise.all([
      db.user.count({
        where: { companyId, deletedAt: null, status: { in: ['ACTIVE', 'INVITED'] } },
      }),
      db.invitation.count({
        where: { companyId, status: 'PENDING', expiresAt: { gt: new Date() } },
      }),
    ]);
    current = activeUsers + pendingInvites;
  } else if (metricCode.toUpperCase() === 'MAX_TEAMS') {
    current = await db.team.count({ where: { companyId } });
  } else if (metricCode.toUpperCase() === 'MAX_DEPARTMENTS') {
    current = await db.department.count({ where: { companyId } });
  } else if (metricCode.toUpperCase() === 'MAX_PROJECTS') {
    current = await db.project.count({
      where: { companyId, deletedAt: null, status: { not: 'ARCHIVED' } },
    });
  } else if (metricCode.toUpperCase() === 'MAX_STORAGE_BYTES') {
    const agg = await db.fileAsset.aggregate({
      _sum: { sizeBytes: true },
      where: { companyId, deletedAt: null },
    });
    current = Number(agg._sum?.sizeBytes || 0);
  } else {
    const counter = await db.usageCounter.findFirst({
      where: { companyId, metric: metricCode },
      orderBy: { periodStart: 'desc' },
    });
    current = counter ? Number(counter.currentValue) : 0;
  }

  const allowed = limitNum < 0 || current + incrementBy <= limitNum;
  return {
    allowed,
    current,
    limit: limitNum,
    metricCode,
    planName: subscription.plan.name,
  };
}
