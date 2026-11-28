/**
 * Tenant Team Chat & Messaging Routes (/api/v1/tenant/chat/*)
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { createTenantNotification, requireTenantPermission } from '../shared/tenant.helpers.js';
import { emitToUsers } from '../../realtime/wsHub.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply
    .code(status)
    .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message || fallback));
}

export default async function tenantChatRoutes(fastify) {
  // List conversations for current user with unread counts
  fastify.get(
    '/conversations',
    { preHandler: [fastify.authenticate, requireTenantPermission('chat.read')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const userId = req.user.id;
        const includeArchived = req.query?.archived === 'true';
        const search = req.query?.search ? String(req.query.search).trim().toLowerCase() : '';

        const participations = await prisma.conversationParticipant.findMany({
          where: {
            companyId,
            userId,
            leftAt: null,
            conversation: { isArchived: includeArchived },
          },
          include: {
            conversation: {
              include: {
                participants: {
                  where: { leftAt: null },
                  select: { userId: true, role: true, lastReadAt: true },
                },
                messages: {
                  where: { deletedAt: null },
                  orderBy: { createdAt: 'desc' },
                  take: 1,
                },
              },
            },
          },
          orderBy: { conversation: { updatedAt: 'desc' } },
        });

        const userIds = Array.from(
          new Set(participations.flatMap((p) => p.conversation.participants.map((m) => m.userId)))
        );
        const users = userIds.length
          ? await prisma.user.findMany({
              where: { id: { in: userIds }, companyId },
              select: { id: true, name: true, email: true },
            })
          : [];
        const userMap = new Map(users.map((u) => [u.id, u]));

        const conversations = [];
        for (const p of participations) {
          const conv = p.conversation;
          const unreadCount = await prisma.conversationMessage.count({
            where: {
              conversationId: conv.id,
              companyId,
              deletedAt: null,
              senderId: { not: userId },
              ...(p.lastReadAt ? { createdAt: { gt: p.lastReadAt } } : {}),
            },
          });

          const participants = conv.participants.map((m) => ({
            ...m,
            user: userMap.get(m.userId) || null,
          }));

          const displayName =
            conv.name ||
            participants
              .filter((m) => m.userId !== userId)
              .map((m) => m.user?.name || m.user?.email)
              .join(', ') ||
            'Direct Chat';

          if (search && !displayName.toLowerCase().includes(search)) continue;

          conversations.push({
            ...conv,
            displayName,
            participants,
            lastMessage: conv.messages[0] || null,
            unreadCount,
          });
        }

        return reply.code(200).send(successResponse({ conversations }, 'Conversations retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list conversations');
      }
    }
  );

  // Create conversation (DIRECT, GROUP, TEAM, PROJECT, CHANNEL)
  fastify.post(
    '/conversations',
    { preHandler: [fastify.authenticate, requireTenantPermission('chat.send')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const {
          type = 'GROUP',
          name = null,
          description = null,
          projectId = null,
          teamId = null,
          participantIds = [],
        } = req.body || {};

        if (!['DIRECT', 'GROUP', 'TEAM', 'PROJECT', 'CHANNEL'].includes(type)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Invalid conversation type'));
        }

        const uniqueIds = Array.from(new Set([req.user.id, ...(Array.isArray(participantIds) ? participantIds : [])]));
        const validUsers = await prisma.user.findMany({
          where: { id: { in: uniqueIds }, companyId, deletedAt: null },
          select: { id: true },
        });
        if (validUsers.length !== uniqueIds.length) {
          return reply
            .code(400)
            .send(errorResponse('INVALID_PARTICIPANTS', 'All participants must belong to this company'));
        }

        const conversation = await prisma.conversation.create({
          data: {
            companyId,
            type,
            name: name ? String(name).trim() : null,
            description: description ? String(description).trim() : null,
            projectId: projectId && UUID_REGEX.test(projectId) ? projectId : null,
            teamId: teamId && UUID_REGEX.test(teamId) ? teamId : null,
            createdById: req.user.id,
            participants: {
              create: uniqueIds.map((uid) => ({
                companyId,
                userId: uid,
                role: uid === req.user.id ? 'OWNER' : 'MEMBER',
                lastReadAt: uid === req.user.id ? new Date() : null,
              })),
            },
          },
          include: { participants: true },
        });

        return reply.code(201).send(successResponse({ conversation }, 'Conversation created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create conversation');
      }
    }
  );

  // Get paginated messages (validates membership & marks read)
  fastify.get(
    '/conversations/:id/messages',
    { preHandler: [fastify.authenticate, requireTenantPermission('chat.read')] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const companyId = req.user.companyId;
        const limit = Math.min(100, Math.max(1, parseInt(req.query?.limit, 10) || 50));
        const search = req.query?.search ? String(req.query.search).trim() : '';

        const membership = await prisma.conversationParticipant.findFirst({
          where: { conversationId: id, companyId, userId: req.user.id, leftAt: null },
        });
        if (!membership) {
          return reply.code(403).send(errorResponse('FORBIDDEN', 'You are not a participant in this conversation'));
        }

        const messages = await prisma.conversationMessage.findMany({
          where: {
            conversationId: id,
            companyId,
            deletedAt: null,
            ...(search ? { body: { contains: search, mode: 'insensitive' } } : {}),
          },
          orderBy: { createdAt: 'asc' },
          take: limit,
        });

        const senderIds = Array.from(new Set(messages.map((m) => m.senderId)));
        const senders = senderIds.length
          ? await prisma.user.findMany({
              where: { id: { in: senderIds }, companyId },
              select: { id: true, name: true, email: true },
            })
          : [];
        const senderMap = new Map(senders.map((s) => [s.id, s]));

        await prisma.conversationParticipant.update({
          where: { id: membership.id },
          data: { lastReadAt: new Date() },
        });

        return reply.code(200).send(
          successResponse(
            {
              messages: messages.map((m) => ({ ...m, sender: senderMap.get(m.senderId) || null })),
            },
            'Messages retrieved'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load messages');
      }
    }
  );

  // Send message (REST + WS broadcast + @mention notifications)
  fastify.post(
    '/conversations/:id/messages',
    { preHandler: [fastify.authenticate, requireTenantPermission('chat.send')] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const companyId = req.user.companyId;
        const { body, replyToId = null, attachments = null, mentions = [] } = req.body || {};
        if (!body || !String(body).trim()) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Message body is required'));
        }

        const membership = await prisma.conversationParticipant.findFirst({
          where: { conversationId: id, companyId, userId: req.user.id, leftAt: null },
        });
        if (!membership) {
          return reply.code(403).send(errorResponse('FORBIDDEN', 'Not a participant in this conversation'));
        }

        const saved = await prisma.$transaction(async (tx) => {
          const msg = await tx.conversationMessage.create({
            data: {
              companyId,
              conversationId: id,
              senderId: req.user.id,
              body: String(body).trim(),
              replyToId: replyToId || null,
              attachments: attachments || undefined,
              mentions: Array.isArray(mentions) && mentions.length ? mentions : undefined,
            },
          });
          await tx.conversation.update({
            where: { id },
            data: { lastMessageAt: msg.createdAt },
          });
          await tx.conversationParticipant.update({
            where: { id: membership.id },
            data: { lastReadAt: msg.createdAt },
          });
          return msg;
        });

        const members = await prisma.conversationParticipant.findMany({
          where: { conversationId: id, companyId, leftAt: null },
          select: { userId: true },
        });
        const enriched = {
          ...saved,
          sender: { id: req.user.id, name: req.user.name, email: req.user.email },
        };

        emitToUsers(
          companyId,
          members.map((m) => m.userId),
          'chat:message',
          { message: enriched }
        );

        if (Array.isArray(mentions)) {
          for (const uid of mentions) {
            if (uid !== req.user.id && members.some((m) => m.userId === uid)) {
              await createTenantNotification({
                companyId,
                recipientId: uid,
                type: 'CHAT_MENTION',
                priority: 'NORMAL',
                title: `${req.user.name} mentioned you in chat`,
                message: String(body).slice(0, 120),
                entityType: 'Conversation',
                entityId: id,
              });
            }
          }
        }

        return reply.code(201).send(successResponse({ message: enriched }, 'Message sent'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to send message');
      }
    }
  );

  // Edit own message
  fastify.patch(
    '/messages/:messageId',
    { preHandler: [fastify.authenticate, requireTenantPermission('chat.send')] },
    async (req, reply) => {
      try {
        const msg = await prisma.conversationMessage.findFirst({
          where: { id: req.params.messageId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!msg) return reply.code(404).send(errorResponse('NOT_FOUND', 'Message not found'));
        if (msg.senderId !== req.user.id) {
          return reply.code(403).send(errorResponse('FORBIDDEN', 'You can only edit your own messages'));
        }
        const updated = await prisma.conversationMessage.update({
          where: { id: msg.id },
          data: { body: String(req.body?.body || '').trim(), editedAt: new Date() },
        });
        return reply.code(200).send(successResponse({ message: updated }, 'Message edited'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to edit message');
      }
    }
  );

  // Soft-delete own message
  fastify.delete(
    '/messages/:messageId',
    { preHandler: [fastify.authenticate, requireTenantPermission('chat.send')] },
    async (req, reply) => {
      try {
        const msg = await prisma.conversationMessage.findFirst({
          where: { id: req.params.messageId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!msg) return reply.code(404).send(errorResponse('NOT_FOUND', 'Message not found'));
        if (msg.senderId !== req.user.id) {
          return reply.code(403).send(errorResponse('FORBIDDEN', 'You can only delete your own messages'));
        }
        await prisma.conversationMessage.update({ where: { id: msg.id }, data: { deletedAt: new Date() } });
        return reply.code(200).send(successResponse({ deleted: true }, 'Message deleted'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to delete message');
      }
    }
  );

  // Toggle emoji reaction
  fastify.post(
    '/messages/:messageId/reactions',
    { preHandler: [fastify.authenticate, requireTenantPermission('chat.read')] },
    async (req, reply) => {
      try {
        const emoji = String(req.body?.emoji || '👍').slice(0, 8);
        const msg = await prisma.conversationMessage.findFirst({
          where: { id: req.params.messageId, companyId: req.user.companyId, deletedAt: null },
        });
        if (!msg) return reply.code(404).send(errorResponse('NOT_FOUND', 'Message not found'));

        const reactions = msg.reactions && typeof msg.reactions === 'object' ? { ...msg.reactions } : {};
        const list = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
        const idx = list.indexOf(req.user.id);
        if (idx >= 0) list.splice(idx, 1);
        else list.push(req.user.id);
        if (list.length === 0) delete reactions[emoji];
        else reactions[emoji] = list;

        const updated = await prisma.conversationMessage.update({
          where: { id: msg.id },
          data: { reactions },
        });
        return reply.code(200).send(successResponse({ message: updated }, 'Reaction updated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to update reaction');
      }
    }
  );

  // Archive conversation
  fastify.post(
    '/conversations/:id/archive',
    { preHandler: [fastify.authenticate, requireTenantPermission('chat.send')] },
    async (req, reply) => {
      try {
        const conv = await prisma.conversation.findFirst({
          where: { id: req.params.id, companyId: req.user.companyId },
        });
        if (!conv) return reply.code(404).send(errorResponse('NOT_FOUND', 'Conversation not found'));
        const updated = await prisma.conversation.update({ where: { id: conv.id }, data: { isArchived: true } });
        return reply.code(200).send(successResponse({ conversation: updated }, 'Conversation archived'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to archive conversation');
      }
    }
  );
}
