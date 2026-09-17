# 🔐 Phase 2: Auth & Multi-Tenancy Developer Guide

> **Tenant Isolation, JWT Access & Refresh Token Rotation, User Sessions, Password Resets, and Security Audits.**

---

## 1. Objectives & Scope

Phase 2 builds the core identity and security layer:
- Dual-scope authentication: `PLATFORM` (Super-admin) and `TENANT` (Company employees).
- Strict multi-tenancy: Automatic tenant context resolution via JWT payload.
- State-of-the-art token security: 15-minute access JWTs with rotating refresh tokens stored in `user_sessions`.
- Security audit events: Automated tracking of login successes, failures, password resets, and session revocations in `security_events`.

---

## 2. Authentication & Session Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor User as Employee
    participant FE as React Web App
    participant API as Fastify API
    participant DB as PostgreSQL
    participant Redis as Redis Cache

    User->>FE: Enter Email & Password
    FE->>API: POST /api/v1/auth/login
    API->>DB: Query User by Email
    API->>API: Verify Bcrypt Hash
    alt Password Invalid
        API->>DB: Log SECURITY_EVENT (LOGIN_FAILED)
        API-->>FE: HTTP 401 (Invalid Credentials)
    else Password Valid
        API->>DB: Generate Refresh Token Hash
        API->>DB: Insert UserSession (expiresAt: 30 days)
        API->>Redis: Cache Session ID
        API->>DB: Log SECURITY_EVENT (LOGIN_SUCCESS)
        API-->>FE: HTTP 200 { accessToken, refreshToken, user }
    end

    Note over FE,API: Subsequent Protected API Request
    FE->>API: GET /api/v1/projects (Authorization: Bearer <accessToken>)
    API->>API: Verify JWT Signature & Expiry
    API->>Redis: Check Session Status
    API->>API: Inject request.user & request.companyId
    API-->>FE: Return Authorized Data
```

---

## 3. Fastify Authentication Pre-Handler Hook

Implement the universal authentication pre-handler ensuring every protected route automatically resolves `request.user` and `request.companyId`:

```javascript
// src/middleware/authenticate.js
import { prisma } from '../config/prisma.js';
import { redis } from '../config/redis.js';

export async function authenticate(request, reply) {
  try {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Missing or malformed Authorization header'
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = await request.jwtVerify(); // Fastify JWT verification

    // Verify session validity in Redis / DB
    const isRevoked = await redis.get(`revoked_session:${decoded.sessionId}`);
    if (isRevoked) {
      return reply.code(401).send({
        success: false,
        code: 'SESSION_REVOKED',
        message: 'Session has been revoked or expired'
      });
    }

    // Attach verified user and companyId to request context
    request.user = {
      id: decoded.userId,
      companyId: decoded.companyId,
      email: decoded.email,
      scope: decoded.scope,
      sessionId: decoded.sessionId
    };
    request.companyId = decoded.companyId;
  } catch (err) {
    return reply.code(401).send({
      success: false,
      code: 'INVALID_TOKEN',
      message: 'Access token is invalid or expired'
    });
  }
}
```

---

## 4. Login & Refresh Token Rotation Service

```javascript
// src/services/auth/auth.service.js
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma.js';

export async function loginUser({ email, password, ipAddress, userAgent, fastify }) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { company: true }
  });

  if (!user || user.deletedAt || user.status !== 'ACTIVE') {
    throw new Error('Invalid email or account is inactive');
  }

  const isValidPassword = await bcrypt.compare(password, user.passwordHash);
  if (!isValidPassword) {
    await prisma.securityEvent.create({
      data: {
        companyId: user.companyId,
        userId: user.id,
        type: 'LOGIN_FAILED',
        ipAddress,
        userAgent
      }
    });
    throw new Error('Invalid email or password');
  }

  // Generate Refresh Token & Store in user_sessions
  const rawRefreshToken = crypto.randomBytes(40).toString('hex');
  const refreshTokenHash = crypto.createHash('sha256').update(rawRefreshToken).digest('hex');

  const session = await prisma.userSession.create({
    data: {
      userId: user.id,
      companyId: user.companyId,
      refreshTokenHash,
      ipAddress,
      userAgent,
      expiresAt: new Date(Date.now() + 30 * 86400000) // 30 days
    }
  });

  // Generate 15m Short-Lived Access JWT
  const accessToken = fastify.jwt.sign({
    userId: user.id,
    companyId: user.companyId,
    email: user.email,
    scope: user.scope,
    sessionId: session.id
  }, { expiresIn: '15m' });

  // Log Successful Login
  await prisma.securityEvent.create({
    data: {
      companyId: user.companyId,
      userId: user.id,
      type: 'LOGIN_SUCCESS',
      ipAddress,
      userAgent
    }
  });

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      company: { id: user.company.id, name: user.company.name }
    }
  };
}
```

---

## 5. Security & Edge Cases Checklist
- [ ] Passwords hashed with salt factor >= 12.
- [ ] All database queries filter strictly by `companyId: request.companyId`.
- [ ] User logout marks `user_sessions.revokedAt` and sets a Redis blacklist key.
- [ ] Excessive failed attempts (5+ in 15m) trigger `ACCOUNT_LOCKED` security event.
