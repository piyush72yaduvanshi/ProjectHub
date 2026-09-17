# 🛠️ Phase 1: Foundation & Infrastructure Developer Guide

> **Core Infrastructure, Fastify Framework, Prisma Setup, Redis, MinIO S3, and Standard Response Envelopes.**

---

## 1. Objectives & Scope

Phase 1 establishes the rock-solid foundation for the entire backend application:
- Fastify server configuration with Pino logger.
- Prisma ORM initialization and connection pooling to PostgreSQL.
- Redis client setup for session tokens and background queue caching.
- MinIO S3 client connection with automatic bucket creation (`docs`, `assets`).
- Standardized API Response Envelope and Global Error Handler.

---

## 2. Infrastructure Flow Diagram

```mermaid
flowchart TD
    Req[Incoming Client Request] --> Fastify[Fastify Server]
    Fastify --> Helmet[Helmet Security Headers]
    Fastify --> CORS[CORS Handler]
    Fastify --> Sensible[Sensible Plugin]
    Fastify --> Swagger[Swagger / OpenAPI Docs]
    Fastify --> Health[Health Check Route /api/v1/health]
    
    Fastify --> Hook[onReady Hook]
    Hook --> DB[("PostgreSQL Database")]
    Hook --> Redis[("Redis Cache")]
    Hook --> MinIO[("MinIO S3 Buckets")]
    
    Fastify --> ErrHandler[Global Error Handler]
    ErrHandler --> StandardResp[Standard JSON Response Envelope]
```

---

## 3. Directory Structure Implementation

```text
src/
├── config/
│   ├── env.js          # Zod-validated environment variables
│   ├── prisma.js       # Prisma client instance & disconnect hooks
│   ├── redis.js        # Redis client & connection lifecycle
│   └── minio.js        # MinIO S3 client & bucket verifier
├── middleware/
│   └── errorHandler.js # Global error formatter & HTTP status mapper
├── plugins/
│   ├── auth.js         # JWT plugin registration
│   ├── cors.js         # Cross-origin policy configuration
│   ├── helmet.js       # HTTP security headers
│   ├── sensible.js     # Fastify sensible utilities
│   └── swagger.js      # OpenAPI / Swagger UI generator
├── routes/
│   └── health.js       # Subsystem health verification endpoints
└── server.js           # Server bootstrap and graceful shutdown
```

---

## 4. Standard Response Envelope Contract

Every backend endpoint in ProjectHub **must** return this unified JSON format:

### Success Envelope (HTTP 200, 201)
```json
{
  "success": true,
  "requestId": "req-98d3c9dc-42a9-4bab-bc13-d640a7e444b6",
  "message": "Resource fetched successfully",
  "data": {
    "id": "uuid",
    "name": "Acme Corp"
  }
}
```

### Error Envelope (HTTP 400, 401, 403, 404, 409, 500)
```json
{
  "success": false,
  "requestId": "req-98d3c9dc-42a9-4bab-bc13-d640a7e444b6",
  "code": "FORBIDDEN",
  "message": "You lack the required permission to perform this action",
  "details": null
}
```

---

## 5. Health Check Implementation

Create comprehensive health checks verifying database, cache, and object storage connectivity:

```javascript
// src/routes/health.js
import { prisma } from '../config/prisma.js';
import { redis } from '../config/redis.js';
import { minioClient } from '../config/minio.js';

export default async function healthRoutes(fastify) {
  fastify.get('/health', async (request, reply) => {
    return {
      success: true,
      status: 'UP',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    };
  });

  fastify.get('/health/deep', async (request, reply) => {
    const checks = {
      database: 'UNKNOWN',
      redis: 'UNKNOWN',
      minio: 'UNKNOWN'
    };

    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.database = 'UP';
    } catch (err) {
      checks.database = 'DOWN';
    }

    try {
      await redis.ping();
      checks.redis = 'UP';
    } catch (err) {
      checks.redis = 'DOWN';
    }

    try {
      await minioClient.listBuckets();
      checks.minio = 'UP';
    } catch (err) {
      checks.minio = 'DOWN';
    }

    const allUp = Object.values(checks).every(status => status === 'UP');
    return reply.code(allUp ? 200 : 503).send({
      success: allUp,
      checks
    });
  });
}
```

---

## 6. Developer Checklist & Acceptance Criteria
- [ ] `docker-compose up -d` boots PostgreSQL (port 5432), Redis (port 6379), and MinIO (port 9000).
- [ ] Fastify boots without unhandled promise rejections on `npm run dev`.
- [ ] `GET /api/v1/health/deep` returns HTTP 200 with all subsystems `UP`.
- [ ] Swagger documentation loads interactively at `http://localhost:5000/docs`.
