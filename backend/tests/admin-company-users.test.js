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
const EMPTY_COMPANY_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const NON_EXISTENT_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const USER_A1_ID = '10000000-0000-4000-8000-000000000001';
const USER_A2_ID = '10000000-0000-4000-8000-000000000002';
const USER_A3_ID = '10000000-0000-4000-8000-000000000003';
const USER_B1_ID = '20000000-0000-4000-8000-000000000001';

function createSeededStore() {
  const companies = [
    { id: COMPANY_A_ID, name: 'Alpha Corp', slug: 'alpha-corp', status: 'ACTIVE', deletedAt: null },
    { id: COMPANY_B_ID, name: 'Beta Corp', slug: 'beta-corp', status: 'ACTIVE', deletedAt: null },
    { id: EMPTY_COMPANY_ID, name: 'Empty Corp', slug: 'empty-corp', status: 'PENDING', deletedAt: null },
  ];

  const roles = [
    { id: 'role-admin', companyId: COMPANY_A_ID, name: 'Company Admin', slug: 'company-admin', isActive: true },
    { id: 'role-dev', companyId: COMPANY_A_ID, name: 'Developer', slug: 'developer', isActive: true },
  ];

  const users = [
    {
      id: USER_A1_ID,
      companyId: COMPANY_A_ID,
      name: 'Alice Johnson',
      email: 'alice@alpha.com',
      phone: '+91 9876543210',
      passwordHash: '$2b$10$SECRET_HASH_SHOULD_NEVER_BE_EXPOSED',
      mustChangePassword: false,
      avatarUrl: null,
      status: 'ACTIVE',
      scope: 'TENANT',
      emailVerifiedAt: new Date('2026-11-01T10:00:00Z'),
      lastLoginAt: new Date('2026-11-28T08:00:00Z'),
      createdAt: new Date('2026-11-01T09:00:00Z'),
      updatedAt: new Date('2026-11-28T08:00:00Z'),
      deletedAt: null,
      company: { id: COMPANY_A_ID, name: 'Alpha Corp', slug: 'alpha-corp', status: 'ACTIVE' },
      manager: null,
      memberships: [{ role: { id: 'role-admin', name: 'Company Admin', slug: 'company-admin', description: 'Admin' } }],
      teamMemberships: [{ team: { id: 'team-1', name: 'Core Platform', code: 'CORE', department: { id: 'dept-1', name: 'Engineering', code: 'ENG' } } }],
      projectMemberships: [{ access: 'ADMIN', project: { id: 'proj-1', name: 'Portal', code: 'PRJ-1', status: 'ACTIVE' } }],
      _count: { projectMemberships: 1 },
    },
    {
      id: USER_A2_ID,
      companyId: COMPANY_A_ID,
      name: 'Bob Smith',
      email: 'bob@alpha.com',
      phone: null,
      passwordHash: '$2b$10$SECRET_HASH_2',
      mustChangePassword: true,
      avatarUrl: null,
      status: 'INVITED',
      scope: 'TENANT',
      emailVerifiedAt: null,
      lastLoginAt: null,
      createdAt: new Date('2026-11-02T09:00:00Z'),
      updatedAt: new Date('2026-11-02T09:00:00Z'),
      deletedAt: null,
      company: { id: COMPANY_A_ID, name: 'Alpha Corp', slug: 'alpha-corp', status: 'ACTIVE' },
      manager: { id: USER_A1_ID, name: 'Alice Johnson', email: 'alice@alpha.com' },
      memberships: [{ role: { id: 'role-dev', name: 'Developer', slug: 'developer', description: 'Dev' } }],
      teamMemberships: [],
      projectMemberships: [],
      _count: { projectMemberships: 0 },
    },
    {
      id: USER_A3_ID,
      companyId: COMPANY_A_ID,
      name: 'Charlie Brown',
      email: 'charlie@alpha.com',
      phone: null,
      passwordHash: '$2b$10$SECRET_HASH_3',
      mustChangePassword: false,
      avatarUrl: null,
      status: 'SUSPENDED',
      scope: 'TENANT',
      emailVerifiedAt: null,
      lastLoginAt: null,
      createdAt: new Date('2026-11-03T09:00:00Z'),
      updatedAt: new Date('2026-11-03T09:00:00Z'),
      deletedAt: null,
      company: { id: COMPANY_A_ID, name: 'Alpha Corp', slug: 'alpha-corp', status: 'ACTIVE' },
      manager: null,
      memberships: [{ role: { id: 'role-dev', name: 'Developer', slug: 'developer', description: 'Dev' } }],
      teamMemberships: [],
      projectMemberships: [],
      _count: { projectMemberships: 0 },
    },
    {
      id: USER_B1_ID,
      companyId: COMPANY_B_ID,
      name: 'Diana Prince',
      email: 'diana@beta.com',
      phone: null,
      passwordHash: '$2b$10$SECRET_HASH_4',
      mustChangePassword: false,
      avatarUrl: null,
      status: 'ACTIVE',
      scope: 'TENANT',
      emailVerifiedAt: null,
      lastLoginAt: null,
      createdAt: new Date('2026-11-04T09:00:00Z'),
      updatedAt: new Date('2026-11-04T09:00:00Z'),
      deletedAt: null,
      company: { id: COMPANY_B_ID, name: 'Beta Corp', slug: 'beta-corp', status: 'ACTIVE' },
      manager: null,
      memberships: [],
      teamMemberships: [],
      projectMemberships: [],
      _count: { projectMemberships: 0 },
    },
  ];

  function filterUsers(where = {}) {
    return users.filter((u) => {
      if (where.companyId && u.companyId !== where.companyId) return false;
      if (where.deletedAt === null && u.deletedAt !== null) return false;
      if (where.status && u.status !== where.status) return false;
      if (where.OR) {
        const q = where.OR[0]?.name?.contains?.toLowerCase() || '';
        const matches =
          u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (where.memberships?.some?.role?.OR) {
        const roleFilter =
          where.memberships.some.role.OR[0]?.slug?.equals?.toLowerCase() || '';
        const hasRole = u.memberships.some(
          (m) =>
            m.role.slug.toLowerCase() === roleFilter ||
            m.role.name.toLowerCase() === roleFilter
        );
        if (!hasRole) return false;
      }
      return true;
    });
  }

  function pickSafeListUser(u) {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      avatarUrl: u.avatarUrl,
      status: u.status,
      scope: u.scope,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      memberships: u.memberships,
      teamMemberships: u.teamMemberships,
    };
  }

  function pickSafeDetailUser(u) {
    return {
      id: u.id,
      companyId: u.companyId,
      name: u.name,
      email: u.email,
      phone: u.phone,
      avatarUrl: u.avatarUrl,
      status: u.status,
      scope: u.scope,
      emailVerifiedAt: u.emailVerifiedAt,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      company: u.company,
      manager: u.manager,
      memberships: u.memberships,
      teamMemberships: u.teamMemberships,
      projectMemberships: u.projectMemberships,
      _count: u._count,
    };
  }

  return { companies, roles, users, filterUsers, pickSafeListUser, pickSafeDetailUser };
}

async function buildTestApp(store) {
  prisma.platformAdmin.findUnique = async ({ where }) => {
    if (where.id === SUPER_ADMIN.id) return SUPER_ADMIN;
    if (where.id === SUPPORT_ADMIN.id) return SUPPORT_ADMIN;
    return null;
  };
  prisma.company.findFirst = async ({ where }) => {
    return (
      store.companies.find((c) => {
        if (where?.id && c.id !== where.id) return false;
        if (where?.deletedAt === null && c.deletedAt !== null) return false;
        return true;
      }) || null
    );
  };
  prisma.user.findMany = async ({ where, skip = 0, take = 10, orderBy = { createdAt: 'desc' } }) => {
    const filtered = store.filterUsers(where);
    const [field, dir] = Object.entries(orderBy)[0] || ['createdAt', 'desc'];
    filtered.sort((a, b) => {
      const av = a[field] ?? '';
      const bv = b[field] ?? '';
      if (av < bv) return dir === 'asc' ? -1 : 1;
      if (av > bv) return dir === 'asc' ? 1 : -1;
      return 0;
    });
    return filtered.slice(skip, skip + take).map(store.pickSafeListUser);
  };
  prisma.user.count = async ({ where }) => store.filterUsers(where).length;
  prisma.user.findFirst = async ({ where }) => {
    const found = store.users.find(
      (u) =>
        u.id === where.id &&
        u.companyId === where.companyId &&
        (where.deletedAt === null ? u.deletedAt === null : true)
    );
    return found ? store.pickSafeDetailUser(found) : null;
  };
  prisma.role.findMany = async ({ where }) => {
    return store.roles.filter((r) => r.companyId === where.companyId && r.isActive);
  };

  const fastify = Fastify({ logger: false });
  fastify.setErrorHandler(errorHandler);
  await fastify.register(adminAuthPlugin);
  await fastify.register(adminCompanyRoutes, { prefix: '/api/v1/admin/companies' });
  await fastify.ready();
  return fastify;
}

describe('Super Admin Company Users Directory & Details API', () => {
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

  it('1. fetches users for an existing company with roles and teams without cross-tenant leakage', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.company.id, COMPANY_A_ID);
    assert.equal(body.data.users.length, 3);
    assert.equal(body.data.pagination.total, 3);
    assert.ok(body.data.users.every((u) => u.email.endsWith('@alpha.com')));
    assert.equal(body.data.users[2].roles[0].slug, 'company-admin');
    assert.equal(body.data.users[2].teams[0].department.name, 'Engineering');
  });

  it('2. returns empty list for a company with no users', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${EMPTY_COMPANY_ID}/users`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.deepEqual(body.data.users, []);
    assert.equal(body.data.pagination.total, 0);
  });

  it('3. supports pagination, search by name/email, role filter, status filter, and sorting', async () => {
    const paged = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users?page=2&limit=2&sortBy=name&sortOrder=asc`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(paged.statusCode, 200);
    assert.equal(paged.json().data.users.length, 1);
    assert.equal(paged.json().data.users[0].name, 'Charlie Brown');
    assert.equal(paged.json().data.pagination.totalPages, 2);

    const byName = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users?search=Alice`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(byName.json().data.users.length, 1);
    assert.equal(byName.json().data.users[0].id, USER_A1_ID);

    const byEmail = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users?search=bob@alpha.com`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(byEmail.json().data.users.length, 1);
    assert.equal(byEmail.json().data.users[0].id, USER_A2_ID);

    const byRole = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users?role=developer`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(byRole.json().data.users.length, 2);

    const byStatus = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users?status=SUSPENDED`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(byStatus.json().data.users.length, 1);
    assert.equal(byStatus.json().data.users[0].id, USER_A3_ID);
  });

  it('4. validates company UUID and returns 404 for nonexistent company', async () => {
    const badUuid = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/companies/not-a-uuid/users',
      headers: { authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(badUuid.statusCode, 400);
    assert.equal(badUuid.json().code, 'INVALID_COMPANY_ID');

    const notFound = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${NON_EXISTENT_ID}/users`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(notFound.statusCode, 404);
    assert.equal(notFound.json().code, 'COMPANY_NOT_FOUND');
  });

  it('5. fetches individual user details and excludes sensitive authentication secrets', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_A1_ID}`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });

    assert.equal(res.statusCode, 200);
    const user = res.json().data.user;
    assert.equal(user.id, USER_A1_ID);
    assert.equal(user.company.name, 'Alpha Corp');
    assert.equal(user.roles[0].name, 'Company Admin');
    assert.equal(user.teams[0].department.name, 'Engineering');
    assert.equal(user.projectSummary.totalProjects, 1);
    // Ensure sensitive fields are never exposed
    assert.equal(user.passwordHash, undefined);
    assert.equal(user.mustChangePassword, undefined);
    assert.equal(user.sessions, undefined);
  });

  it('6. prevents IDOR / cross-tenant leakage when user belongs to another company and validates user UUID', async () => {
    const crossTenant = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_B1_ID}`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(crossTenant.statusCode, 404);
    assert.equal(crossTenant.json().code, 'USER_NOT_FOUND');

    const badUserUuid = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/bad-user-id`,
      headers: { authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(badUserUuid.statusCode, 400);
    assert.equal(badUserUuid.json().code, 'INVALID_USER_ID');
  });

  it('7. enforces authentication (401) and SUPER_ADMIN authorization (403)', async () => {
    const unauth = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users`,
    });
    assert.equal(unauth.statusCode, 401);

    const forbiddenList = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users`,
      headers: { authorization: `Bearer ${supportAdminToken}` },
    });
    assert.equal(forbiddenList.statusCode, 403);

    const forbiddenDetail = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/companies/${COMPANY_A_ID}/users/${USER_A1_ID}`,
      headers: { authorization: `Bearer ${supportAdminToken}` },
    });
    assert.equal(forbiddenDetail.statusCode, 403);
  });
});
