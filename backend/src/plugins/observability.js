/**
 * Observability, Metrics & Distributed Fixed-Window Rate Limiting Plugin
 */

import fp from 'fastify-plugin';
import { createHash } from 'node:crypto';
import { redis } from '../config/redis.js';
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

// Atomic INCR + TTL, shared by every production API instance. No raw client IP stored.
export async function distributedRateLimit(client,key,max){
 const digest=createHash('sha256').update(key).digest('hex');
 const count=await client.eval("local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return n",1,'projecthub:ratelimit:v1:'+digest,String(WINDOW_MS));
 return Number(count)<=max;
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

    let allowed;
    try{allowed=env.NODE_ENV==='production'?await distributedRateLimit(redis,key,max):checkRateLimit(key,max)}
    catch{return reply.code(503).header('Retry-After','5').send({success:false,code:'RATE_LIMIT_UNAVAILABLE',message:'Service temporarily unavailable'});}
    if (!allowed) {
      metrics.rateLimitedCount += 1;
      return reply.code(429).header('Retry-After','60').send({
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
