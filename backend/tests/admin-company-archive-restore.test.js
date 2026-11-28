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

const ACTIVE_ELIGIBLE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACTIVE_BLOCKED_SUB_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ACTIVE_BLOCKED_PROJ_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ARCHIVED_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const PENDING_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const NON_EXISTENT_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

function createSeededStore() {
  const now = new Date('2026-11-28T10:00:00.000Z');
  const makeCompany = (id, name, status) => ({
    id,
    name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    legalName: `${name} Pvt Ltd`,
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
    onboardingCompleted: true,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  const companies = [
    makeCompany(ACTIVE_ELIGIBLE_ID, 'Eligible Active Co', 'ACTIVE'),
    makeCompany(ACTIVE_BLOCKED_SUB_ID, 'Subscribed Co', 'ACTIVE'),
    makeCompany(ACTIVE_BLOCKED_PROJ_ID, 'Project Active Co', 'ACTIVE'),
    makeCompany(ARCHIVED_ID, 'Archived Co', 'ARCHIVED'),
    makeCompany(PENDING_ID, 'Pending Co', 'PENDING'),
  ];

  const subscriptions = [
    { id: 'sub-1', companyId: ACTIVE_BLOCKED_SUB_ID, status: 'ACTIVE' },
    { id: 'sub-2', companyId: ARCHIVED_ID, status: 'CANCELLED' },
  ];

  const projects = [
    { id: 'proj-1', companyId: ACTIVE_BLOCKED_PROJ_ID, status: 'ACTIVE' },
    { id: 'proj-2', companyId: ARCHIVED_ID, status: 'COMPLETED' },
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
      findMany: async ({ where = {}, skip = 0, take = 10 }) => {
        let filtered = [...companies];
        if (where.status) {
          filtered = filtered.filter((c) => c.status === where.status);
        }
        return filtered.slice(skip, skip + take);
      },
      count: async ({ where = {} }) => {
        let filtered = [...companies];
        if (where.status) {
          filtered = filtered.filter((c) => c.status === where.status);
        }
        return filtered.length;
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
    subscription: {
      count: async ({ where }) => {
        return subscriptions.filter(
          (s) =>
            s.companyId === where.companyId &&
            where.status.in.includes(s.status)
        ).length;
      },
    },
    project: {
      count: async ({ where }) => {
        return projects.filter(
          (p) =>
            p.companyId === where.companyId &&
            where.status.in.includes(p.status)
        ).length;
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

  return { companies, subscriptions, projects, auditLogs, mockTx };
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
  prisma.company.findMany = store.mockTx.company.findMany;
  prisma.company.count = store.mockTx.company.count;

  const fastify = Fastify({ logger: false });
  fastify.setErrorHandler(errorHandler);
  await fastify.register(adminAuthPlugin);
  await fastify.register(adminCompanyRoutes, { prefix: '/api/v1/admin/companies' });
  await fastify.ready();
  return fastify;
}

describe('Super Admin Company Archive & Restore API', () => {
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

  it('1. archives an eligible ACTIVE company, preserves data, and records COMPANY_ARCHIVED audit log', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/companies/${ACTIVE_ELIGIBLE_ID}/archive`,
      headers: {
        authorization: `Bearer ${superAdminToken}`,
        'user-agent': 'ProjectHub-Test/1.0',
      },
      payload: { reason: 'Customer offboarded' },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.company.status, 'ARCHIVED');

    // Preserves deletedAt = null and other data
    const record = store.companies.find((c) => c.id === ACTIVE_ELIGIBLE_ID);
    assert.equal(record.deletedAt, null);
    assert.equal(record.name, 'Eligible Active Co');

    assert.equal(store.auditLogs.length, 1);
    assert.equal(store.auditLogs[0].action, 'COMPANY_ARCHIVED');
    assert.deepEqual(store.auditLogs[0].oldValues, { status: 'ACTIVE' });
    assert.deepEqual(store.auditLogs[0].newValues, {
      status: 'ARCHIVED',
      reason: 'Customer offboarded',
    });
  });

  it('2. restores an ARCHIVED company to ACTIVE without altering subscriptions/projects and records COMPANY_RESTORED', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/companies/${ARCHIVED_ID}/restore`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { reason: 'Customer returning' },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.json().data.company.status, 'ACTIVE');
    // Subscriptions & projects remain untouched
    assert.equal(store.subscriptions.find((s) => s.companyId === ARCHIVED_ID).status, 'CANCELLED');
    assert.equal(store.projects.find((p) => p.companyId === ARCHIVED_ID).status, 'COMPLETED');

    assert.equal(store.auditLogs.length, 1);
    assert.equal(store.auditLogs[0].action, 'COMPANY_RESTORED');
    assert.deepEqual(store.auditLogs[0].oldValues, { status: 'ARCHIVED' });
    assert.deepEqual(store.auditLogs[0].newValues, {
      status: 'ACTIVE',
      reason: 'Customer returning',
    });
  });

  it('3. returns 409 when archiving an already ARCHIVED company', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/companies/${ARCHIVED_ID}/archive`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {},
    });

    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, 'STATUS_CONFLICT');
    assert.equal(store.auditLogs.length, 0);
  });

  it('4. returns 409 when restoring a non-ARCHIVED company and 400 when archiving ineligible status (PENDING)', async () => {
    const restoreActive = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/companies/${ACTIVE_ELIGIBLE_ID}/restore`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {},
    });
    assert.equal(restoreActive.statusCode, 409);
    assert.equal(restoreActive.json().code, 'STATUS_CONFLICT');

    const archivePending = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/companies/${PENDING_ID}/archive`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {},
    });
    assert.equal(archivePending.statusCode, 400);
    assert.equal(archivePending.json().code, 'INVALID_STATUS_TRANSITION');
  });

  it('5. returns 409 DEPENDENCY_CONFLICT when company has active subscriptions or ongoing projects', async () => {
    const subBlocked = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/companies/${ACTIVE_BLOCKED_SUB_ID}/archive`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {},
    });
    assert.equal(subBlocked.statusCode, 409);
    assert.equal(subBlocked.json().code, 'DEPENDENCY_CONFLICT');

    const projBlocked = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/companies/${ACTIVE_BLOCKED_PROJ_ID}/archive`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {},
    });
    assert.equal(projBlocked.statusCode, 409);
    assert.equal(projBlocked.json().code, 'DEPENDENCY_CONFLICT');
    assert.equal(store.auditLogs.length, 0);
  });

  it('6. returns 400 for invalid UUID and 404 for nonexistent company', async () => {
    const badUuid = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies/not-a-uuid/archive',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {},
    });
    assert.equal(badUuid.statusCode, 400);
    assert.equal(badUuid.json().code, 'INVALID_COMPANY_ID');

    const notFound = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/companies/${NON_EXISTENT_ID}/restore`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {},
    });
    assert.equal(notFound.statusCode, 404);
    assert.equal(notFound.json().code, 'COMPANY_NOT_FOUND');
  });

  it('7. enforces authentication (401) and SUPER_ADMIN authorization (403)', async () => {
    const unauth = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/companies/${ACTIVE_ELIGIBLE_ID}/archive`,
      payload: {},
    });
    assert.equal(unauth.statusCode, 401);

    const forbidden = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/companies/${ARCHIVED_ID}/restore`,
      headers: { authorization: `Bearer ${supportAdminToken}` },
      payload: {},
    });
    assert.equal(forbidden.statusCode, 403);
    assert.equal(forbidden.json().code, 'FORBIDDEN');
  });

  it('8. archived companies remain visible in list with status=ARCHIVED filter', async () => {
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/companies?status=ARCHIVED',
      headers: { authorization: `Bearer ${superAdminToken}` },
    });

    assert.equal(listRes.statusCode, 200);
    const listBody = listRes.json();
    assert.equal(listBody.data.companies.length, 1);
    assert.equal(listBody.data.companies[0].id, ARCHIVED_ID);
    assert.equal(listBody.data.companies[0].status, 'ARCHIVED');
  });
});
