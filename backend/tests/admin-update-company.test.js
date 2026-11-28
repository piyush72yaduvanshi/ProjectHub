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

const COMPANY_1_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const COMPANY_2_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NON_EXISTENT_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function createSeededStore() {
  const now = new Date('2026-11-28T10:00:00.000Z');
  const companies = [
    {
      id: COMPANY_1_ID,
      name: 'Acme Corporation',
      slug: 'acme-corporation',
      legalName: 'Acme Corporation Pvt Ltd',
      email: 'contact@acme.com',
      phone: '+91 9876543210',
      website: 'https://acme.com',
      address: '123 Business Park',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      pincode: '560001',
      status: 'PENDING',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      logoUrl: null,
      onboardingCompleted: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: COMPANY_2_ID,
      name: 'Nova Labs',
      slug: 'nova-labs',
      legalName: null,
      email: 'hello@novalabs.io',
      phone: '+91 9123456780',
      website: null,
      address: null,
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      pincode: '400001',
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      logoUrl: null,
      onboardingCompleted: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ];
  const auditLogs = [];

  const mockTx = {
    company: {
      findFirst: async ({ where }) => {
        return (
          companies.find((c) => {
            if (where?.deletedAt === null && c.deletedAt !== null) return false;
            if (where?.id?.not && c.id === where.id.not) return false;
            if (typeof where?.id === 'string' && c.id !== where.id) return false;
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
            return true;
          }) || null
        );
      },
      findUnique: async ({ where }) => {
        if (where?.id) return companies.find((c) => c.id === where.id) || null;
        if (where?.slug) return companies.find((c) => c.slug === where.slug) || null;
        return null;
      },
      update: async ({ where, data }) => {
        const idx = companies.findIndex((c) => c.id === where.id);
        if (idx === -1) throw new Error('Not found');
        const updated = {
          ...companies[idx],
          ...data,
          updatedAt: new Date(),
        };
        companies[idx] = updated;
        return updated;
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

describe('Super Admin Update Company API (PATCH /api/v1/admin/companies/:companyId)', () => {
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

  it('1. updates editable company fields and records audit log with old and new values', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_1_ID}`,
      headers: {
        authorization: `Bearer ${superAdminToken}`,
        'user-agent': 'ProjectHub-Test/1.0',
      },
      payload: {
        name: 'Acme Global Corp',
        email: 'Info@AcmeGlobal.com',
        city: 'Pune',
        currency: 'USD',
      },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.success, true);
    assert.equal(body.message, 'Company updated successfully');
    assert.equal(body.data.company.name, 'Acme Global Corp');
    assert.equal(body.data.company.email, 'info@acmeglobal.com');
    assert.equal(body.data.company.city, 'Pune');
    assert.equal(body.data.company.currency, 'USD');
    // Unspecified fields remain unchanged
    assert.equal(body.data.company.phone, '+91 9876543210');
    assert.equal(body.data.company.slug, 'acme-corporation');
    assert.equal(body.data.company.status, 'PENDING');

    assert.equal(store.auditLogs.length, 1);
    const log = store.auditLogs[0];
    assert.equal(log.action, 'COMPANY_UPDATED');
    assert.equal(log.entityType, 'Company');
    assert.equal(log.entityId, COMPANY_1_ID);
    assert.equal(log.adminId, SUPER_ADMIN.id);
    assert.equal(log.companyId, COMPANY_1_ID);
    assert.equal(log.userAgent, 'ProjectHub-Test/1.0');
    assert.deepEqual(log.oldValues, {
      name: 'Acme Corporation',
      email: 'contact@acme.com',
      city: 'Bengaluru',
      currency: 'INR',
    });
    assert.deepEqual(log.newValues, {
      name: 'Acme Global Corp',
      email: 'info@acmeglobal.com',
      city: 'Pune',
      currency: 'USD',
    });
  });

  it('2. supports partial update without overwriting unspecified fields', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_1_ID}`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        website: 'https://new-acme.io',
      },
    });

    assert.equal(res.statusCode, 200);
    const company = res.json().data.company;
    assert.equal(company.website, 'https://new-acme.io');
    assert.equal(company.name, 'Acme Corporation');
    assert.equal(company.email, 'contact@acme.com');
    assert.equal(company.address, '123 Business Park');
    assert.deepEqual(store.auditLogs[0].oldValues, { website: 'https://acme.com' });
    assert.deepEqual(store.auditLogs[0].newValues, { website: 'https://new-acme.io' });
  });

  it('3. returns 400 for invalid UUID', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/companies/not-a-uuid',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { name: 'Updated' },
    });

    assert.equal(res.statusCode, 400);
    assert.equal(res.json().code, 'INVALID_COMPANY_ID');
  });

  it('4. returns 404 when company does not exist', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${NON_EXISTENT_ID}`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { name: 'Updated' },
    });

    assert.equal(res.statusCode, 404);
    assert.equal(res.json().code, 'COMPANY_NOT_FOUND');
  });

  it('5. returns 400 for invalid email, phone, and website', async () => {
    const badEmail = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_1_ID}`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { email: 'invalid-email' },
    });
    assert.equal(badEmail.statusCode, 400);

    const badPhone = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_1_ID}`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { phone: '123' },
    });
    assert.equal(badPhone.statusCode, 400);

    const badWebsite = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_1_ID}`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { website: 'not-a-url' },
    });
    assert.equal(badWebsite.statusCode, 400);
    assert.equal(badWebsite.json().code, 'VALIDATION_ERROR');
  });

  it('6. returns 409 when updating to an email belonging to another company', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_1_ID}`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { email: 'HELLO@novalabs.io' },
    });

    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, 'DUPLICATE_ENTRY');
    assert.equal(store.auditLogs.length, 0);
  });

  it('7. succeeds when retaining the current company email', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_1_ID}`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        email: 'contact@acme.com',
        city: 'Hyderabad',
      },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.json().data.company.city, 'Hyderabad');
    // Only city changed, so audit log should only contain city
    assert.deepEqual(store.auditLogs[0].oldValues, { city: 'Bengaluru' });
    assert.deepEqual(store.auditLogs[0].newValues, { city: 'Hyderabad' });
  });

  it('8. enforces authentication (401) and SUPER_ADMIN authorization (403)', async () => {
    const unauth = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_1_ID}`,
      payload: { name: 'Updated' },
    });
    assert.equal(unauth.statusCode, 401);

    const forbidden = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_1_ID}`,
      headers: { authorization: `Bearer ${supportAdminToken}` },
      payload: { name: 'Updated' },
    });
    assert.equal(forbidden.statusCode, 403);
    assert.equal(forbidden.json().code, 'FORBIDDEN');
  });

  it('9. blocks mass assignment of protected fields (status, slug, onboardingCompleted, id, deletedAt)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_1_ID}`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        name: 'Acme Safe Update',
        status: 'ACTIVE',
        slug: 'hacked-slug',
        onboardingCompleted: true,
        id: NON_EXISTENT_ID,
      },
    });

    assert.equal(res.statusCode, 200);
    const updated = res.json().data.company;
    assert.equal(updated.name, 'Acme Safe Update');
    assert.equal(updated.id, COMPANY_1_ID);
    assert.equal(updated.slug, 'acme-corporation');
    assert.equal(updated.status, 'PENDING');
    assert.equal(updated.onboardingCompleted, false);
    assert.deepEqual(store.auditLogs[0].newValues, { name: 'Acme Safe Update' });
  });
});
