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

function createInMemoryStore() {
  const companies = [];
  const auditLogs = [];

  const mockTx = {
    company: {
      findFirst: async ({ where }) => {
        return (
          companies.find((c) => {
            if (where?.deletedAt === null && c.deletedAt !== null) return false;
            if (where?.OR) {
              return where.OR.some((cond) => {
                if (cond.name?.equals) {
                  return c.name.toLowerCase() === cond.name.equals.toLowerCase();
                }
                if (cond.email?.equals) {
                  return c.email.toLowerCase() === cond.email.equals.toLowerCase();
                }
                return false;
              });
            }
            return false;
          }) || null
        );
      },
      findUnique: async ({ where }) => {
        if (where?.slug) {
          return companies.find((c) => c.slug === where.slug) || null;
        }
        if (where?.id) {
          return companies.find((c) => c.id === where.id) || null;
        }
        return null;
      },
      create: async ({ data }) => {
        const now = new Date();
        const record = {
          id: `00000000-0000-4000-8000-${String(companies.length + 1).padStart(12, '0')}`,
          name: data.name,
          slug: data.slug,
          legalName: data.legalName ?? null,
          email: data.email,
          phone: data.phone,
          website: data.website ?? null,
          address: data.address ?? null,
          city: data.city ?? null,
          state: data.state ?? null,
          country: data.country ?? null,
          pincode: data.pincode ?? null,
          status: data.status || 'PENDING',
          timezone: data.timezone || 'Asia/Kolkata',
          currency: data.currency || 'INR',
          logoUrl: null,
          onboardingCompleted: false,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        companies.push(record);
        return record;
      },
      findMany: async ({ where = {}, skip = 0, take = 10 }) => {
        let filtered = [...companies];
        if (where.status) {
          filtered = filtered.filter((c) => c.status === where.status);
        }
        if (where.OR) {
          const search = where.OR[0]?.name?.contains?.toLowerCase() || '';
          filtered = filtered.filter(
            (c) =>
              c.name.toLowerCase().includes(search) ||
              c.email.toLowerCase().includes(search) ||
              c.slug.toLowerCase().includes(search)
          );
        }
        return filtered.slice(skip, skip + take);
      },
      count: async ({ where = {} }) => {
        let filtered = [...companies];
        if (where.status) {
          filtered = filtered.filter((c) => c.status === where.status);
        }
        if (where.OR) {
          const search = where.OR[0]?.name?.contains?.toLowerCase() || '';
          filtered = filtered.filter(
            (c) =>
              c.name.toLowerCase().includes(search) ||
              c.email.toLowerCase().includes(search) ||
              c.slug.toLowerCase().includes(search)
          );
        }
        return filtered.length;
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
  prisma.company.findMany = store.mockTx.company.findMany;
  prisma.company.count = store.mockTx.company.count;
  prisma.company.findUnique = store.mockTx.company.findUnique;
  prisma.company.findFirst = store.mockTx.company.findFirst;

  const fastify = Fastify({ logger: false });
  fastify.setErrorHandler(errorHandler);
  await fastify.register(adminAuthPlugin);
  await fastify.register(adminCompanyRoutes, { prefix: '/api/v1/admin/companies' });
  await fastify.ready();
  return fastify;
}

describe('Super Admin Create Company API (POST /api/v1/admin/companies)', () => {
  let store;
  let app;
  let superAdminToken;
  let supportAdminToken;

  beforeEach(async () => {
    store = createInMemoryStore();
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

  it('1. creates a company with valid data, generates slug, sets PENDING status, and records audit log', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      headers: {
        authorization: `Bearer ${superAdminToken}`,
      },
      payload: {
        name: 'Acme Corporation',
        legalName: 'Acme Corporation Pvt Ltd',
        email: 'Contact@Acme.com',
        phone: '+91 9876543210',
        website: 'https://acme.com',
        city: 'Bengaluru',
        country: 'India',
      },
    });

    assert.equal(res.statusCode, 201);
    const body = res.json();
    assert.equal(body.success, true);
    assert.equal(body.message, 'Company created successfully');
    assert.ok(body.data.company.id);
    assert.equal(body.data.company.name, 'Acme Corporation');
    assert.equal(body.data.company.slug, 'acme-corporation');
    assert.equal(body.data.company.email, 'contact@acme.com');
    assert.equal(body.data.company.status, 'PENDING');
    assert.equal(body.data.company.timezone, 'Asia/Kolkata');
    assert.equal(body.data.company.currency, 'INR');
    assert.equal(body.data.company.onboardingCompleted, false);
    assert.ok(body.data.company.createdAt);

    assert.equal(store.auditLogs.length, 1);
    assert.equal(store.auditLogs[0].action, 'COMPANY_CREATED');
    assert.equal(store.auditLogs[0].entityType, 'Company');
    assert.equal(store.auditLogs[0].adminId, SUPER_ADMIN.id);
  });

  it('2. returns 400 when required fields are missing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      headers: {
        authorization: `Bearer ${superAdminToken}`,
      },
      payload: {
        name: 'Incomplete Co',
      },
    });

    assert.equal(res.statusCode, 400);
    const body = res.json();
    assert.equal(body.success, false);
  });

  it('3. returns 400 for invalid email, phone, and website URL', async () => {
    const badEmailRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        name: 'Valid Name',
        email: 'not-an-email',
        phone: '9876543210',
      },
    });
    assert.equal(badEmailRes.statusCode, 400);

    const badPhoneRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        name: 'Valid Name',
        email: 'valid@example.com',
        phone: '123',
      },
    });
    assert.equal(badPhoneRes.statusCode, 400);

    const badUrlRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        name: 'Valid Name',
        email: 'valid@example.com',
        phone: '9876543210',
        website: 'not-a-url',
      },
    });
    assert.equal(badUrlRes.statusCode, 400);
    assert.equal(badUrlRes.json().code, 'VALIDATION_ERROR');
  });

  it('4. returns 409 on duplicate company name or email (case-insensitive)', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        name: 'Nova Labs',
        email: 'hello@novalabs.io',
        phone: '9876543210',
      },
    });

    const dupEmailRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        name: 'Another Name',
        email: 'HELLO@novalabs.io',
        phone: '9876543211',
      },
    });
    assert.equal(dupEmailRes.statusCode, 409);
    assert.equal(dupEmailRes.json().code, 'DUPLICATE_ENTRY');

    const dupNameRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        name: 'nova labs',
        email: 'other@novalabs.io',
        phone: '9876543212',
      },
    });
    assert.equal(dupNameRes.statusCode, 409);
    assert.equal(dupNameRes.json().code, 'DUPLICATE_ENTRY');
  });

  it('5. enforces authentication (401) and SUPER_ADMIN authorization (403)', async () => {
    const unauthRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      payload: {
        name: 'Unauth Co',
        email: 'unauth@co.com',
        phone: '9876543210',
      },
    });
    assert.equal(unauthRes.statusCode, 401);

    const forbiddenRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      headers: { authorization: `Bearer ${supportAdminToken}` },
      payload: {
        name: 'Forbidden Co',
        email: 'forbidden@co.com',
        phone: '9876543210',
      },
    });
    assert.equal(forbiddenRes.statusCode, 403);
    assert.equal(forbiddenRes.json().code, 'FORBIDDEN');
  });

  it('6. newly created company appears in list with search, pagination, and status filter', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/v1/admin/companies',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        name: 'Alpha Studio',
        email: 'alpha@studio.com',
        phone: '9876543210',
      },
    });

    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/companies?page=1&limit=10&search=Alpha&status=PENDING',
      headers: { authorization: `Bearer ${superAdminToken}` },
    });

    assert.equal(listRes.statusCode, 200);
    const listBody = listRes.json();
    assert.equal(listBody.success, true);
    assert.equal(listBody.data.companies.length, 1);
    assert.equal(listBody.data.companies[0].name, 'Alpha Studio');
    assert.equal(listBody.data.pagination.total, 1);
  });
});
