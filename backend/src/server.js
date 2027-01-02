import leaveRoutes from './module/tenant/workspace/leave.routes.js';
import {createDesignReceiver,createDesignActivity} from './module/tenant/integrations/design-feed.routes.js';
import {createQaRunnerReceiver} from './module/tenant/integrations/qa-runner.routes.js';
import qualityLearningRoutes from './module/tenant/workspace/quality-learning.routes.js';
import taskRuleRoutes from './module/tenant/workspace/task-rules.js';
import capacityRoutes from './module/tenant/workspace/capacity.routes.js';
import clientDeliveryRoutes from './module/tenant/workspace/client-delivery.routes.js';
import tenantAdvancedRoutes from './module/tenant/workspace/advanced.routes.js';
import {createGitHubReceiver,createGitHubActivity} from './module/tenant/integrations/github.routes.js';
import tenantWorkLogRoutes from './module/tenant/workspace/worklogs.routes.js';
import Fastify from 'fastify';
import { env } from './config/env.js';
import { connectDatabase, prisma } from './config/prisma.js';
import { ensureBuckets } from './config/minio.js';
import { connectRedis, redis } from './config/redis.js';
import { errorHandler } from './middleware/errorHandler.js';

// Plugins
import helmetPlugin from './plugins/helmet.js';
import corsPlugin from './plugins/cors.js';
import sensiblePlugin from './plugins/sensible.js';
import swaggerPlugin from './plugins/swagger.js';
import authPlugin from './plugins/auth.js';
import adminAuthPlugin from './plugins/adminAuth.js';
import observabilityPlugin from './plugins/observability.js';

// Routes
import healthRoutes from './routes/health.js';
import tenantAuthRoutes from './module/tenant/auth/auth.routes.js';
import tenantInvitationRoutes, {
  publicInvitationRoutes,
} from './module/tenant/invitations/invitations.routes.js';
import tenantUserRoutes from './module/tenant/users/users.routes.js';
import tenantRoleRoutes from './module/tenant/roles/roles.routes.js';
import tenantTeamRoutes from './module/tenant/teams/teams.routes.js';
import {
  tenantSessionRoutes,
  tenantNotificationRoutes,
} from './module/tenant/sessions/sessions.routes.js';
import tenantBillingRoutes from './module/tenant/billing/billing.routes.js';
import tenantFinanceRoutes from './module/tenant/finance/finance.routes.js';
import tenantDeliveryRoutes from './module/tenant/workspace/delivery.routes.js';
import tenantWorkspaceRoutes from './module/tenant/workspace/workspace.routes.js';
import tenantRagRoutes from './module/tenant/ai/rag.routes.js';
import tenantCopilotRoutes from './module/tenant/ai/copilot.routes.js';
import tenantProjectRoutes from './module/tenant/projects/projects.routes.js';
import { tenantClientRoutes, tenantIntakeRoutes } from './module/tenant/intake/intake.routes.js';
import tenantQuotationRoutes from './module/tenant/quotations/quotations.routes.js';
import tenantDesignRoutes from './module/tenant/design/design.routes.js';
import tenantLifecycleRoutes from './module/tenant/lifecycle/lifecycle.routes.js';
import tenantExecutionRoutes from './module/tenant/execution/execution.routes.js';
import tenantQaRoutes from './module/tenant/qa/qa.routes.js';
import tenantFileRoutes from './module/tenant/files/files.routes.js';
import { ensurePhase4Permissions } from './module/tenant/shared/permissions.seed.js';
import tenantChatRoutes from './module/tenant/chat/chat.routes.js';
import tenantSupportRoutes from './module/tenant/support/support.routes.js';
import tenantCalendarRoutes from './module/tenant/calendar/calendar.routes.js';
import tenantIntegrationRoutes from './module/tenant/integrations/integrations.routes.js';
import customerPortalRoutes from './module/customer/customer.routes.js';
import platformOpsExtendedRoutes from './module/admin/operations/platformOps.routes.js';
import adminAnalyticsRoutes from './module/admin/analytics/analytics.routes.js';
import tenantAnalyticsRoutes from './module/tenant/analytics/analytics.routes.js';
import { registerWsPlugin } from './module/realtime/wsHub.js';
import webhookRoutes from './module/billing/webhook.routes.js';
import { startBillingJobScheduler } from './jobs/billingJobs.js';
import adminAuthRoutes from './module/admin/auth/auth.routes.js';
import adminDashboardRoutes from './module/admin/dashboard/dashboard.routes.js';
import adminCompanyRoutes from './module/admin/company/company.routes.js';
import adminAdminsRoutes from './module/admin/admins/admins.routes.js';
import adminUsersRoutes from './module/admin/users/users.routes.js';
import adminPlansRoutes from './module/admin/plans/plans.routes.js';
import adminSubscriptionsRoutes from './module/admin/subscriptions/subscriptions.routes.js';
import adminBillingRoutes from './module/admin/billing/billing.routes.js';
import adminUsageRoutes from './module/admin/usage/usage.routes.js';
import adminProjectsRoutes from './module/admin/projects/projects.routes.js';
import adminAuditRoutes from './module/admin/audit/audit.routes.js';
import adminSettingsRoutes from './module/admin/settings/settings.routes.js';
import adminOperationsRoutes from './module/admin/operations/operations.routes.js';
import { publicSiteRoutes, adminSiteRoutes } from './module/site/siteConfig.routes.js';
import adminSupportRoutes from './module/admin/support/support.routes.js';

// ─── Fastify Instance with Pino Logger ──────────────────────────────────────
const fastify = Fastify({
  trustProxy:env.TRUST_PROXY_HOPS||false,
  bodyLimit: 16 * 1024 * 1024, // 16MB cap for JSON/base64 uploads
  logger: {
    level: env.NODE_ENV === 'production' ? 'info' : 'debug',
    // Never log URL-supplied credentials from rejected legacy WS clients.
    serializers: { req(req) { return { method:req.method, url:(req.url||'').split('?')[0], remoteAddress:req.ip }; } },
    transport: env.NODE_ENV === 'development'
      ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
      : undefined,
  },
});

// ─── Global Error & 404 Handler ─────────────────────────────────────────────
fastify.setErrorHandler(errorHandler);
fastify.setNotFoundHandler((request, reply) => {
  reply.code(404).send({
    success: false,
    code: 'NOT_FOUND',
    message: `Route ${request.method} ${request.url} not found`,
  });
});

// ─── Register Plugins (Order matters!) ──────────────────────────────────────
await fastify.register(helmetPlugin);
await fastify.register(corsPlugin);
await fastify.register(sensiblePlugin);
await fastify.register(swaggerPlugin);
await fastify.register(authPlugin);
await fastify.register(adminAuthPlugin);
await fastify.register(observabilityPlugin);
await registerWsPlugin(fastify);

// ─── Register Base Routes ───────────────────────────────────────────────────
await fastify.register(healthRoutes, { prefix: '/api/v1' });

// ─── Register Tenant Routes ─────────────────────────────────────────────────
await fastify.register(tenantAuthRoutes, { prefix: '/api/v1/auth' });
await fastify.register(publicInvitationRoutes, { prefix: '/api/v1/invitations' });
await fastify.register(tenantInvitationRoutes, { prefix: '/api/v1/tenant/invitations' });
await fastify.register(tenantUserRoutes, { prefix: '/api/v1/tenant/users' });
await fastify.register(tenantRoleRoutes, { prefix: '/api/v1/tenant/roles' });
await fastify.register(tenantTeamRoutes, { prefix: '/api/v1/tenant/teams' });
await fastify.register(tenantSessionRoutes, { prefix: '/api/v1/tenant/sessions' });
await fastify.register(tenantNotificationRoutes, { prefix: '/api/v1/tenant/notifications' });
await fastify.register(tenantBillingRoutes, { prefix: '/api/v1/tenant/billing' });
await fastify.register(tenantFinanceRoutes,{prefix:'/api/v1/tenant/finance'});
await fastify.register(tenantDeliveryRoutes, { prefix: '/api/v1/tenant/workspaces' });
await fastify.register(tenantWorkLogRoutes,{prefix:'/api/v1/tenant/workspaces'});
await fastify.register(leaveRoutes,{prefix:'/api/v1/tenant/workspaces'});
await fastify.register(capacityRoutes,{prefix:'/api/v1/tenant/workspaces'});
await fastify.register(taskRuleRoutes,{prefix:'/api/v1/tenant/workspaces'});
await fastify.register(clientDeliveryRoutes,{prefix:'/api/v1/tenant/workspaces'});
await fastify.register(qualityLearningRoutes,{prefix:'/api/v1/tenant/workspaces'});
await fastify.register(tenantAdvancedRoutes,{prefix:'/api/v1/tenant/workspaces'});
await fastify.register(createDesignActivity(),{prefix:'/api/v1/tenant/workspaces'});
await fastify.register(createDesignReceiver(),{prefix:'/api/v1/webhooks/design'});
await fastify.register(createGitHubActivity(),{prefix:'/api/v1/tenant/workspaces'});
await fastify.register(createGitHubReceiver(),{prefix:'/api/v1/webhooks/github'});
await fastify.register(createQaRunnerReceiver(),{prefix:'/api/v1/webhooks/qa-runner'});
await fastify.register(tenantWorkspaceRoutes, { prefix: '/api/v1/tenant/workspaces' });
await fastify.register(tenantRagRoutes, { prefix: '/api/v1/tenant/workspaces' });
await fastify.register(tenantCopilotRoutes, { prefix: '/api/v1/tenant/ai' });
await fastify.register(tenantProjectRoutes, { prefix: '/api/v1/tenant/projects' });
await fastify.register(tenantClientRoutes, { prefix: '/api/v1/tenant/clients' });
await fastify.register(tenantIntakeRoutes, { prefix: '/api/v1/tenant/intake' });
await fastify.register(tenantQuotationRoutes, { prefix: '/api/v1/tenant/quotations' });
await fastify.register(tenantDesignRoutes, { prefix: '/api/v1/tenant' });
await fastify.register(tenantLifecycleRoutes, { prefix: '/api/v1/tenant' });
await fastify.register(tenantExecutionRoutes, { prefix: '/api/v1/tenant' });
await fastify.register(tenantQaRoutes, { prefix: '/api/v1/tenant' });
await fastify.register(tenantFileRoutes, { prefix: '/api/v1/tenant/files' });
await fastify.register(tenantChatRoutes, { prefix: '/api/v1/tenant/chat' });
await fastify.register(tenantSupportRoutes, { prefix: '/api/v1/tenant/support' });
await fastify.register(tenantCalendarRoutes, { prefix: '/api/v1/tenant/calendar' });
await fastify.register(tenantIntegrationRoutes, { prefix: '/api/v1/tenant/integrations' });
await fastify.register(tenantAnalyticsRoutes, { prefix: '/api/v1/tenant/analytics' });
await fastify.register(customerPortalRoutes, { prefix: '/api/v1/customer' });
await fastify.register(webhookRoutes, { prefix: '/api/v1/webhooks' });

// ─── Register Admin Routes ──────────────────────────────────────────────────
await fastify.register(adminAuthRoutes, { prefix: '/api/v1/admin/auth' });
await fastify.register(adminDashboardRoutes, { prefix: '/api/v1/admin/dashboard' });
await fastify.register(adminCompanyRoutes, { prefix: '/api/v1/admin/companies' });
await fastify.register(adminAdminsRoutes, { prefix: '/api/v1/admin/admins' });
await fastify.register(adminUsersRoutes, { prefix: '/api/v1/admin/users' });
await fastify.register(adminPlansRoutes, { prefix: '/api/v1/admin/plans' });
await fastify.register(adminSubscriptionsRoutes, { prefix: '/api/v1/admin/subscriptions' });
await fastify.register(adminBillingRoutes, { prefix: '/api/v1/admin/billing' });
await fastify.register(adminUsageRoutes, { prefix: '/api/v1/admin/usage' });
await fastify.register(adminProjectsRoutes, { prefix: '/api/v1/admin/projects' });
await fastify.register(adminAuditRoutes, { prefix: '/api/v1/admin/audit' });
await fastify.register(adminSettingsRoutes, { prefix: '/api/v1/admin/settings' });
await fastify.register(adminOperationsRoutes, { prefix: '/api/v1/admin/operations' });
await fastify.register(platformOpsExtendedRoutes, { prefix: '/api/v1/admin/operations' });
await fastify.register(adminAnalyticsRoutes, { prefix: '/api/v1/admin/analytics' });
await fastify.register(publicSiteRoutes, { prefix: '/api/v1/public' });
await fastify.register(adminSiteRoutes, { prefix: '/api/v1/admin/site-config' });
await fastify.register(adminSupportRoutes, { prefix: '/api/v1/admin/support' });

// ─── Startup Hook: Connect Infrastructure ───────────────────────────────────
fastify.addHook('onReady', async () => {
  try {
    await connectDatabase();
    fastify.log.info('✅ PostgreSQL connected successfully');

    await ensureBuckets();
    fastify.log.info('✅ MinIO Storage buckets verified & ready');

    const redisConnected=await connectRedis();
    if(!redisConnected && env.NODE_ENV==='production')throw Error('Required Redis connection unavailable');
    if(redisConnected)fastify.log.info('✅ Redis connected');

    await ensurePhase4Permissions();
    startBillingJobScheduler();
  } catch (err) {
    fastify.log.error(err, '❌ Infrastructure connection error on boot');
    if(env.NODE_ENV==='production')throw err;
  }
});

// ─── Graceful Shutdown ──────────────────────────────────────────────────────
const gracefulShutdown = async (signal) => {
  fastify.log.info(`Received ${signal}. Shutting down gracefully...`);
  await fastify.close();
  await prisma.$disconnect();
  redis.disconnect();
  process.exit(0);
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// ─── Start Server ───────────────────────────────────────────────────────────
try {
  await fastify.listen({ port: env.PORT, host: env.HOST });
  fastify.log.info(`🚀 ProjectHub API is running at: http://${env.HOST}:${env.PORT}`);
  fastify.log.info(`📚 Swagger Documentation at: http://localhost:${env.PORT}/docs`);
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}