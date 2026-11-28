/**
 * Tenant Departments & Teams Routes (/api/v1/tenant/teams/*)
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import {
  createTenantAuditLog,
  createTenantNotification,
  requireTenantPermission,
} from '../shared/tenant.helpers.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply.code(status).send(
    errorResponse(err.code || 'INTERNAL_SERVER_ERROR', status === 500 ? fallback : err.message)
  );
}

export default async function tenantTeamRoutes(fastify) {
  // List departments
  fastify.get(
    '/departments',
    { preHandler: [fastify.authenticate, requireTenantPermission('teams.read')] },
    async (req, reply) => {
      try {
        const departments = await prisma.department.findMany({
          where: { companyId: req.user.companyId, deletedAt: null },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            code: true,
            description: true,
            isActive: true,
            head: { select: { id: true, name: true, email: true } },
            _count: { select: { teams: true } },
          },
        });
        return reply.code(200).send(successResponse({ departments }, 'Departments retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load departments');
      }
    }
  );

  // Create department
  fastify.post(
    '/departments',
    { preHandler: [fastify.authenticate, requireTenantPermission('teams.manage')] },
    async (req, reply) => {
      try {
        const { name, code, description, headUserId } = req.body || {};
        const trimmedName = String(name || '').trim();
        if (trimmedName.length < 2) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Department name must be at least 2 characters'));
        }

        const department = await prisma.$transaction(async (tx) => {
          const dup = await tx.department.findFirst({
            where: { companyId: req.user.companyId, name: trimmedName, deletedAt: null },
            select: { id: true },
          });
          if (dup) {
            const err = new Error('Department with this name already exists');
            err.statusCode = 409;
            err.code = 'DUPLICATE_ENTRY';
            throw err;
          }

          if (headUserId) {
            const head = await tx.user.findFirst({
              where: { id: headUserId, companyId: req.user.companyId, deletedAt: null },
              select: { id: true },
            });
            if (!head) {
              const err = new Error('Department head user not found in this company');
              err.statusCode = 400;
              err.code = 'INVALID_USER';
              throw err;
            }
          }

          const created = await tx.department.create({
            data: {
              companyId: req.user.companyId,
              name: trimmedName,
              code: code ? String(code).trim().toUpperCase() : null,
              description: description ? String(description).trim() : null,
              headUserId: headUserId || null,
            },
            select: { id: true, name: true, code: true, description: true, isActive: true },
          });

          await createTenantAuditLog(
            {
              companyId: req.user.companyId,
              actorUserId: req.user.id,
              action: 'DEPARTMENT_CREATED',
              entityType: 'Department',
              entityId: created.id,
              newValues: { name: created.name },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );
          return created;
        });

        return reply.code(201).send(successResponse({ department }, 'Department created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create department');
      }
    }
  );

  // List teams with department and active members
  fastify.get(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('teams.read')] },
    async (req, reply) => {
      try {
        const teams = await prisma.team.findMany({
          where: { companyId: req.user.companyId, deletedAt: null },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            code: true,
            description: true,
            isActive: true,
            department: { select: { id: true, name: true } },
            teamLead: { select: { id: true, name: true, email: true } },
            members: {
              where: { isActive: true },
              select: {
                joinedAt: true,
                user: { select: { id: true, name: true, email: true, status: true } },
              },
            },
          },
        });
        return reply.code(200).send(successResponse({ teams }, 'Teams retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load teams');
      }
    }
  );

  // Create team
  fastify.post(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('teams.manage')] },
    async (req, reply) => {
      try {
        const { name, code, description, departmentId, teamLeadId } = req.body || {};
        const trimmedName = String(name || '').trim();
        if (trimmedName.length < 2 || !UUID_REGEX.test(departmentId || '')) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Valid team name and departmentId are required'));
        }

        const team = await prisma.$transaction(async (tx) => {
          const dept = await tx.department.findFirst({
            where: { id: departmentId, companyId: req.user.companyId, deletedAt: null },
            select: { id: true },
          });
          if (!dept) {
            const err = new Error('Department not found in this company');
            err.statusCode = 404;
            err.code = 'DEPARTMENT_NOT_FOUND';
            throw err;
          }

          const dup = await tx.team.findFirst({
            where: { companyId: req.user.companyId, name: trimmedName, deletedAt: null },
            select: { id: true },
          });
          if (dup) {
            const err = new Error('Team with this name already exists');
            err.statusCode = 409;
            err.code = 'DUPLICATE_ENTRY';
            throw err;
          }

          if (teamLeadId) {
            const lead = await tx.user.findFirst({
              where: { id: teamLeadId, companyId: req.user.companyId, deletedAt: null },
              select: { id: true },
            });
            if (!lead) {
              const err = new Error('Team lead not found in this company');
              err.statusCode = 400;
              err.code = 'INVALID_USER';
              throw err;
            }
          }

          const created = await tx.team.create({
            data: {
              companyId: req.user.companyId,
              departmentId,
              name: trimmedName,
              code: code ? String(code).trim().toUpperCase() : null,
              description: description ? String(description).trim() : null,
              teamLeadId: teamLeadId || null,
            },
            select: {
              id: true,
              name: true,
              code: true,
              description: true,
              department: { select: { id: true, name: true } },
            },
          });

          await createTenantAuditLog(
            {
              companyId: req.user.companyId,
              actorUserId: req.user.id,
              action: 'TEAM_CREATED',
              entityType: 'Team',
              entityId: created.id,
              newValues: { name: created.name, departmentId },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );
          return created;
        });

        return reply.code(201).send(successResponse({ team }, 'Team created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create team');
      }
    }
  );

  // Add member to team (prevents duplicate active membership)
  fastify.post(
    '/:teamId/members',
    { preHandler: [fastify.authenticate, requireTenantPermission('teams.manage')] },
    async (req, reply) => {
      try {
        const { teamId } = req.params;
        const { userId } = req.body || {};
        if (!UUID_REGEX.test(teamId) || !UUID_REGEX.test(userId || '')) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'Valid teamId and userId are required'));
        }

        const membership = await prisma.$transaction(async (tx) => {
          const [team, user] = await Promise.all([
            tx.team.findFirst({
              where: { id: teamId, companyId: req.user.companyId, deletedAt: null },
              select: { id: true, name: true },
            }),
            tx.user.findFirst({
              where: { id: userId, companyId: req.user.companyId, deletedAt: null },
              select: { id: true, name: true },
            }),
          ]);
          if (!team) {
            const err = new Error('Team not found');
            err.statusCode = 404;
            err.code = 'TEAM_NOT_FOUND';
            throw err;
          }
          if (!user) {
            const err = new Error('User not found in this company');
            err.statusCode = 404;
            err.code = 'USER_NOT_FOUND';
            throw err;
          }

          const existing = await tx.teamMember.findUnique({
            where: { teamId_userId: { teamId, userId } },
            select: { isActive: true },
          });
          if (existing?.isActive) {
            const err = new Error('User is already an active member of this team');
            err.statusCode = 409;
            err.code = 'DUPLICATE_MEMBERSHIP';
            throw err;
          }

          const member = existing
            ? await tx.teamMember.update({
                where: { teamId_userId: { teamId, userId } },
                data: { isActive: true, leftAt: null, joinedAt: new Date() },
              })
            : await tx.teamMember.create({
                data: { teamId, userId, companyId: req.user.companyId, isActive: true },
              });

          await createTenantAuditLog(
            {
              companyId: req.user.companyId,
              actorUserId: req.user.id,
              action: 'TEAM_MEMBER_ADDED',
              entityType: 'Team',
              entityId: teamId,
              newValues: { userId, teamName: team.name },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );

          await createTenantNotification(
            {
              companyId: req.user.companyId,
              recipientId: userId,
              type: 'TEAM_MEMBERSHIP_CHANGED',
              title: 'Added to Team',
              message: `You were added to team ${team.name}.`,
              entityType: 'Team',
              entityId: teamId,
            },
            tx
          );

          return member;
        });

        return reply.code(200).send(successResponse({ membership }, 'Member added to team'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to add team member');
      }
    }
  );

  // Remove member from team
  fastify.delete(
    '/:teamId/members/:userId',
    { preHandler: [fastify.authenticate, requireTenantPermission('teams.manage')] },
    async (req, reply) => {
      try {
        const { teamId, userId } = req.params;
        if (!UUID_REGEX.test(teamId) || !UUID_REGEX.test(userId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid ID format'));
        }

        await prisma.$transaction(async (tx) => {
          const existing = await tx.teamMember.findFirst({
            where: { teamId, userId, companyId: req.user.companyId, isActive: true },
          });
          if (!existing) {
            const err = new Error('Active team membership not found');
            err.statusCode = 404;
            err.code = 'MEMBERSHIP_NOT_FOUND';
            throw err;
          }

          await tx.teamMember.update({
            where: { teamId_userId: { teamId, userId } },
            data: { isActive: false, leftAt: new Date() },
          });

          await createTenantAuditLog(
            {
              companyId: req.user.companyId,
              actorUserId: req.user.id,
              action: 'TEAM_MEMBER_REMOVED',
              entityType: 'Team',
              entityId: teamId,
              oldValues: { userId, isActive: true },
              newValues: { userId, isActive: false },
              ipAddress: req.ip,
              userAgent: req.headers['user-agent'],
              requestId: req.id,
            },
            tx
          );
        });

        return reply.code(200).send(successResponse({ removed: true }, 'Member removed from team'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to remove team member');
      }
    }
  );
}
