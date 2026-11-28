/**
 * Tenant API Keys, Outgoing Webhooks & Safe Automation Routes (/api/v1/tenant/integrations/*)
 */

import crypto from 'crypto';
import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import {
  createTenantAuditLog,
  createTenantNotification,
  requireTenantPermission,
} from '../shared/tenant.helpers.js';

const ALLOWED_TRIGGERS = [
  'PROJECT_CREATED',
  'TASK_ASSIGNED',
  'SUPPORT_TICKET_CREATED',
  'QA_FAILED',
  'PROJECT_DELIVERED',
  'PAYMENT_FAILED',
];

const ALLOWED_ACTIONS = ['SEND_NOTIFICATION', 'TRIGGER_WEBHOOK'];

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply.code(status).send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message || fallback));
}

export function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(String(rawKey)).digest('hex');
}

export function signWebhookPayload(secret, payload) {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

export default async function tenantIntegrationRoutes(fastify) {
  // ─── API KEYS ───────────────────────────────────────────────────────────────
  fastify.get(
    '/api-keys',
    { preHandler: [fastify.authenticate, requireTenantPermission('apikeys.manage')] },
    async (req, reply) => {
      try {
        const keys = await prisma.apiKey.findMany({
          where: { companyId: req.user.companyId },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            name: true,
            keyPrefix: true,
            scopes: true,
            expiresAt: true,
            lastUsedAt: true,
            revokedAt: true,
            createdAt: true,
          },
        });
        return reply.code(200).send(successResponse({ apiKeys: keys }, 'API keys retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list API keys');
      }
    }
  );

  fastify.post(
    '/api-keys',
    { preHandler: [fastify.authenticate, requireTenantPermission('apikeys.manage')] },
    async (req, reply) => {
      try {
        const { name, scopes = ['projects.read'], expiresInDays = 90 } = req.body || {};
        if (!name || String(name).trim().length < 2) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'API key name is required'));
        }

        const rawKey = `phk_${crypto.randomBytes(24).toString('hex')}`;
        const keyPrefix = rawKey.slice(0, 12);
        const keyHash = hashApiKey(rawKey);
        const expiresAt = expiresInDays ? new Date(Date.now() + Number(expiresInDays) * 86400000) : null;

        const apiKey = await prisma.apiKey.create({
          data: {
            companyId: req.user.companyId,
            createdById: req.user.id,
            name: String(name).trim(),
            keyPrefix,
            keyHash,
            scopes,
            expiresAt,
          },
          select: { id: true, name: true, keyPrefix: true, scopes: true, expiresAt: true, createdAt: true },
        });

        await createTenantAuditLog({
          companyId: req.user.companyId,
          actorUserId: req.user.id,
          action: 'API_KEY_CREATED',
          entityType: 'ApiKey',
          entityId: apiKey.id,
          newValues: { name: apiKey.name, keyPrefix, scopes },
        });

        return reply
          .code(201)
          .send(successResponse({ apiKey, plaintextKeyOnce: rawKey }, 'API key created (store securely; shown once)'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create API key');
      }
    }
  );

  fastify.post(
    '/api-keys/:id/revoke',
    { preHandler: [fastify.authenticate, requireTenantPermission('apikeys.manage')] },
    async (req, reply) => {
      try {
        const existing = await prisma.apiKey.findFirst({
          where: { id: req.params.id, companyId: req.user.companyId, revokedAt: null },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Active API key not found'));
        const updated = await prisma.apiKey.update({
          where: { id: existing.id },
          data: { revokedAt: new Date() },
        });
        await createTenantAuditLog({
          companyId: req.user.companyId,
          actorUserId: req.user.id,
          action: 'API_KEY_REVOKED',
          entityType: 'ApiKey',
          entityId: existing.id,
        });
        return reply.code(200).send(successResponse({ apiKey: updated }, 'API key revoked'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to revoke API key');
      }
    }
  );

  // ─── OUTGOING WEBHOOKS ──────────────────────────────────────────────────────
  fastify.get(
    '/webhooks',
    { preHandler: [fastify.authenticate, requireTenantPermission('webhooks.manage')] },
    async (req, reply) => {
      try {
        const endpoints = await prisma.webhookEndpoint.findMany({
          where: { companyId: req.user.companyId },
          orderBy: { createdAt: 'desc' },
          include: {
            deliveries: { orderBy: { createdAt: 'desc' }, take: 5 },
          },
        });
        return reply.code(200).send(successResponse({ webhooks: endpoints }, 'Webhooks retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list webhooks');
      }
    }
  );

  fastify.post(
    '/webhooks',
    { preHandler: [fastify.authenticate, requireTenantPermission('webhooks.manage')] },
    async (req, reply) => {
      try {
        const { name, url, events = ['PROJECT_CREATED'] } = req.body || {};
        if (!name || !url || !/^https?:\/\//i.test(url)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Valid webhook name and HTTP(S) URL required'));
        }

        const rawSecret = `whsec_${crypto.randomBytes(20).toString('hex')}`;
        const secretHash = hashApiKey(rawSecret);
        const secretHint = `${rawSecret.slice(0, 10)}...`;

        const webhook = await prisma.webhookEndpoint.create({
          data: {
            companyId: req.user.companyId,
            createdById: req.user.id,
            name: String(name).trim(),
            url: String(url).trim(),
            events,
            secretHash,
            secretHint,
          },
        });

        return reply
          .code(201)
          .send(successResponse({ webhook, signingSecretOnce: rawSecret }, 'Webhook endpoint registered'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create webhook');
      }
    }
  );

  fastify.patch(
    '/webhooks/:id/toggle',
    { preHandler: [fastify.authenticate, requireTenantPermission('webhooks.manage')] },
    async (req, reply) => {
      try {
        const existing = await prisma.webhookEndpoint.findFirst({
          where: { id: req.params.id, companyId: req.user.companyId },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Webhook not found'));
        const updated = await prisma.webhookEndpoint.update({
          where: { id: existing.id },
          data: { isActive: !existing.isActive },
        });
        return reply.code(200).send(successResponse({ webhook: updated }, 'Webhook updated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to toggle webhook');
      }
    }
  );

  // ─── AUTOMATION RULES ───────────────────────────────────────────────────────
  fastify.get(
    '/automation',
    { preHandler: [fastify.authenticate, requireTenantPermission('automation.manage')] },
    async (req, reply) => {
      try {
        const rules = await prisma.automationRule.findMany({
          where: { companyId: req.user.companyId },
          orderBy: { createdAt: 'desc' },
          include: { executions: { orderBy: { executedAt: 'desc' }, take: 5 } },
        });
        return reply.code(200).send(successResponse({ rules }, 'Automation rules retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to load automation rules');
      }
    }
  );

  fastify.post(
    '/automation',
    { preHandler: [fastify.authenticate, requireTenantPermission('automation.manage')] },
    async (req, reply) => {
      try {
        const { name, trigger, conditions = {}, actions = [{ type: 'SEND_NOTIFICATION', title: 'Automation Alert' }] } =
          req.body || {};
        if (!name || !ALLOWED_TRIGGERS.includes(trigger)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Valid name and allowed trigger required'));
        }
        if (!Array.isArray(actions) || actions.some((a) => !ALLOWED_ACTIONS.includes(a?.type))) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Unsupported automation action type'));
        }

        const rule = await prisma.automationRule.create({
          data: {
            companyId: req.user.companyId,
            createdById: req.user.id,
            name: String(name).trim(),
            trigger,
            conditions,
            actions,
          },
        });
        return reply.code(201).send(successResponse({ rule }, 'Automation rule created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create automation rule');
      }
    }
  );

  // Safely execute an automation rule (with idempotencyKey)
  fastify.post(
    '/automation/:id/execute',
    { preHandler: [fastify.authenticate, requireTenantPermission('automation.manage')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const rule = await prisma.automationRule.findFirst({
          where: { id: req.params.id, companyId, isActive: true },
        });
        if (!rule) return reply.code(404).send(errorResponse('NOT_FOUND', 'Active automation rule not found'));

        const idempotencyKey = req.body?.idempotencyKey || `manual-${Date.now()}`;
        const existingExec = await prisma.automationExecution.findUnique({
          where: { ruleId_idempotencyKey: { ruleId: rule.id, idempotencyKey } },
        });
        if (existingExec) {
          return reply.code(200).send(successResponse({ execution: existingExec, deduplicated: true }, 'Already executed'));
        }

        const actions = Array.isArray(rule.actions) ? rule.actions : [];
        for (const action of actions) {
          if (action.type === 'SEND_NOTIFICATION') {
            await createTenantNotification({
              companyId,
              recipientId: req.user.id,
              type: 'AUTOMATION_ALERT',
              priority: 'NORMAL',
              title: action.title || `Rule: ${rule.name}`,
              message: action.message || `Triggered on ${rule.trigger}`,
              entityType: 'AutomationRule',
              entityId: rule.id,
            });
          }
        }

        const execution = await prisma.automationExecution.create({
          data: {
            companyId,
            ruleId: rule.id,
            triggerEvent: rule.trigger,
            idempotencyKey,
            status: 'SUCCESS',
            result: { actionsExecuted: actions.length },
          },
        });

        return reply.code(200).send(successResponse({ execution }, 'Automation rule executed'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to execute automation rule');
      }
    }
  );
}
