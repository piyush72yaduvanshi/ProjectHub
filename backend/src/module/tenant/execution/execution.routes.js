/**
 * Tenant Execution & Task Management Routes (/api/v1/tenant/*)
 */

import {applyTaskRules} from '../workspace/task-rules.js';
import {assertTaskDependencyTransition,problem} from '../workspace/delivery.js';
import {canTransition,serializableTransaction} from '../workspace/board.js';
import { getWorkspaceAccess } from '../workspace/access.js';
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
  return reply
    .code(status)
    .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message || fallback));
}

export default async function tenantExecutionRoutes(fastify) {
  // List tasks for a project
  fastify.get(
    '/projects/:projectId/tasks',
    { preHandler: [fastify.authenticate, requireTenantPermission('tasks.read')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const access = await getWorkspaceAccess(prisma, req.user, projectId);
        if (!access?.canReadTasks) return reply.code(404).send(errorResponse('NOT_FOUND','Project tasks unavailable'));
        const status = req.query?.status ? String(req.query.status).toUpperCase() : undefined;
        const tasks = await prisma.task.findMany({
          where: {
            ...access.taskWhere,
            ...(status ? { status } : {}),
          },
          orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
          include: {
            assignedTo: { select: { id: true, name: true, email: true } },
            createdBy: { select: { id: true, name: true } },
            subtasks: { select: { id: true, title: true, status: true } },
            comments: {
              orderBy: { createdAt: 'desc' },
              take: 5,
              include: { author: { select: { id: true, name: true } } },
            },
          },
        });
        return reply.code(200).send(successResponse({ tasks }, 'Tasks retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list tasks');
      }
    }
  );

  // Create task (supports subtasks & assignment notifications)
  fastify.post(
    '/projects/:projectId/tasks',
    { preHandler: [fastify.authenticate, requireTenantPermission('tasks.manage')] },
    async (req, reply) => {
      try {
        const { projectId } = req.params;
        const {
          title,
          description = '',
          priority = 'MEDIUM',
          assignedToId = null,
          parentTaskId = null,
          estimatedMinutes = null,
          dueDate = null,
        } = req.body || {};

        if (!title || String(title).trim().length < 2) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Task title is required'));
        }

        const access = await getWorkspaceAccess(prisma, req.user, projectId);
        if (!access?.canManageTasks) return reply.code(403).send(errorResponse('FORBIDDEN','Project task edit access required'));
        if (parentTaskId && (!UUID_REGEX.test(parentTaskId) || !await prisma.task.findFirst({where:{...access.taskWhere,id:parentTaskId},select:{id:true}}))) return reply.code(400).send(errorResponse('INVALID_PARENT','Parent task must belong to this project'));
        if (assignedToId && (!UUID_REGEX.test(assignedToId) || !await prisma.user.findFirst({where:{id:assignedToId,companyId:req.user.companyId,status:'ACTIVE',deletedAt:null,OR:[{id:access.project.ownerId},{projectMemberships:{some:{companyId:req.user.companyId,projectId,isActive:true,leftAt:null}}}]},select:{id:true}}))) return reply.code(400).send(errorResponse('INVALID_ASSIGNEE','Assignee must be an active project member'));
        const project = await prisma.project.findFirst({
          where: { id: projectId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));

        const task = await prisma.$transaction(async (tx) => {
          const created = await tx.task.create({
            data: {
              companyId: req.user.companyId,
              projectId,
              parentTaskId: parentTaskId && UUID_REGEX.test(parentTaskId) ? parentTaskId : null,
              title: String(title).trim(),
              description: description ? String(description).trim() : null,
              status: 'TODO',
              priority,
              assignedToId: assignedToId && UUID_REGEX.test(assignedToId) ? assignedToId : null,
              createdById: req.user.id,
              estimatedMinutes: estimatedMinutes != null ? Number(estimatedMinutes) : null,
              dueDate: dueDate ? new Date(dueDate) : null,
            },
            include: { assignedTo: { select: { id: true, name: true, email: true } } },
          });

          await tx.taskHistory.create({
            data: {
              companyId: req.user.companyId,
              taskId: created.id,
              actorId: req.user.id,
              field: 'status',
              oldValue: null,
              newValue: 'TODO',
            },
          });

          if (created.assignedToId && created.assignedToId !== req.user.id) {
            await createTenantNotification(
              {
                companyId: req.user.companyId,
                recipientId: created.assignedToId,
                type: 'TASK_ASSIGNED',
                priority: 'NORMAL',
                title: `New task assigned: ${created.title}`,
                message: `You were assigned a task in ${project.code}.`,
                entityType: 'Task',
                entityId: created.id,
              },
              tx
            );
          }

          return created;
        });

        return reply.code(201).send(successResponse({ task }, 'Task created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create task');
      }
    }
  );

  // Update task status / assignment / actual effort
  fastify.patch(
    '/tasks/:taskId',
    { preHandler: [fastify.authenticate, requireTenantPermission('tasks.manage')] },
    async (req, reply) => {
      try {
        const { taskId } = req.params;
        const existing = await prisma.task.findFirst({
          where: { id: taskId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Task not found'));

        const access = await getWorkspaceAccess(prisma, req.user, existing.projectId);
        if (!access?.canManageTasks) return reply.code(403).send(errorResponse('FORBIDDEN','Project task edit access required'));
        if(existing.sprintId && await prisma.projectSprint.findFirst({where:{id:existing.sprintId,companyId:req.user.companyId,projectId:existing.projectId,status:'COMPLETED'},select:{id:true}})) return reply.code(409).send(errorResponse('SPRINT_CLOSED','Completed sprint work is locked'));
        const { title, description, status, priority, assignedToId, actualMinutes, dueDate } = req.body || {};
        if (assignedToId && (!UUID_REGEX.test(assignedToId) || !await prisma.user.findFirst({where:{id:assignedToId,companyId:req.user.companyId,status:'ACTIVE',deletedAt:null,OR:[{id:access.project.ownerId},{projectMemberships:{some:{companyId:req.user.companyId,projectId:existing.projectId,isActive:true,leftAt:null}}}]},select:{id:true}}))) return reply.code(400).send(errorResponse('INVALID_ASSIGNEE','Assignee must be an active project member'));

        const updated = await serializableTransaction(prisma,async (tx) => {
          const liveAccess=await getWorkspaceAccess(tx, req.user, existing.projectId);
          if(!liveAccess?.canManageTasks)throw problem(403,'Project task edit access required');
          if(status&&!canTransition(existing.status,status))throw problem(409,'Invalid status transition');
          if(existing.sprintId&&await tx.projectSprint.findFirst({where:{id:existing.sprintId,companyId:req.user.companyId,projectId:existing.projectId,status:'COMPLETED'},select:{id:true}}))throw problem(409,'Completed sprint work is locked');
          await assertTaskDependencyTransition(tx,{companyId:req.user.companyId,projectId:existing.projectId},taskId,existing.status,status);
          const saved = await tx.task.update({
            where: { id: taskId, companyId:req.user.companyId, projectId:existing.projectId, deletedAt:null, updatedAt:existing.updatedAt },
            data: {
              ...(title !== undefined ? { title: String(title).trim() } : {}),
              ...(description !== undefined ? { description } : {}),
              ...(status ? { status, completedAt: status === 'COMPLETED' ? new Date() : null } : {}),
              ...(priority ? { priority } : {}),
              ...(assignedToId !== undefined ? { assignedToId: assignedToId || null } : {}),
              ...(actualMinutes !== undefined ? { actualMinutes: Number(actualMinutes) } : {}),
              ...(dueDate !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}),
            },
          });

          await tx.taskHistory.create({
            data: {
              companyId: req.user.companyId,
              taskId,
              actorId: req.user.id,
              field: 'status',
              oldValue: existing.status,
              newValue: saved.status,
            },
          });

          await createTenantAuditLog(
            {
              companyId: req.user.companyId,
              actorUserId: req.user.id,
              action: 'TASK_UPDATED',
              entityType: 'Task',
              entityId: taskId,
              newValues: { status: saved.status },
            },
            tx
          );

          await applyTaskRules(tx,liveAccess,req.user,existing,saved);
          return saved;
        });

        return reply.code(200).send(successResponse({ task: updated }, 'Task updated'));
      } catch (err) {
        if(['P2025','P2034'].includes(err.code))return reply.code(409).send(errorResponse('CONFLICT','Concurrent task change. Refresh and retry.'));
        return handleErr(err, req, reply, 'Failed to update task');
      }
    }
  );

  // Add comment to task
  fastify.post(
    '/tasks/:taskId/comments',
    { preHandler: [fastify.authenticate, requireTenantPermission('tasks.read')] },
    async (req, reply) => {
      try {
        const { taskId } = req.params;
        const message = String(req.body?.message || '').trim();
        if (!message) return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Comment message required'));

        const task = await prisma.task.findFirst({
          where: { id: taskId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!task) return reply.code(404).send(errorResponse('NOT_FOUND', 'Task not found'));

        const access = await getWorkspaceAccess(prisma,req.user,task.projectId);
        if(!access?.canReadTasks || (access.scope!=='project'&&task.assignedToId!==req.user.id)) return reply.code(404).send(errorResponse('NOT_FOUND','Task not found'));
        const comment = await prisma.taskComment.create({
          data: {
            companyId: req.user.companyId,
            taskId,
            authorId: req.user.id,
            message,
          },
          include: { author: { select: { id: true, name: true } } },
        });

        return reply.code(201).send(successResponse({ comment }, 'Task comment added'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to add task comment');
      }
    }
  );
}
