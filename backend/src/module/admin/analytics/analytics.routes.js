/**
 * Super Admin Platform Analytics & Reporting (/api/v1/admin/analytics/*)
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse } from '../../../utils/response.js';
import { resolveDateRange, toCsv } from '../../../utils/dateRange.js';
import { fromMinorUnits, toMinorUnits } from '../../../utils/billingMath.js';

async function computeAdminAnalytics(query) {
  const { start, end, range } = resolveDateRange(query);

  const [
    companies,
    newCompanies,
    users,
    newUsers,
    subscriptions,
    payments,
    invoices,
    projectsCount,
    ticketsCount,
    storageAgg,
  ] = await Promise.all([
    prisma.company.findMany({ where: { deletedAt: null }, select: { id: true, status: true } }),
    prisma.company.count({ where: { deletedAt: null, createdAt: { gte: start, lte: end } } }),
    prisma.user.findMany({ where: { deletedAt: null }, select: { id: true, status: true } }),
    prisma.user.count({ where: { deletedAt: null, createdAt: { gte: start, lte: end } } }),
    prisma.subscription.findMany({
      include: { plan: { select: { name: true, code: true, priceMonthly: true, priceYearly: true } } },
    }),
    prisma.payment.findMany({
      where: { createdAt: { gte: start, lte: end } },
      select: { status: true, amount: true },
    }),
    prisma.invoice.findMany({
      where: { createdAt: { gte: start, lte: end } },
      select: { status: true, amount: true },
    }),
    prisma.project.count({ where: { deletedAt: null } }),
    prisma.supportTicket.count(),
    prisma.fileAsset.aggregate({ _sum: { sizeBytes: true }, where: { deletedAt: null } }),
  ]);

  const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE');
  const trialSubs = subscriptions.filter((s) => s.status === 'TRIALING');
  const expiredSubs = subscriptions.filter((s) => s.status === 'EXPIRED');
  const cancelledSubs = subscriptions.filter((s) => s.status === 'CANCELLED');

  let mrrMinor = 0;
  const planDist = {};
  for (const s of activeSubs) {
    const pName = s.plan?.name || 'Unknown';
    planDist[pName] = (planDist[pName] || 0) + 1;
    if (s.billingInterval === 'ANNUAL') {
      mrrMinor += Math.round(toMinorUnits(s.plan?.priceYearly || 0) / 12);
    } else {
      mrrMinor += toMinorUnits(s.plan?.priceMonthly || 0);
    }
  }

  const collectedMinor = payments
    .filter((p) => p.status === 'SUCCESS')
    .reduce((sum, p) => sum + toMinorUnits(p.amount), 0);

  const recognizedMinor = invoices
    .filter((i) => i.status === 'PAID')
    .reduce((sum, i) => sum + toMinorUnits(i.amount), 0);

  const outstandingMinor = invoices
    .filter((i) => ['OPEN', 'FAILED'].includes(i.status))
    .reduce((sum, i) => sum + toMinorUnits(i.amount), 0);

  const denomSubs = activeSubs.length + cancelledSubs.length + expiredSubs.length;
  const churnRatePercent =
    denomSubs > 0 ? Number((((cancelledSubs.length + expiredSubs.length) / denomSubs) * 100).toFixed(2)) : 0;

  return {
    period: { range, start: start.toISOString(), end: end.toISOString() },
    companies: {
      total: companies.length,
      active: companies.filter((c) => c.status === 'ACTIVE').length,
      suspended: companies.filter((c) => c.status === 'SUSPENDED').length,
      trial: companies.filter((c) => c.status === 'TRIAL').length,
      newInPeriod: newCompanies,
    },
    users: {
      total: users.length,
      active: users.filter((u) => u.status === 'ACTIVE').length,
      newInPeriod: newUsers,
    },
    subscriptions: {
      total: subscriptions.length,
      active: activeSubs.length,
      trialing: trialSubs.length,
      expired: expiredSubs.length,
      cancelled: cancelledSubs.length,
      churnRatePercent,
      planDistribution: planDist,
    },
    financials: {
      currency: 'INR',
      collectedPayments: fromMinorUnits(collectedMinor),
      recognizedRevenue: fromMinorUnits(recognizedMinor),
      outstandingAmount: fromMinorUnits(outstandingMinor),
      estimatedMRR: fromMinorUnits(mrrMinor),
      estimatedARR: fromMinorUnits(mrrMinor * 12),
      paymentSuccessCount: payments.filter((p) => p.status === 'SUCCESS').length,
      paymentFailedCount: payments.filter((p) => p.status === 'FAILED').length,
    },
    platformUsage: {
      totalProjects: projectsCount,
      totalSupportTickets: ticketsCount,
      storageBytes: Number(storageAgg._sum?.sizeBytes || 0),
    },
  };
}

export default async function adminAnalyticsRoutes(fastify) {
  fastify.get('/overview', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    const data = await computeAdminAnalytics(req.query);
    return reply.code(200).send(successResponse(data, 'Platform analytics retrieved'));
  });

  fastify.get('/export', { preHandler: [fastify.requireAdmin] }, async (req, reply) => {
    const data = await computeAdminAnalytics(req.query);
    const csv = toCsv(
      ['Category', 'Metric', 'Value'],
      [
        ['Companies', 'Total', data.companies.total],
        ['Companies', 'Active', data.companies.active],
        ['Companies', 'Suspended', data.companies.suspended],
        ['Companies', 'New In Period', data.companies.newInPeriod],
        ['Users', 'Total', data.users.total],
        ['Users', 'Active', data.users.active],
        ['Subscriptions', 'Active', data.subscriptions.active],
        ['Subscriptions', 'Trialing', data.subscriptions.trialing],
        ['Subscriptions', 'Churn Rate %', data.subscriptions.churnRatePercent],
        ['Financials', 'Collected Payments (INR)', data.financials.collectedPayments],
        ['Financials', 'Recognized Revenue (INR)', data.financials.recognizedRevenue],
        ['Financials', 'Estimated MRR (INR)', data.financials.estimatedMRR],
        ['Financials', 'Estimated ARR (INR)', data.financials.estimatedARR],
        ['Platform', 'Total Projects', data.platformUsage.totalProjects],
        ['Platform', 'Storage Bytes', data.platformUsage.storageBytes],
      ]
    );
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="projecthub-platform-analytics.csv"')
      .code(200)
      .send(csv);
  });
}
