/**
 * Observability, Metrics & Sliding-Window Rate Limiting Plugin
 */

import fp from 'fastify-plugin';
import { env } from '../config/env.js';

const metrics = {
  totalRequests: 0,
  error5xxCount: 0,
  authFailures: 0,
  rateLimitedCount: 0,
  totalDurationMs: 0,
};

const buckets = new Map();
const WINDOW_MS = 60 * 1000;

export function getApiMetrics() {
  return {
    ...metrics,
    avgResponseTimeMs:
      metrics.totalRequests > 0
        ? Number((metrics.totalDurationMs / metrics.totalRequests).toFixed(2))
        : 0,
  };
}

function checkRateLimit(key, max) {
  const now = Date.now();
  let entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, entry);
  }
  entry.count += 1;
  if (buckets.size > 10000) {
    for (const [k, v] of buckets.entries()) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }
  return entry.count <= max;
}

export default fp(async (fastify) => {
  fastify.addHook('onRequest', async (request, reply) => {
    request.startTimeMs = performance.now();
    const url = request.url || '';
    if (url.startsWith('/api/v1/health') || url.startsWith('/api/v1/webhooks')) {
      return;
    }

    const isAuthRoute =
      url.startsWith('/api/v1/auth') ||
      url.startsWith('/api/v1/admin/auth') ||
      url.startsWith('/api/v1/customer/login') ||
      url.startsWith('/api/v1/customer/activate');

    const max = isAuthRoute ? env.RATE_LIMIT_AUTH_MAX : env.RATE_LIMIT_MAX;
    const key = `${isAuthRoute ? 'auth' : 'api'}:${request.ip}`;

    if (!checkRateLimit(key, max)) {
      metrics.rateLimitedCount += 1;
      return reply.code(429).send({
        success: false,
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Please try again shortly.',
      });
    }
  });

  fastify.addHook('onResponse', async (request, reply) => {
    metrics.totalRequests += 1;
    if (request.startTimeMs) {
      metrics.totalDurationMs += performance.now() - request.startTimeMs;
    }
    if (reply.statusCode >= 500) metrics.error5xxCount += 1;
    if (reply.statusCode === 401 || reply.statusCode === 403) metrics.authFailures += 1;
  });
});
