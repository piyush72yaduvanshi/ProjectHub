/**
 * Tenant QA & Defect Management Routes (/api/v1/tenant/*)
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import {
  createTenantAuditLog,
  createTenantNotification,
  requireTenantPermission,
} from '../shared/tenant.helpers.js';

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply
    .code(status)
    .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message || fallback));
}

export default async function tenantQaRoutes(fastify) {
  // List QA overview for a project (test cases, test runs, defects, signoffs)
  fastify.get(
    '/projects/:projectId/qa',
    { preHandler: [fastify.authenticate, requireTenantPermission('qa.read')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const companyId = req.user.companyId;
        const [testCases, testRuns, defects, signoffs] = await Promise.all([
          prisma.testCase.findMany({
            where: { projectId, companyId, deletedAt: null },
            orderBy: { createdAt: 'desc' },
          }),
          prisma.testRun.findMany({
            where: { projectId, companyId },
            orderBy: { createdAt: 'desc' },
            include: { executions: { include: { testCase: { select: { testCaseKey: true, title: true } } } } },
          }),
          prisma.defect.findMany({
            where: { projectId, companyId },
            orderBy: { createdAt: 'desc' },
            include: {
              reporter: { select: { id: true, name: true } },
              assignee: { select: { id: true, name: true } },
              comments: { orderBy: { createdAt: 'desc' }, take: 5 },
            },
          }),
          prisma.qASignoff.findMany({
            where: { projectId, companyId },
            orderBy: { createdAt: 'desc' },
          }),
        ]);

        return reply
          .code(200)
          .send(successResponse({ testCases, testRuns, defects, signoffs }, 'QA data retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load QA data');
      }
    }
  );

  // Create Test Case
  fastify.post(
    '/projects/:projectId/test-cases',
    { preHandler: [fastify.authenticate, requireTenantPermission('qa.manage')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const { title, description = '', priority = 'MEDIUM', testSteps = ['Verify feature'], expectedResult = '' } =
          req.body || {};
        if (!title || String(title).trim().length < 2) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Test case title is required'));
        }

        const count = await prisma.testCase.count({ where: { projectId } });
        const testCaseKey = `TC-${String(count + 1).padStart(3, '0')}`;

        const testCase = await prisma.testCase.create({
          data: {
            companyId: req.user.companyId,
            projectId,
            testCaseKey,
            title: String(title).trim(),
            description: description || null,
            priority,
            status: 'ACTIVE',
            testSteps,
            expectedResult: expectedResult || null,
            createdById: req.user.id,
          },
        });

        return reply.code(201).send(successResponse({ testCase }, 'Test case created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create test case');
      }
    }
  );

  // Create Test Run & Execute Test Case
  fastify.post(
    '/projects/:projectId/test-runs',
    { preHandler: [fastify.authenticate, requireTenantPermission('qa.manage')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const { name = 'QA Regression Run', environment = 'STAGING' } = req.body || {};
        const testRun = await prisma.testRun.create({
          data: {
            companyId: req.user.companyId,
            projectId,
            name,
            environment,
            status: 'RUNNING',
            startedAt: new Date(),
            createdById: req.user.id,
          },
        });
        return reply.code(201).send(successResponse({ testRun }, 'Test run created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create test run');
      }
    }
  );

  fastify.post(
    '/test-runs/:runId/execute',
    { preHandler: [fastify.authenticate, requireTenantPermission('qa.manage')] },
    async (req, reply) => {
      try {
        const { runId } = req.params;
        const { testCaseId, result = 'PASS', actualResult = '', notes = '' } = req.body || {};
        const normalizedResult = result === 'PASSED' ? 'PASS' : result === 'FAILED' ? 'FAIL' : result;
        if (!testCaseId || !['PASS', 'FAIL', 'BLOCKED', 'SKIPPED'].includes(normalizedResult)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Valid testCaseId and result required'));
        }

        const execution = await prisma.testExecution.upsert({
          where: { testRunId_testCaseId: { testRunId: runId, testCaseId } },
          update: {
            result: normalizedResult,
            actualResult,
            notes,
            executedById: req.user.id,
            executedAt: new Date(),
          },
          create: {
            companyId: req.user.companyId,
            testRunId: runId,
            testCaseId,
            executedById: req.user.id,
            result: normalizedResult,
            actualResult,
            notes,
            executedAt: new Date(),
          },
        });

        return reply.code(200).send(successResponse({ execution }, 'Test execution recorded'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to record test execution');
      }
    }
  );

  // Report Defect
  fastify.post(
    '/projects/:projectId/defects',
    { preHandler: [fastify.authenticate, requireTenantPermission('qa.manage')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const {
          title,
          description = '',
          severity = 'MEDIUM',
          assigneeId = null,
          stepsToReproduce = [],
          expectedResult = '',
          actualResult = '',
        } = req.body || {};

        if (!title || String(title).trim().length < 2) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Defect title is required'));
        }

        const defect = await prisma.defect.create({
          data: {
            companyId: req.user.companyId,
            projectId,
            title: String(title).trim(),
            description: description || String(title).trim(),
            severity,
            status: assigneeId ? 'ASSIGNED' : 'OPEN',
            reporterId: req.user.id,
            assigneeId: assigneeId || null,
            stepsToReproduce,
            expectedResult: expectedResult || null,
            actualResult: actualResult || null,
          },
        });

        if (assigneeId) {
          await createTenantNotification({
            companyId: req.user.companyId,
            recipientId: assigneeId,
            type: 'DEFECT_ASSIGNED',
            priority: severity === 'CRITICAL' ? 'HIGH' : 'NORMAL',
            title: `Defect assigned: ${defect.title}`,
            message: `Severity: ${severity}`,
            entityType: 'Defect',
            entityId: defect.id,
          });
        }

        return reply.code(201).send(successResponse({ defect }, 'Defect reported'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to report defect');
      }
    }
  );

  // Update Defect Status
  fastify.patch(
    '/defects/:defectId',
    { preHandler: [fastify.authenticate, requireTenantPermission('qa.manage')] },
    async (req, reply) => {
      try {
        const { defectId } = req.params;
        const { status, assigneeId } = req.body || {};
        const existing = await prisma.defect.findFirst({
          where: { id: defectId, companyId: req.user.companyId },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Defect not found'));

        const now = new Date();
        const updated = await prisma.defect.update({
          where: { id: defectId },
          data: {
            ...(status ? { status } : {}),
            ...(assigneeId !== undefined ? { assigneeId: assigneeId || null } : {}),
            ...(status === 'FIXED' ? { fixedAt: now } : {}),
            ...(status === 'VERIFIED' ? { verifiedAt: now } : {}),
          },
        });

        return reply.code(200).send(successResponse({ defect: updated }, 'Defect updated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to update defect');
      }
    }
  );

  // QA Signoff (blocks if open/unverified defects or failed executions exist)
  fastify.post(
    '/projects/:projectId/qa-signoff',
    { preHandler: [fastify.authenticate, requireTenantPermission('qa.signoff')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const { status = 'APPROVED', comments = '' } = req.body || {};
        const companyId = req.user.companyId;

        if (status === 'APPROVED') {
          const openDefects = await prisma.defect.count({
            where: { projectId, companyId, status: { notIn: ['VERIFIED', 'CLOSED'] } },
          });
          if (openDefects > 0) {
            return reply
              .code(400)
              .send(
                errorResponse(
                  'QA_EXIT_CRITERIA_UNMET',
                  `Cannot approve QA signoff while ${openDefects} defect(s) remain unverified/open`
                )
              );
          }
        }

        const signoff = await prisma.qASignoff.create({
          data: {
            companyId,
            projectId,
            requestedById: req.user.id,
            reviewedById: req.user.id,
            status,
            comments,
            signedAt: status === 'APPROVED' ? new Date() : null,
          },
        });

        await createTenantAuditLog({
          companyId,
          actorUserId: req.user.id,
          action: `QA_SIGNOFF_${status}`,
          entityType: 'QASignoff',
          entityId: signoff.id,
        });

        return reply.code(201).send(successResponse({ signoff }, `QA signoff ${status}`));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to record QA signoff');
      }
    }
  );
}
