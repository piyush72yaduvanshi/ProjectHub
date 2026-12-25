/**
 * Tenant Authentication, Registration & Password Recovery Service
 */

import bcrypt from 'bcryptjs';
import { prisma } from '../../../config/prisma.js';
import { env } from '../../../config/env.js';
import { sendPasswordResetEmail, sendSecurityAlertEmail } from '../../../utils/email.js';
import { applyReferralOnSignup, ensureCompanyReferralCode } from '../../site/referral.service.js';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  signTenantAccessToken,
  signTenantRefreshToken,
  verifyTenantRefreshToken,
  createTenantAuditLog,
  createTenantNotification,
} from '../shared/tenant.helpers.js';

const RESTRICTED_COMPANY_STATUSES = new Set(['SUSPENDED', 'ARCHIVED', 'CANCELLED']);

function validatePasswordStrength(password) {
  if (!password || typeof password !== 'string' || password.length < 8) {
    const err = new Error('Password must be at least 8 characters');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
}

function generateCompanySlug(name) {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '') || 'company'
  );
}

/**
 * Signup: create Company workspace + company-admin Role + initial ACTIVE User + Session
 */
export async function signupWorkspace(data, context = {}) {
  const companyName = String(data?.companyName || '').trim();
  const fullName = String(data?.fullName || '').trim();
  const email = String(data?.email || '').trim().toLowerCase();
  const password = data?.password;

  if (companyName.length < 2) {
    const err = new Error('Company name must be at least 2 characters');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
  if (fullName.length < 2) {
    const err = new Error('Full name must be at least 2 characters');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const err = new Error('Invalid email format');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
  validatePasswordStrength(password);

  const passwordHash = await bcrypt.hash(password, 10);

  const result = await prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existingUser) {
      const err = new Error('An account with this email already exists');
      err.statusCode = 409;
      err.code = 'DUPLICATE_ENTRY';
      throw err;
    }

    const baseSlug = generateCompanySlug(companyName);
    let slug = baseSlug;
    let counter = 1;
    while (await tx.company.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const company = await tx.company.create({
      data: {
        name: companyName,
        slug,
        email,
        phone: data?.phone ? String(data.phone).trim() : '0000000000',
        status: 'ACTIVE',
      },
      select: { id: true, name: true, slug: true, status: true },
    });

    const adminRole = await tx.role.create({
      data: {
        companyId: company.id,
        name: 'Company Admin',
        slug: 'company-admin',
        description: 'Full tenant workspace administrator',
        isSystem: true,
        isActive: true,
      },
      select: { id: true, name: true, slug: true, isSystem: true },
    });

    const user = await tx.user.create({
      data: {
        companyId: company.id,
        name: fullName,
        email,
        passwordHash,
        status: 'ACTIVE',
        scope: 'TENANT',
        emailVerifiedAt: new Date(),
        lastLoginAt: new Date(),
      },
      select: {
        id: true,
        companyId: true,
        name: true,
        email: true,
        status: true,
        scope: true,
        createdAt: true,
      },
    });

    await tx.userRole.create({
      data: {
        userId: user.id,
        companyId: company.id,
        roleId: adminRole.id,
      },
    });

    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const { tokenHash } = generateOpaqueToken();

    const session = await tx.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: tokenHash,
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
        expiresAt,
      },
      select: { id: true, expiresAt: true },
    });

    const refreshToken = signTenantRefreshToken({
      userId: user.id,
      companyId: company.id,
      sessionId: session.id,
    });
    const refreshTokenHash = hashOpaqueToken(refreshToken);

    await tx.session.update({
      where: { id: session.id },
      data: { refreshTokenHash },
    });

    await tx.userSession.create({
      data: {
        id: session.id,
        userId: user.id,
        companyId: company.id,
        refreshTokenHash,
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
        expiresAt,
        lastUsedAt: new Date(),
      },
    });

    const accessToken = signTenantAccessToken({
      userId: user.id,
      companyId: company.id,
      sessionId: session.id,
    });

    await createTenantAuditLog(
      {
        companyId: company.id,
        actorUserId: user.id,
        action: 'WORKSPACE_CREATED',
        entityType: 'Company',
        entityId: company.id,
        newValues: { companyName: company.name, adminEmail: user.email },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        requestId: context.requestId,
      },
      tx
    );

    return {
      user: { ...user, company, roles: [adminRole] },
      accessToken,
      refreshToken,
      session: { id: session.id, expiresAt: session.expiresAt },
    };
  });

  await ensureCompanyReferralCode(result.user.company.id).catch(() => {});
  const referralReward = data.referralCode
    ? await applyReferralOnSignup({
        referralCode: data.referralCode,
        refereeCompanyId: result.user.company.id,
        refereeCompanyName: result.user.company.name,
      }).catch(() => null)
    : null;

  return {
    ...result,
    referralApplied: Boolean(referralReward),
    referralReward: referralReward?.refereeReward || null,
  };
}

/**
 * Tenant user login with status & company enforcement
 */
export async function loginTenantUser(emailInput, password, context = {}) {
  const email = String(emailInput || '').trim().toLowerCase();
  if (!email || !password) {
    const err = new Error('Email and password are required');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  const user = await prisma.user.findFirst({
    where: { email, deletedAt: null },
    select: {
      id: true,
      companyId: true,
      name: true,
      email: true,
      passwordHash: true,
      status: true,
      scope: true,
      company: {
        select: { id: true, name: true, slug: true, status: true, deletedAt: true },
      },
      memberships: {
        where: { role: { isActive: true } },
        select: { companyId:true, role: { select: { id: true, name: true, slug: true, companyId:true, isSystem:true, isActive:true, permissions:{select:{permission:{select:{code:true}}}} } } },
      },
    },
  });

  if (!user || !user.passwordHash) {
    const err = new Error('Invalid email or password');
    err.statusCode = 401;
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  const validPassword = await bcrypt.compare(password, user.passwordHash);
  if (!validPassword) {
    const err = new Error('Invalid email or password');
    err.statusCode = 401;
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  if (user.status !== 'ACTIVE') {
    const err = new Error(
      user.status === 'SUSPENDED'
        ? 'Your account has been suspended'
        : user.status === 'INACTIVE'
          ? 'Your account has been deactivated'
          : 'Account is not active'
    );
    err.statusCode = 403;
    err.code = `ACCOUNT_${user.status}`;
    throw err;
  }

  if (
    user.companyId &&
    (!user.company ||
      user.company.deletedAt !== null ||
      RESTRICTED_COMPANY_STATUSES.has(user.company.status))
  ) {
    const err = new Error('Company access is currently restricted');
    err.statusCode = 403;
    err.code = 'COMPANY_ACCESS_RESTRICTED';
    throw err;
  }

  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const { tokenHash: tempHash } = generateOpaqueToken();

  const { session, accessToken, refreshToken } = await prisma.$transaction(async (tx) => {
    const created = await tx.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: tempHash,
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
        expiresAt,
      },
      select: { id: true, expiresAt: true },
    });

    const rt = signTenantRefreshToken({
      userId: user.id,
      companyId: user.companyId,
      sessionId: created.id,
    });
    const rtHash = hashOpaqueToken(rt);

    await tx.session.update({
      where: { id: created.id },
      data: { refreshTokenHash: rtHash },
    });

    if (user.companyId) {
      await tx.userSession.create({
        data: {
          id: created.id,
          userId: user.id,
          companyId: user.companyId,
          refreshTokenHash: rtHash,
          ipAddress: context.ipAddress || null,
          userAgent: context.userAgent || null,
          expiresAt,
          lastUsedAt: new Date(),
        },
      });
    }

    await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const at = signTenantAccessToken({
      userId: user.id,
      companyId: user.companyId,
      sessionId: created.id,
    });

    return { session: created, accessToken: at, refreshToken: rt };
  });

  const { passwordHash: _ph, memberships = [], ...safeUser } = user;
  const activeRoles=memberships.filter(m=>m.companyId===user.companyId&&m.role?.companyId===user.companyId&&m.role.isActive).map(m=>m.role);
  return {
    user: {
      ...safeUser,
      roles: activeRoles.map(({id,name,slug,isSystem})=>({id,name,slug,isSystem})),
      permissions:[...new Set(activeRoles.flatMap(r=>r.permissions.map(p=>p.permission.code)))],
    },
    accessToken,
    refreshToken,
    session,
  };
}

/**
 * Refresh tenant access token with rotation and reuse detection
 */
export async function refreshTenantSession(refreshTokenInput, context = {}) {
  if (!refreshTokenInput) {
    const err = new Error('Refresh token is required');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  let decoded;
  try {
    decoded = verifyTenantRefreshToken(refreshTokenInput);
  } catch {
    const err = new Error('Invalid or expired refresh token');
    err.statusCode = 401;
    err.code = 'INVALID_TOKEN';
    throw err;
  }

  const incomingHash = hashOpaqueToken(refreshTokenInput);
  const now = new Date();

  const session = await prisma.session.findUnique({
    where: { id: decoded.sessionId },
    select: {
      id: true,
      userId: true,
      refreshTokenHash: true,
      revokedAt: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          companyId: true,
          status: true,
          deletedAt: true,
          company: { select: { status: true, deletedAt: true } },
        },
      },
    },
  });

  if (!session || session.revokedAt !== null || session.expiresAt <= now) {
    const err = new Error('Session has been revoked or expired');
    err.statusCode = 401;
    err.code = 'SESSION_REVOKED';
    throw err;
  }

  // Reuse detection: if hash doesn't match current rotated hash, revoke all sessions!
  if (session.refreshTokenHash !== incomingHash) {
    await prisma.$transaction([
      prisma.session.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: now },
      }),
      prisma.userSession.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
    const err = new Error('Refresh token reuse detected. All sessions revoked.');
    err.statusCode = 401;
    err.code = 'TOKEN_REUSE_DETECTED';
    throw err;
  }

  if (!session.user || session.user.deletedAt !== null || session.user.status !== 'ACTIVE') {
    const err = new Error('User account is not active');
    err.statusCode = 403;
    err.code = session.user ? `ACCOUNT_${session.user.status}` : 'UNAUTHORIZED';
    throw err;
  }

  if (
    session.user.companyId &&
    (!session.user.company ||
      session.user.company.deletedAt !== null ||
      RESTRICTED_COMPANY_STATUSES.has(session.user.company.status))
  ) {
    const err = new Error('Company access is restricted');
    err.statusCode = 403;
    err.code = 'COMPANY_ACCESS_RESTRICTED';
    throw err;
  }

  const newRefreshToken = signTenantRefreshToken({
    userId: session.userId,
    companyId: session.user.companyId,
    sessionId: session.id,
  });
  const newHash = hashOpaqueToken(newRefreshToken);
  const newAccessToken = signTenantAccessToken({
    userId: session.userId,
    companyId: session.user.companyId,
    sessionId: session.id,
  });

  if(decoded.userId!==session.userId||decoded.companyId!==session.user.companyId){
    throw Object.assign(new Error('Invalid refresh context'),{statusCode:401,code:'INVALID_TOKEN'});
  }
  await prisma.$transaction(async tx=>{
    const changed=await tx.session.updateMany({where:{id:session.id,userId:session.userId,refreshTokenHash:incomingHash,revokedAt:null,expiresAt:{gt:now}},data:{refreshTokenHash:newHash,ipAddress:context.ipAddress||null,userAgent:context.userAgent||null}});
    if(changed.count!==1)throw Object.assign(new Error('Concurrent refresh; use the latest session token'),{statusCode:409,code:'REFRESH_CONFLICT'});
    await tx.userSession.updateMany({where:{id:session.id,userId:session.userId,revokedAt:null},data:{refreshTokenHash:newHash,lastUsedAt:now}});
  });

  return { accessToken: newAccessToken, refreshToken: newRefreshToken };
}

/**
 * Logout current tenant session
 */
export async function logoutTenantSession(userId, sessionId) {
  const now = new Date();
  if (sessionId) {
    await prisma.$transaction([
      prisma.session.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: now },
      }),
      prisma.userSession.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
  }
  return { loggedOut: true };
}

/**
 * Request password reset (never leaks whether email exists)
 */
export async function requestPasswordReset(emailInput, context = {}) {
  const email = String(emailInput || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const err = new Error('Valid email is required');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  const user = await prisma.user.findFirst({
    where: { email, deletedAt: null },
    select: { id: true, companyId: true, status: true },
  });

  if (!user || user.status !== 'ACTIVE') {
    return {
      accepted: true,
      message: 'If an active account exists for this email, a reset link has been generated.',
    };
  }

  const { plainToken, tokenHash } = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await tx.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });

    if (user.companyId) {
      await createTenantAuditLog(
        {
          companyId: user.companyId,
          actorUserId: user.id,
          action: 'PASSWORD_RESET_REQUESTED',
          entityType: 'User',
          entityId: user.id,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          requestId: context.requestId,
        },
        tx
      );
    }
  });

  void sendPasswordResetEmail({
    to: user.email,
    userName: user.name,
    resetToken: plainToken,
    expiresMinutes: 60,
    idempotencyKey: `pw-reset:${user.id}:${tokenHash.slice(0, 12)}`,
  }).catch(() => {});

  return {
    accepted: true,
    message: 'If an active account exists for this email, a reset link has been generated.',
    // Only returned in non-production for dev/Mailpit testing when no SMTP provider is configured
    ...(env.NODE_ENV !== 'production' ? { devResetToken: plainToken } : {}),
  };
}

/**
 * Reset password using single-use token, revoking all active sessions
 */
export async function resetPasswordWithToken(tokenInput, newPassword, context = {}) {
  if (!tokenInput) {
    const err = new Error('Reset token is required');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
  validatePasswordStrength(newPassword);

  const tokenHash = hashOpaqueToken(tokenInput);
  const now = new Date();

  const record = await prisma.passwordResetToken.findFirst({
    where: {
      tokenHash,
      usedAt: null,
      expiresAt: { gt: now },
    },
    select: {
      id: true,
      userId: true,
      user: { select: { id: true, name: true, email: true, companyId: true, status: true, deletedAt: true } },
    },
  });

  if (!record || !record.user || record.user.deletedAt !== null || record.user.status !== 'ACTIVE') {
    const err = new Error('Invalid or expired password reset token');
    err.statusCode = 400;
    err.code = 'INVALID_RESET_TOKEN';
    throw err;
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);

  await prisma.$transaction(async (tx) => {
    const marked = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now },
    });
    if (marked.count === 0) {
      const err = new Error('Reset token has already been used');
      err.statusCode = 400;
      err.code = 'INVALID_RESET_TOKEN';
      throw err;
    }

    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash, mustChangePassword: false },
    });

    await tx.session.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: now },
    });
    await tx.userSession.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: now },
    });

    if (record.user.companyId) {
      await createTenantAuditLog(
        {
          companyId: record.user.companyId,
          actorUserId: record.userId,
          action: 'PASSWORD_RESET',
          entityType: 'User',
          entityId: record.userId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          requestId: context.requestId,
        },
        tx
      );
      await createTenantNotification(
        {
          companyId: record.user.companyId,
          recipientId: record.userId,
          type: 'PASSWORD_RESET',
          priority: 'HIGH',
          title: 'Password Reset Completed',
          message: 'Your password was reset and all active sessions were signed out.',
          entityType: 'User',
          entityId: record.userId,
        },
        tx
      );
    }
  });

  return { reset: true };
}

/**
 * Change password for authenticated user, revoking other active sessions
 */
export async function changeAuthenticatedPassword(
  userId,
  currentSessionId,
  currentPassword,
  newPassword,
  context = {}
) {
  if (!currentPassword) {
    const err = new Error('Current password is required');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
  validatePasswordStrength(newPassword);

  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, companyId: true, passwordHash: true },
  });
  if (!user || !user.passwordHash) {
    const err = new Error('User not found');
    err.statusCode = 404;
    err.code = 'USER_NOT_FOUND';
    throw err;
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    const err = new Error('Current password is incorrect');
    err.statusCode = 400;
    err.code = 'INVALID_PASSWORD';
    throw err;
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false },
    });

    await tx.session.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
      },
      data: { revokedAt: now },
    });

    await tx.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
      },
      data: { revokedAt: now },
    });

    if (user.companyId) {
      await createTenantAuditLog(
        {
          companyId: user.companyId,
          actorUserId: userId,
          action: 'PASSWORD_CHANGED',
          entityType: 'User',
          entityId: userId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          requestId: context.requestId,
        },
        tx
      );
    }
  });

  return { changed: true };
}
