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

const PENDING_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACTIVE_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SUSPENDED_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const TRIAL_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const CANCELLED_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const NON_EXISTENT_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

function createSeededStore() {
  const now = new Date('2026-11-28T10:00:00.000Z');
  const makeCompany = (id, name, status) => ({
    id,
    name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    legalName: null,
    email: `${name.toLowerCase().replace(/\s+/g, '')}@example.com`,
    phone: '+91 9876543210',
    website: null,
    address: null,
    city: null,
    state: null,
    country: null,
    pincode: null,
    status,
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    logoUrl: null,
    onboardingCompleted: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  const companies = [
    makeCompany(PENDING_ID, 'Pending Co', 'PENDING'),
    makeCompany(ACTIVE_ID, 'Active Co', 'ACTIVE'),
    makeCompany(SUSPENDED_ID, 'Suspended Co', 'SUSPENDED'),
    makeCompany(TRIAL_ID, 'Trial Co', 'TRIAL'),
    makeCompany(CANCELLED_ID, 'Cancelled Co', 'CANCELLED'),
  ];
  const auditLogs = [];

  const mockTx = {
    company: {
      findFirst: async ({ where }) => {
        return (
          companies.find((c) => {
            if (where?.deletedAt === null && c.deletedAt !== null) return false;
            if (typeof where?.id === 'string' && c.id !== where.id) return false;
            return true;
          }) || null
        );
      },
      findUnique: async ({ where }) => {
        return companies.find((c) => c.id === where.id) || null;
      },
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (let i = 0; i < companies.length; i++) {
          const c = companies[i];
          if (c.id !== where.id) continue;
          if (where.deletedAt === null && c.deletedAt !== null) continue;
          if (where.status && c.status !== where.status) continue;
          companies[i] = { ...c, ...data, updatedAt: new Date() };
          count++;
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

  return { companies, auditLogs, mockTx };
}

async function buildTestApp(store) {
  prisma.platformAdmin.findUnique = async ({ where }) => {
    if (where.id === SUPER_ADMIN.id) return SUPER_ADMIN;
    if (where.id === SUPPORT_ADMIN.id) return SUPPORT_ADMIN;
    return null;
  };
  prisma.$transaction = async (fn) => fn(store.mockTx);
  prisma.company.findFirst = store.mockTx.company.findFirst;
  prisma.company.findUnique = store.mockTx.company.findUnique;

  const fastify = Fastify({ logger: false });
  fastify.setErrorHandler(errorHandler);
  await fastify.register(adminAuthPlugin);
  await fastify.register(adminCompanyRoutes, { prefix: '/api/v1/admin/companies' });
  await fastify.ready();
  return fastify;
}

describe('Super Admin Company Status Management API (PATCH /api/v1/admin/companies/:companyId/status)', () => {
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

  it('1. activates a PENDING company and a TRIAL company and records COMPANY_ACTIVATED audit logs', async () => {
    const res1 = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${PENDING_ID}/status`,
      headers: {
        authorization: `Bearer ${superAdminToken}`,
        'user-agent': 'ProjectHub-Test/1.0',
      },
      payload: {
        status: 'ACTIVE',
        reason: 'Onboarding verified',
      },
    });

    assert.equal(res1.statusCode, 200);
    assert.equal(res1.json().success, true);
    assert.equal(res1.json().data.company.status, 'ACTIVE');
    assert.equal(store.auditLogs[0].action, 'COMPANY_ACTIVATED');
    assert.deepEqual(store.auditLogs[0].oldValues, { status: 'PENDING' });
    assert.deepEqual(store.auditLogs[0].newValues, {
      status: 'ACTIVE',
      reason: 'Onboarding verified',
    });

    const res2 = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${TRIAL_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'ACTIVE' },
    });
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.json().data.company.status, 'ACTIVE');
    assert.equal(store.auditLogs[1].action, 'COMPANY_ACTIVATED');
    assert.deepEqual(store.auditLogs[1].oldValues, { status: 'TRIAL' });
  });

  it('2. suspends an ACTIVE company and records COMPANY_SUSPENDED audit log', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${ACTIVE_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        status: 'SUSPENDED',
        reason: 'Non-payment of invoice',
      },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.json().data.company.status, 'SUSPENDED');
    assert.equal(store.auditLogs[0].action, 'COMPANY_SUSPENDED');
    assert.deepEqual(store.auditLogs[0].oldValues, { status: 'ACTIVE' });
    assert.deepEqual(store.auditLogs[0].newValues, {
      status: 'SUSPENDED',
      reason: 'Non-payment of invoice',
    });
  });

  it('3. reactivates a SUSPENDED company and records COMPANY_REACTIVATED audit log', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${SUSPENDED_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        status: 'ACTIVE',
        reason: 'Invoice settled',
      },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.json().data.company.status, 'ACTIVE');
    assert.equal(store.auditLogs[0].action, 'COMPANY_REACTIVATED');
    assert.deepEqual(store.auditLogs[0].oldValues, { status: 'SUSPENDED' });
    assert.deepEqual(store.auditLogs[0].newValues, {
      status: 'ACTIVE',
      reason: 'Invoice settled',
    });
  });

  it('4. returns 400 for invalid status value', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${PENDING_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'UNKNOWN_STATUS' },
    });

    assert.equal(res.statusCode, 400);
    assert.equal(res.json().success, false);
  });

  it('5. returns 400 for invalid company UUID', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/companies/not-a-uuid/status',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'ACTIVE' },
    });

    assert.equal(res.statusCode, 400);
    assert.equal(res.json().code, 'INVALID_COMPANY_ID');
  });

  it('6. returns 404 for nonexistent company', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${NON_EXISTENT_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'ACTIVE' },
    });

    assert.equal(res.statusCode, 404);
    assert.equal(res.json().code, 'COMPANY_NOT_FOUND');
  });

  it('7. returns 400 for invalid status transitions (PENDING -> SUSPENDED, CANCELLED -> ACTIVE)', async () => {
    const res1 = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${PENDING_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'SUSPENDED' },
    });
    assert.equal(res1.statusCode, 400);
    assert.equal(res1.json().code, 'INVALID_STATUS_TRANSITION');

    const res2 = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${CANCELLED_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'ACTIVE' },
    });
    assert.equal(res2.statusCode, 400);
    assert.equal(res2.json().code, 'INVALID_STATUS_TRANSITION');
    assert.equal(store.auditLogs.length, 0);
  });

  it('8. returns 409 for duplicate status update (already in requested status)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${ACTIVE_ID}/status`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { status: 'ACTIVE' },
    });

    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, 'STATUS_CONFLICT');
    assert.equal(store.auditLogs.length, 0);
  });

  it('9. enforces authentication (401) and SUPER_ADMIN authorization (403)', async () => {
    const unauth = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${PENDING_ID}/status`,
      payload: { status: 'ACTIVE' },
    });
    assert.equal(unauth.statusCode, 401);

    const forbidden = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${PENDING_ID}/status`,
      headers: { authorization: `Bearer ${supportAdminToken}` },
      payload: { status: 'ACTIVE' },
    });
    assert.equal(forbidden.statusCode, 403);
    assert.equal(forbidden.json().code, 'FORBIDDEN');
  });
});
