import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { prisma } from '../src/config/prisma.js';
import { signAdminAccessToken } from '../src/utils/jwt.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import adminAuthPlugin from '../src/plugins/adminAuth.js';
import adminCompanyRoutes from '../src/module/admin/company/company.routes.js';

const SUPER_ADMIN = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Super Admin',
  email: 'superadmin@projecthub.io',
  role: 'SUPER_ADMIN',
  isActive: true,
  lastLoginAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
};

const SUPPORT_ADMIN = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Support Admin',
  email: 'support@projecthub.io',
  role: 'SUPPORT_ADMIN',
  isActive: true,
  lastLoginAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
};

const COMPANY_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const COMPANY_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NON_EXISTENT_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const USER_ACTIVE_ID = '10000000-0000-4000-8000-000000000001';
const USER_SUSPENDED_ID = '10000000-0000-4000-8000-000000000002';
const USER_INACTIVE_ID = '10000000-0000-4000-8000-000000000003';
const USER_INVITED_ID = '10000000-0000-4000-8000-000000000004';
const USER_DELETED_ID = '10000000-0000-4000-8000-000000000005';
const USER_B_ID = '20000000-0000-4000-8000-000000000001';

function createSeededStore() {
  const now = new Date('2026-11-28T10:00:00.000Z');
  const companies = [
    { id: COMPANY_A_ID, name: 'Alpha Corp', slug: 'alpha-corp', status: 'ACTIVE', deletedAt: null },
    { id: COMPANY_B_ID, name: 'Beta Corp', slug: 'beta-corp', status: 'ACTIVE', deletedAt: null },
  ];

  const makeUser = (id, companyId, name, status) => ({
    id,
    companyId,
    name,
    email: `${name.toLowerCase().replace(/\s+/g, '')}@example.com`,
    phone: '+91 9876543210',
    passwordHash: '$2b$10$SECRET_HASH',
    mustChangePassword: false,
    avatarUrl: null,
    status,
    scope: 'TENANT',
    emailVerifiedAt: now,
    lastLoginAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    company: { id: companyId, name: 'Alpha Corp', slug: 'alpha-corp', status: 'ACTIVE' },
    manager: null,
    memberships: [],
    teamMemberships: [],
    projectMemberships: [],
    _count: { projectMemberships: 0 },
  });

  const users = [
    makeUser(USER_ACTIVE_ID, COMPANY_A_ID, 'Active User', 'ACTIVE'),
    makeUser(USER_SUSPENDED_ID, COMPANY_A_ID, 'Suspended User', 'SUSPENDED'),
    makeUser(USER_INACTIVE_ID, COMPANY_A_ID, 'Inactive User', 'INACTIVE'),
    makeUser(USER_INVITED_ID, COMPANY_A_ID, 'Invited User', 'INVITED'),
    makeUser(USER_DELETED_ID, COMPANY_A_ID, 'Deleted User', 'DELETED'),
    makeUser(USER_B_ID, COMPANY_B_ID, 'Beta User', 'ACTIVE'),
  ];

  const sessions = [
    { id: 'sess-1', userId: USER_ACTIVE_ID, revokedAt: null },
    { id: 'sess-2', userId: USER_ACTIVE_ID, revokedAt: now },
  ];

  const userSessions = [
    { id: 'usess-1', userId: USER_ACTIVE_ID, companyId: COMPANY_A_ID, revokedAt: null },
  ];

  const auditLogs = [];

  const mockTx = {
    company: {
      findFirst: async ({ where }) => {
        return (
          companies.find(
            (c) =>
              c.id === where.id &&
              (where.deletedAt === null ? c.deletedAt === null : true)
          ) || null
        );
      },
    },
    user: {
      findFirst: async ({ where }) => {
        const u = users.find(
          (item) =>
            item.id === where.id &&
            item.companyId === where.companyId &&
            (where.deletedAt === null ? item.deletedAt === null : true)
        );
        if (!u) return null;
        const { passwordHash, mustChangePassword, ...safe } = u;
        return safe;
      },
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (let i = 0; i < users.length; i++) {
          const u = users[i];
          if (u.id !== where.id) continue;
          if (where.companyId && u.companyId !== where.companyId) continue;
          if (where.deletedAt === null && u.deletedAt !== null) continue;
          if (where.status && u.status !== where.status) continue;
          users[i] = { ...u, ...data, updatedAt: new Date() };
          count++;
        }
        return { count };
      },
    },
    session: {
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (let i = 0; i < sessions.length; i++) {
          if (sessions[i].userId === where.userId && sessions[i].revokedAt === null) {
            sessions[i] = { ...sessions[i], ...data };
            count++;
          }
        }
        return { count };
      },
    },
    userSession: {
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (let i = 0; i < userSessions.length; i++) {
          if (
            userSessions[i].userId === where.userId &&
            userSessions[i].companyId === where.companyId &&
            userSessions[i].revokedAt === null
          ) {
            userSessions[i] = { ...userSessions[i], ...data };
            count++;
          }
        }
        return { count };
      },
    },
    platformAuditLog: {
      create: async ({ data }) => {
        const log = {
          id: `audit-${auditLogs.length + 1}`,
          ...data,
          createdAt: new Date(),
        };
        auditLogs.push(log);
        return log;
      },
    },
  };

  return { companies, users, sessions, userSessions, auditLogs, mockTx };
}

async function buildTestApp(store) {
  prisma.platformAdmin.findUnique = async ({ where }) => {
    if (where.id === SUPER_ADMIN.id) return SUPER_ADMIN;
    if (where.id === SUPPORT_ADMIN.id) return SUPPORT_ADMIN;
    return null;
  };
  prisma.$transaction = async (fn) => fn(store.mockTx);

  const fastify = Fastify({ logger: false });
  fastify.setErrorHandler(errorHandler);
  await fastify.register(adminAuthPlugin);
  await fastify.register(adminCompanyRoutes, { prefix: '/api/v1/admin/companies' });
  await fastify.ready();
  return fastify;
}

describe('Super Admin Company User Account Management API (PATCH /api/v1/admin/companies/:companyId/users/:userId/status)', () => {
  let store;
  let app;
  let superAdminToken;
  let supportAdminToken;

  beforeEach(async () => {
    store = createSeededStore();
    app = await buildTestApp(store);
    superAdminToken = signAdminAccessToken({
      adminId: SUPER_ADMIN.id,
      email: SUPER_ADMIN.email,
      role: SUPER_ADMIN.role,
    });
    supportAdminToken = signAdminAccessToken({
      adminId: SUPPORT_ADMIN.id,
      email: SUPPORT_ADMIN.email,
      role: SUPPORT_ADMIN.role,
    });
  });

  it('1. suspends an ACTIVE user, revokes active sessions, and records USER_SUSPENDED audit log', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_ACTIVE_ID}/status`,
      headers: {
        authorization: `Bearer ${superAdminToken}`,
        'user-agent': 'ProjectHub-Test/1.0',
      },
      payload: {
        status: 'SUSPENDED',
        reason: 'Policy violation',
      },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.user.status, 'SUSPENDED');

    // Verify all active sessions were revoked
    assert.ok(store.sessions.every((s) => s.revokedAt !== null));
    assert.ok(store.userSessions.every((s) => s.revokedAt !== null));

    assert.equal(store.auditLogs.length, 1);
    assert.equal(store.auditLogs[0].action, 'USER_SUSPENDED');
    assert.equal(store.auditLogs[0].entityType, 'User');
    assert.equal(store.auditLogs[0].entityId, USER_ACTIVE_ID);
    assert.deepEqual(store.auditLogs[0].oldValues, { status: 'ACTIVE' });
    assert.deepEqual(store.auditLogs[0].newValues, {
      status: 'SUSPENDED',
      reason: 'Policy violation',
      revokedSessionsCount: 2,
    });
  });

  it('2. reactivates a SUSPENDED user and an INACTIVE user and records USER_REACTIVATED', async () => {
    const res1 = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_SUSPENDED_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'ACTIVE', reason: 'Cleared' },
    });
    assert.equal(res1.statusCode, 200);
    assert.equal(res1.json().data.user.status, 'ACTIVE');
    assert.equal(store.auditLogs[0].action, 'USER_REACTIVATED');

    const res2 = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_INACTIVE_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'ACTIVE' },
    });
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.json().data.user.status, 'ACTIVE');
    assert.equal(store.auditLogs[1].action, 'USER_REACTIVATED');
  });

  it('3. deactivates an ACTIVE user and records USER_DEACTIVATED', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_ACTIVE_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'INACTIVE', reason: 'Employee left' },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.json().data.user.status, 'INACTIVE');
    assert.equal(store.auditLogs[0].action, 'USER_DEACTIVATED');
    assert.ok(store.sessions.every((s) => s.revokedAt !== null));
  });

  it('4. rejects unsupported transitions (INVITED, DELETED) with 400 INVALID_STATUS_TRANSITION', async () => {
    const inv = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_INVITED_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'SUSPENDED' },
    });
    assert.equal(inv.statusCode, 400);
    assert.equal(inv.json().code, 'INVALID_STATUS_TRANSITION');

    const del = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_DELETED_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'ACTIVE' },
    });
    assert.equal(del.statusCode, 400);
    assert.equal(del.json().code, 'INVALID_STATUS_TRANSITION');
    assert.equal(store.auditLogs.length, 0);
  });

  it('5. returns 400 for invalid UUIDs and invalid status values', async () => {
    const badCompany = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/bad-id/users/${USER_ACTIVE_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'SUSPENDED' },
    });
    assert.equal(badCompany.statusCode, 400);
    assert.equal(badCompany.json().code, 'INVALID_COMPANY_ID');

    const badUser = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/bad-user/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'SUSPENDED' },
    });
    assert.equal(badUser.statusCode, 400);
    assert.equal(badUser.json().code, 'INVALID_USER_ID');

    const badStatus = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_ACTIVE_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'BOGUS' },
    });
    assert.equal(badStatus.statusCode, 400);
  });

  it('6. returns 404 for nonexistent company, nonexistent user, and cross-tenant user', async () => {
    const noCompany = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${NON_EXISTENT_ID}/users/${USER_ACTIVE_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'SUSPENDED' },
    });
    assert.equal(noCompany.statusCode, 404);
    assert.equal(noCompany.json().code, 'COMPANY_NOT_FOUND');

    const noUser = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${NON_EXISTENT_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'SUSPENDED' },
    });
    assert.equal(noUser.statusCode, 404);
    assert.equal(noUser.json().code, 'USER_NOT_FOUND');

    const crossTenant = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_B_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'SUSPENDED' },
    });
    assert.equal(crossTenant.statusCode, 404);
    assert.equal(crossTenant.json().code, 'USER_NOT_FOUND');
  });

  it('7. returns 409 for duplicate status update or concurrent modification', async () => {
    const dup = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_ACTIVE_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'ACTIVE' },
    });
    assert.equal(dup.statusCode, 409);
    assert.equal(dup.json().code, 'STATUS_CONFLICT');

    // Simulate concurrent modification during updateMany
    const origUpdateMany = store.mockTx.user.updateMany;
    store.mockTx.user.updateMany = async () => ({ count: 0 });
    const concurrent = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_ACTIVE_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'SUSPENDED' },
    });
    store.mockTx.user.updateMany = origUpdateMany;
    assert.equal(concurrent.statusCode, 409);
    assert.equal(concurrent.json().code, 'STATUS_CONFLICT');
  });

  it('8. enforces authentication (401) and SUPER_ADMIN authorization (403)', async () => {
    const unauth = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_ACTIVE_ID}/status`,
      payload: { status: 'SUSPENDED' },
    });
    assert.equal(unauth.statusCode, 401);

    const forbidden = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_ACTIVE_ID}/status`,
      headers: { authorization: `Bearer ${supportAdminToken}` },
      payload: { status: 'SUSPENDED' },
    });
    assert.equal(forbidden.statusCode, 403);
    assert.equal(forbidden.json().code, 'FORBIDDEN');
  });
});
