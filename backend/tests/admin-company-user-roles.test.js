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

const USER_A1_ID = '10000000-0000-4000-8000-000000000001';
const USER_B1_ID = '20000000-0000-4000-8000-000000000001';

const ROLE_A_DEV_ID = 'f1000000-0000-4000-8000-000000000001';
const ROLE_A_QA_ID = 'f2000000-0000-4000-8000-000000000002';
const ROLE_A_INACTIVE_ID = 'f3000000-0000-4000-8000-000000000003';
const ROLE_B_ADMIN_ID = 'f4000000-0000-4000-8000-000000000004';

function createSeededStore() {
  const now = new Date('2026-11-28T10:00:00.000Z');
  const companies = [
    { id: COMPANY_A_ID, name: 'Alpha Corp', slug: 'alpha-corp', status: 'ACTIVE', deletedAt: null },
    { id: COMPANY_B_ID, name: 'Beta Corp', slug: 'beta-corp', status: 'ACTIVE', deletedAt: null },
  ];

  const roles = [
    { id: ROLE_A_DEV_ID, companyId: COMPANY_A_ID, name: 'Developer', slug: 'developer', description: 'Dev', isActive: true },
    { id: ROLE_A_QA_ID, companyId: COMPANY_A_ID, name: 'QA Engineer', slug: 'qa-engineer', description: 'QA', isActive: true },
    { id: ROLE_A_INACTIVE_ID, companyId: COMPANY_A_ID, name: 'Legacy Role', slug: 'legacy-role', description: 'Inactive', isActive: false },
    { id: ROLE_B_ADMIN_ID, companyId: COMPANY_B_ID, name: 'Beta Admin', slug: 'beta-admin', description: 'Other tenant', isActive: true },
  ];

  const userRoles = [
    { userId: USER_A1_ID, companyId: COMPANY_A_ID, roleId: ROLE_A_DEV_ID },
  ];

  const users = [
    {
      id: USER_A1_ID,
      companyId: COMPANY_A_ID,
      name: 'Alice Johnson',
      email: 'alice@alpha.com',
      phone: null,
      avatarUrl: null,
      status: 'ACTIVE',
      scope: 'TENANT',
      emailVerifiedAt: now,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: USER_B1_ID,
      companyId: COMPANY_B_ID,
      name: 'Bob Beta',
      email: 'bob@beta.com',
      phone: null,
      avatarUrl: null,
      status: 'ACTIVE',
      scope: 'TENANT',
      emailVerifiedAt: now,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const auditLogs = [];

  const mockTx = {
    company: {
      findFirst: async ({ where }) =>
        companies.find((c) => c.id === where.id && (where.deletedAt === null ? c.deletedAt === null : true)) || null,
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
        const memberships = userRoles
          .filter((ur) => ur.userId === u.id && ur.companyId === u.companyId)
          .map((ur) => ({ role: roles.find((r) => r.id === ur.roleId) }));
        return {
          ...u,
          company: companies.find((c) => c.id === u.companyId),
          manager: null,
          memberships,
          teamMemberships: [],
          projectMemberships: [],
          _count: { projectMemberships: 0 },
        };
      },
    },
    role: {
      findMany: async ({ where }) => {
        return roles.filter(
          (r) =>
            r.companyId === where.companyId &&
            where.id.in.includes(r.id) &&
            (where.isActive !== undefined ? r.isActive === where.isActive : true)
        );
      },
    },
    userRole: {
      deleteMany: async ({ where }) => {
        let count = 0;
        for (let i = userRoles.length - 1; i >= 0; i--) {
          const ur = userRoles[i];
          if (
            ur.userId === where.userId &&
            ur.companyId === where.companyId &&
            where.roleId.in.includes(ur.roleId)
          ) {
            userRoles.splice(i, 1);
            count++;
          }
        }
        return { count };
      },
      createMany: async ({ data }) => {
        let count = 0;
        for (const row of data) {
          const exists = userRoles.some(
            (ur) => ur.userId === row.userId && ur.roleId === row.roleId
          );
          if (!exists) {
            userRoles.push(row);
            count++;
          }
        }
        return { count };
      },
    },
    platformAuditLog: {
      create: async ({ data }) => {
        const log = { id: `audit-${auditLogs.length + 1}`, ...data, createdAt: new Date() };
        auditLogs.push(log);
        return log;
      },
    },
  };

  return { companies, roles, userRoles, users, auditLogs, mockTx };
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

describe('Phase 2: Super Admin Company User Role Assignment API (PATCH /api/v1/admin/companies/:companyId/users/:userId/role)', () => {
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

  it('1. assigns multiple roles and updates user roles atomically with USER_ROLES_UPDATED audit log', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_A1_ID}/role`,
      headers: {
        authorization: `Bearer ${superAdminToken}`,
        'user-agent': 'ProjectHub-Test/1.0',
      },
      payload: {
        roleIds: [ROLE_A_DEV_ID, ROLE_A_QA_ID],
        reason: 'Cross-functional assignment',
      },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.user.roles.length, 2);
    assert.equal(store.auditLogs.length, 1);
    assert.equal(store.auditLogs[0].action, 'USER_ROLES_UPDATED');
    assert.equal(store.auditLogs[0].oldValues.roles.length, 1);
    assert.equal(store.auditLogs[0].newValues.roles.length, 2);
    assert.equal(store.auditLogs[0].newValues.reason, 'Cross-functional assignment');
  });

  it('2. replaces existing role with a different role', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_A1_ID}/role`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { roleIds: [ROLE_A_QA_ID] },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.json().data.user.roles.length, 1);
    assert.equal(res.json().data.user.roles[0].id, ROLE_A_QA_ID);
  });

  it('3. rejects inactive roles and cross-tenant roles with 400 INVALID_ROLE', async () => {
    const inactive = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_A1_ID}/role`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { roleIds: [ROLE_A_INACTIVE_ID] },
    });
    assert.equal(inactive.statusCode, 400);
    assert.equal(inactive.json().code, 'INVALID_ROLE');

    const crossTenantRole = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_A1_ID}/role`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { roleIds: [ROLE_B_ADMIN_ID] },
    });
    assert.equal(crossTenantRole.statusCode, 400);
    assert.equal(crossTenantRole.json().code, 'INVALID_ROLE');
  });

  it('4. returns 409 ROLE_ASSIGNMENT_CONFLICT when assigning identical roles', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_A1_ID}/role`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { roleIds: [ROLE_A_DEV_ID, ROLE_A_DEV_ID] },
    });

    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, 'ROLE_ASSIGNMENT_CONFLICT');
    assert.equal(store.auditLogs.length, 0);
  });

  it('5. prevents cross-tenant user access and returns 404 for missing company/user', async () => {
    const crossUser = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_B1_ID}/role`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { roleIds: [ROLE_A_QA_ID] },
    });
    assert.equal(crossUser.statusCode, 404);
    assert.equal(crossUser.json().code, 'USER_NOT_FOUND');

    const noCompany = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${NON_EXISTENT_ID}/users/${USER_A1_ID}/role`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { roleIds: [ROLE_A_QA_ID] },
    });
    assert.equal(noCompany.statusCode, 404);
    assert.equal(noCompany.json().code, 'COMPANY_NOT_FOUND');
  });

  it('6. returns 400 for invalid UUIDs and empty roleIds', async () => {
    const badUuid = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/bad-id/users/${USER_A1_ID}/role`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { roleIds: [ROLE_A_QA_ID] },
    });
    assert.equal(badUuid.statusCode, 400);
    assert.equal(badUuid.json().code, 'INVALID_COMPANY_ID');

    const emptyRoles = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_A1_ID}/role`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { roleIds: [] },
    });
    assert.equal(emptyRoles.statusCode, 400);
  });

  it('7. enforces authentication (401) and SUPER_ADMIN authorization (403)', async () => {
    const unauth = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_A1_ID}/role`,
      payload: { roleIds: [ROLE_A_QA_ID] },
    });
    assert.equal(unauth.statusCode, 401);

    const forbidden = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_A1_ID}/role`,
      headers: { authorization: `Bearer ${supportAdminToken}` },
      payload: { roleIds: [ROLE_A_QA_ID] },
    });
    assert.equal(forbidden.statusCode, 403);
    assert.equal(forbidden.json().code, 'FORBIDDEN');
  });
});
