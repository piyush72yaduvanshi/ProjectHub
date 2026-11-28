/**
 * Tenant & Project Analytics + CSV Reporting (/api/v1/tenant/analytics/*)
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { resolveDateRange, toCsv } from '../../../utils/dateRange.js';
import { requireTenantPermission } from '../shared/tenant.helpers.js';
import { checkCompanyLimit } from '../../billing/subscriptionLimits.js';

async function computeTenantAnalytics(companyId, query) {
  const { start, end, range } = resolveDateRange(query);
  const now = new Date();

  const [
    projects,
    tasks,
    docVersionsCount,
    executions,
    defects,
    storageLimit,
    projectLimit,
    userLimit,
  ] = await Promise.all([
    prisma.project.findMany({
      where: { companyId, deletedAt: null },
      select: { id: true, code: true, name: true, stage: true, status: true, targetEndDate: true, completedAt: true },
    }),
    prisma.task.findMany({
      where: { companyId, deletedAt: null, createdAt: { gte: start, lte: end } },
      select: { id: true, status: true, assignedToId: true, dueDate: true },
    }),
    prisma.documentVersion.count({ where: { companyId, createdAt: { gte: start, lte: end } } }),
    prisma.testExecution.findMany({
      where: { companyId, createdAt: { gte: start, lte: end } },
      select: { result: true },
    }),
    prisma.defect.findMany({
      where: { companyId, createdAt: { gte: start, lte: end } },
      select: { status: true, severity: true, createdAt: true, verifiedAt: true },
    }),
    checkCompanyLimit(companyId, 'MAX_STORAGE_BYTES', 0),
    checkCompanyLimit(companyId, 'MAX_PROJECTS', 0),
    checkCompanyLimit(companyId, 'MAX_USERS', 0),
  ]);

  const byStage = {};
  for (const p of projects) byStage[p.stage] = (byStage[p.stage] || 0) + 1;

  const doneTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
  const passCount = executions.filter((e) => e.result === 'PASS').length;
  const failCount = executions.filter((e) => e.result === 'FAIL').length;

  return {
    period: { range, start: start.toISOString(), end: end.toISOString() },
    projects: {
      total: projects.length,
      active: projects.filter((p) => p.status === 'ACTIVE').length,
      completed: projects.filter((p) => p.status === 'COMPLETED').length,
      overdue: projects.filter((p) => p.status === 'ACTIVE' && p.targetEndDate && new Date(p.targetEndDate) < now).length,
      byStage,
    },
    execution: {
      totalTasks: tasks.length,
      completedTasks: doneTasks,
      completionRatePercent: tasks.length > 0 ? Math.round((doneTasks / tasks.length) * 100) : 0,
      documentVersionsCreated: docVersionsCount,
    },
    qa: {
      totalExecutions: executions.length,
      passCount,
      failCount,
      passRatePercent: executions.length > 0 ? Math.round((passCount / executions.length) * 100) : 0,
      totalDefects: defects.length,
      openDefects: defects.filter((d) => !['VERIFIED', 'CLOSED'].includes(d.status)).length,
    },
    entitlements: {
      users: userLimit,
      projects: projectLimit,
      storageBytes: storageLimit,
    },
  };
}

export default async function tenantAnalyticsRoutes(fastify) {
  fastify.get(
    '/overview',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read')] },
    async (req, reply) => {
      const data = await computeTenantAnalytics(req.user.companyId, req.query);
      return reply.code(200).send(successResponse(data, 'Tenant analytics retrieved'));
    }
  );

  fastify.get(
    '/projects/:projectId',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read')] },
    async (req, reply) => {
      const { projectId } = req.params;
      const companyId = req.user.companyId;
      const project = await prisma.project.findFirst({
        where: { id: projectId, companyId, deletedAt: null },
        include: { stageHistory: { orderBy: { changedAt: 'asc' } } },
      });
      if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

      const [tasks, executions, defects] = await Promise.all([
        prisma.task.findMany({ where: { projectId, companyId, deletedAt: null }, select: { status: true } }),
        prisma.testExecution.findMany({ where: { companyId, testRun: { projectId } }, select: { result: true } }),
        prisma.defect.findMany({ where: { projectId, companyId }, select: { status: true, severity: true } }),
      ]);

      return reply.code(200).send(
        successResponse(
          {
            project: { id: project.id, code: project.code, name: project.name, stage: project.stage, status: project.status },
            stageTransitions: project.stageHistory.length,
            tasksTotal: tasks.length,
            tasksCompleted: tasks.filter((t) => t.status === 'COMPLETED').length,
            qaPassCount: executions.filter((e) => e.result === 'PASS').length,
            qaFailCount: executions.filter((e) => e.result === 'FAIL').length,
            defectsOpen: defects.filter((d) => !['VERIFIED', 'CLOSED'].includes(d.status)).length,
          },
          'Project analytics retrieved'
        )
      );
    }
  );

  fastify.get(
    '/export',
    { preHandler: [fastify.authenticate, requireTenantPermission('projects.read')] },
    async (req, reply) => {
      const data = await computeTenantAnalytics(req.user.companyId, req.query);
      const csv = toCsv(
        ['Section', 'Metric', 'Value'],
        [
          ['Projects', 'Total', data.projects.total],
          ['Projects', 'Active', data.projects.active],
          ['Projects', 'Completed', data.projects.completed],
          ['Projects', 'Overdue', data.projects.overdue],
          ['Execution', 'Total Tasks', data.execution.totalTasks],
          ['Execution', 'Completed Tasks', data.execution.completedTasks],
          ['Execution', 'Completion %', data.execution.completionRatePercent],
          ['QA', 'Pass Rate %', data.qa.passRatePercent],
          ['QA', 'Open Defects', data.qa.openDefects],
          ['Usage', 'Storage Bytes', data.entitlements.storageBytes.current],
        ]
      );
      return reply
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header('Content-Disposition', 'attachment; filename="workspace-analytics.csv"')
        .code(200)
        .send(csv);
    }
  );
}
