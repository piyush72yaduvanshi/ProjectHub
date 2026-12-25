/**
 * Real-Time WebSocket Hub (/api/v1/ws)
 * Tenant-aware, JWT + Session authenticated WebSocket connections with PostgreSQL persistence.
 */

import jwt from 'jsonwebtoken';
import fastifyWebsocket from '@fastify/websocket';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';

// Map<userId, Set<{ socket, companyId }>>
const userSockets = new Map();

export function getConnectedSocketCount() {
  let count = 0;
  for (const set of userSockets.values()) count += set.size;
  return count;
}

export function emitToUser(companyId, userId, event, data) {
  const conns = userSockets.get(userId);
  if (!conns || conns.size === 0) return 0;
  const payload = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  let sent = 0;
  for (const conn of conns) {
    if (conn.companyId === companyId && conn.socket.readyState === 1) {
      conn.socket.send(payload);
      sent += 1;
    }
  }
  return sent;
}

export function emitToUsers(companyId, userIds, event, data) {
  let total = 0;
  const unique = new Set(userIds);
  for (const uid of unique) {
    total += emitToUser(companyId, uid, event, data);
  }
  return total;
}

async function authenticateWsToken(token) {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (!decoded?.userId || !decoded?.companyId || decoded.type !== 'tenant' || !decoded.sessionId || decoded?.scope === 'PLATFORM') {
      return null;
    }

    const user = await prisma.user.findFirst({
      where: { id: decoded.userId, companyId: decoded.companyId, deletedAt: null, status: 'ACTIVE' },
      select: { id: true, name: true, email: true, companyId: true },
    });
    if (!user) return null;

    if (decoded.sessionId) {
      const session = await prisma.session.findFirst({
        where: { id: decoded.sessionId, userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true },
      });
      if (!session) return null;
    }

    const company = await prisma.company.findFirst({
      where: { id: user.companyId, deletedAt: null, status: { in: ['ACTIVE', 'TRIAL', 'PENDING'] } },
      select: { id: true },
    });
    if (!company) return null;

    return user;
  } catch {
    return null;
  }
}

export async function registerWsPlugin(fastify) {
  await fastify.register(fastifyWebsocket);

  fastify.get('/api/v1/ws', { websocket: true }, async (socket, req) => {
    const token =
      req.query?.token ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7)
        : '');

    const user = await authenticateWsToken(token);
    if (!user) {
      socket.close(4001, 'Unauthorized WebSocket connection');
      return;
    }

    const connEntry = { socket, companyId: user.companyId };
    if (!userSockets.has(user.id)) userSockets.set(user.id, new Set());
    userSockets.get(user.id).add(connEntry);

    socket.send(
      JSON.stringify({
        event: 'ws:connected',
        data: { userId: user.id, companyId: user.companyId },
      })
    );

    socket.on('message', async (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (!msg?.event) return;

        if (msg.event === 'chat:send') {
          const { conversationId, body, replyToId = null, clientMessageId = null } = msg.data || {};
          if (!conversationId || !body || !String(body).trim()) return;

          const participant = await prisma.conversationParticipant.findFirst({
            where: {
              conversationId,
              companyId: user.companyId,
              userId: user.id,
              leftAt: null,
            },
          });
          if (!participant) {
            socket.send(JSON.stringify({ event: 'ws:error', data: { code: 'FORBIDDEN', message: 'Not a participant' } }));
            return;
          }

          const saved = await prisma.$transaction(async (tx) => {
            const created = await tx.conversationMessage.create({
              data: {
                companyId: user.companyId,
                conversationId,
                senderId: user.id,
                body: String(body).trim(),
                replyToId: replyToId || null,
              },
            });
            await tx.conversation.update({
              where: { id: conversationId },
              data: { lastMessageAt: created.createdAt },
            });
            await tx.conversationParticipant.update({
              where: { id: participant.id },
              data: { lastReadAt: created.createdAt },
            });
            return created;
          });

          const members = await prisma.conversationParticipant.findMany({
            where: { conversationId, companyId: user.companyId, leftAt: null },
            select: { userId: true },
          });

          emitToUsers(
            user.companyId,
            members.map((m) => m.userId),
            'chat:message',
            {
              message: { ...saved, sender: { id: user.id, name: user.name, email: user.email } },
              clientMessageId,
            }
          );
        } else if (msg.event === 'chat:read') {
          const { conversationId } = msg.data || {};
          if (!conversationId) return;
          await prisma.conversationParticipant.updateMany({
            where: { conversationId, companyId: user.companyId, userId: user.id, leftAt: null },
            data: { lastReadAt: new Date() },
          });
        } else if (msg.event === 'chat:typing') {
          const { conversationId, isTyping = true } = msg.data || {};
          if (!conversationId) return;
          const members = await prisma.conversationParticipant.findMany({
            where: { conversationId, companyId: user.companyId, leftAt: null },
            select: { userId: true },
          });
          if (!members.some((m) => m.userId === user.id)) return;
          emitToUsers(
            user.companyId,
            members.filter((m) => m.userId !== user.id).map((m) => m.userId),
            'chat:typing',
            { conversationId, userId: user.id, userName: user.name, isTyping }
          );
        }
      } catch {
        socket.send(JSON.stringify({ event: 'ws:error', data: { code: 'BAD_MESSAGE', message: 'Invalid WS message' } }));
      }
    });

    socket.on('close', () => {
      const set = userSockets.get(user.id);
      if (set) {
        set.delete(connEntry);
        if (set.size === 0) userSockets.delete(user.id);
      }
    });
  });
}
