import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';
import authPlugin from '../src/plugins/auth.js';

const COMPANY_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACTIVE_USER_ID = '10000000-0000-4000-8000-000000000001';
const SUSPENDED_USER_ID = '10000000-0000-4000-8000-000000000002';
const INACTIVE_USER_ID = '10000000-0000-4000-8000-000000000003';
const INVITED_USER_ID = '10000000-0000-4000-8000-000000000004';
const DELETED_USER_ID = '10000000-0000-4000-8000-000000000005';

const ACTIVE_SESSION_ID = 's1000000-0000-4000-8000-000000000001';
const REVOKED_SESSION_ID = 's2000000-0000-4000-8000-000000000002';

function createStore() {
  const future = new Date(Date.now() + 86400000);
  const company = { id: COMPANY_ID, status: 'ACTIVE', deletedAt: null };
  const users = [
    {
      id: ACTIVE_USER_ID,
      companyId: COMPANY_ID,
      email: 'active@example.com',
      name: 'Active User',
      status: 'ACTIVE',
      scope: 'TENANT',
      deletedAt: null,
      company,
      memberships: [{ companyId: COMPANY_ID, role: { id: 'r1', name: 'Developer', slug: 'developer',companyId:COMPANY_ID,isActive:true,isSystem:false } }],
    },
    {
      id: SUSPENDED_USER_ID,
      companyId: COMPANY_ID,
      email: 'suspended@example.com',
      name: 'Suspended User',
      status: 'SUSPENDED',
      scope: 'TENANT',
      deletedAt: null,
      company,
      memberships: [],
    },
    {
      id: INACTIVE_USER_ID,
      companyId: COMPANY_ID,
      email: 'inactive@example.com',
      name: 'Inactive User',
      status: 'INACTIVE',
      scope: 'TENANT',
      deletedAt: null,
      company,
      memberships: [],
    },
    {
      id: INVITED_USER_ID,
      companyId: COMPANY_ID,
      email: 'invited@example.com',
      name: 'Invited User',
      status: 'INVITED',
      scope: 'TENANT',
      deletedAt: null,
      company,
      memberships: [],
    },
    {
      id: DELETED_USER_ID,
      companyId: COMPANY_ID,
      email: 'deleted@example.com',
      name: 'Deleted User',
      status: 'DELETED',
      scope: 'TENANT',
      deletedAt: null,
      company,
      memberships: [],
    },
  ];

  const sessions = [
    { id: ACTIVE_SESSION_ID, userId: ACTIVE_USER_ID, revokedAt: null, expiresAt: future },
    { id: REVOKED_SESSION_ID, userId: ACTIVE_USER_ID, revokedAt: new Date(), expiresAt: future },
  ];

  const userSessions = [];

  return { company, users, sessions, userSessions };
}

async function buildApp(store) {
  prisma.user.findFirst = async ({ where }) => {
    return (
      store.users.find(
        (u) => u.id === where.id && (where.deletedAt === null ? u.deletedAt === null : true)
      ) || null
    );
  };
  prisma.session.findFirst = async ({ where }) => {
    return (
      store.sessions.find(
        (s) =>
          s.id === where.id &&
          s.userId === where.userId &&
          s.revokedAt === null &&
          s.expiresAt > new Date()
      ) || null
    );
  };
  prisma.userSession.findFirst = async ({ where }) => {
    return (
      store.userSessions.find(
        (s) =>
          s.id === where.id &&
          s.userId === where.userId &&
          s.revokedAt === null &&
          s.expiresAt > new Date()
      ) || null
    );
  };

  const fastify = Fastify({ logger: false });
  await fastify.register(authPlugin);
  fastify.get('/protected', { preHandler: [fastify.authenticate] }, async (req) => ({
    success: true,
    user: req.user,
  }));
  await fastify.ready();
  return fastify;
}

describe('Phase 1: Tenant Authentication & Session Security (auth.js)', () => {
  let store;
  let app;

  beforeEach(async () => {
    store = createStore();
    app = await buildApp(store);
  });

  it('1. allows ACTIVE user with valid active session to authenticate', async () => {
    const token = jwt.sign(
      { userId: ACTIVE_USER_ID, sessionId: ACTIVE_SESSION_ID },
      env.JWT_SECRET,
      { expiresIn: '15m' }
    );

    const res = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer ${token}` },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.success, true);
    assert.equal(body.user.id, ACTIVE_USER_ID);
    assert.equal(body.user.status, 'ACTIVE');
    assert.equal(body.user.roles[0].slug, 'developer');
  });

  it('2. blocks SUSPENDED, INACTIVE, INVITED, and DELETED users from accessing protected routes', async () => {
    const cases = [
      { id: SUSPENDED_USER_ID, status: 403, code: 'ACCOUNT_SUSPENDED' },
      { id: INACTIVE_USER_ID, status: 403, code: 'ACCOUNT_INACTIVE' },
      { id: INVITED_USER_ID, status: 403, code: 'ACCOUNT_INVITED' },
      { id: DELETED_USER_ID, status: 401, code: 'UNAUTHORIZED' },
    ];

    for (const c of cases) {
      const token = jwt.sign({ userId: c.id }, env.JWT_SECRET, { expiresIn: '15m' });
      const res = await app.inject({
        method: 'GET',
        url: '/protected',
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, c.status);
      assert.equal(res.json().code, c.code);
    }
  });

  it('3. rejects access token bound to a revoked session even if user is later reactivated', async () => {
    const token = jwt.sign(
      { userId: ACTIVE_USER_ID, sessionId: REVOKED_SESSION_ID },
      env.JWT_SECRET,
      { expiresIn: '15m' }
    );

    const res = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer ${token}` },
    });

    assert.equal(res.statusCode, 401);
    assert.equal(res.json().code, 'SESSION_REVOKED');
  });

  it('4. blocks access when company is SUSPENDED or ARCHIVED', async () => {
    store.company.status = 'SUSPENDED';
    const token = jwt.sign(
      { userId: ACTIVE_USER_ID, sessionId: ACTIVE_SESSION_ID },
      env.JWT_SECRET,
      { expiresIn: '15m' }
    );

    const res = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer ${token}` },
    });

    assert.equal(res.statusCode, 403);
    assert.equal(res.json().code, 'COMPANY_ACCESS_RESTRICTED');
  });

  it('5. rejects platform admin tokens on tenant endpoints', async () => {
    const adminToken = jwt.sign(
      { adminId: 'admin-1', userId: ACTIVE_USER_ID, type: 'admin' },
      env.JWT_SECRET,
      { expiresIn: '15m' }
    );

    const res = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer ${adminToken}` },
    });

    assert.equal(res.statusCode, 401);
    assert.equal(res.json().code, 'INVALID_TOKEN');
  });
});

it('refresh JWT cannot authenticate to tenant access endpoint',async()=>{
 const app=await buildApp(createStore());
 try{
  const token=jwt.sign({userId:ACTIVE_USER_ID,companyId:COMPANY_ID,sessionId:ACTIVE_SESSION_ID,type:'tenant_refresh'},env.JWT_SECRET,{expiresIn:'30d'});
  assert.equal((await app.inject({url:'/protected',headers:{authorization:'Bearer '+token}})).statusCode,401);
 }finally{await app.close()}
});
