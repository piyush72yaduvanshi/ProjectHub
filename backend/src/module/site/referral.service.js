/**
 * Referral & Dual-Reward Service
 * Persisted in PlatformSettings (PostgreSQL) — supports both wallet credit (FIXED_AMOUNT)
 * and auto-issued discount coupons (PERCENTAGE) for both Referrer and Referee.
 */

import crypto from 'crypto';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { createCoupon } from './siteConfig.service.js';

export const REFERRAL_PROGRAM_KEY = 'site_referral_program';
export const REFERRAL_LEDGER_KEY = 'site_referral_ledger';

export const DEFAULT_REFERRAL_PROGRAM = {
  enabled: true,
  showOnLanding: true,
  headline: 'Refer a Team, Both Earn Rewards',
  description:
    'Share your workspace referral link. Your friend gets 20% off their first plan and you earn INR 500 in billing credit!',
  referrerRewardType: 'FIXED_AMOUNT', // FIXED_AMOUNT | PERCENTAGE
  referrerRewardValue: 500,
  refereeRewardType: 'PERCENTAGE', // FIXED_AMOUNT | PERCENTAGE
  refereeRewardValue: 20,
};

function mergeProgram(raw) {
  const val = raw && typeof raw === 'object' ? raw : {};
  return {
    ...DEFAULT_REFERRAL_PROGRAM,
    ...val,
    referrerRewardValue: Number(val.referrerRewardValue ?? DEFAULT_REFERRAL_PROGRAM.referrerRewardValue),
    refereeRewardValue: Number(val.refereeRewardValue ?? DEFAULT_REFERRAL_PROGRAM.refereeRewardValue),
  };
}

export async function getReferralProgram() {
  const row = await prisma.platformSettings.findUnique({ where: { key: REFERRAL_PROGRAM_KEY } });
  return mergeProgram(row?.value);
}

export async function updateReferralProgram(payload) {
  const merged = mergeProgram(payload);
  await prisma.platformSettings.upsert({
    where: { key: REFERRAL_PROGRAM_KEY },
    create: {
      key: REFERRAL_PROGRAM_KEY,
      value: merged,
      category: 'promotions',
      description: 'Admin-configurable dual-reward referral program settings',
      isActive: true,
    },
    update: { value: merged, isActive: true },
  });
  return merged;
}

async function getLedger() {
  const row = await prisma.platformSettings.findUnique({ where: { key: REFERRAL_LEDGER_KEY } });
  const val = row?.value && typeof row.value === 'object' ? row.value : {};
  return {
    codeToCompany: val.codeToCompany && typeof val.codeToCompany === 'object' ? val.codeToCompany : {},
    wallets: val.wallets && typeof val.wallets === 'object' ? val.wallets : {},
    rewardCoupons: val.rewardCoupons && typeof val.rewardCoupons === 'object' ? val.rewardCoupons : {},
    referrals: Array.isArray(val.referrals) ? val.referrals : [],
  };
}

async function saveLedger(ledger) {
  await prisma.platformSettings.upsert({
    where: { key: REFERRAL_LEDGER_KEY },
    create: {
      key: REFERRAL_LEDGER_KEY,
      value: ledger,
      category: 'promotions',
      description: 'Company referral codes, reward wallet credits, and referral ledger',
      isActive: true,
    },
    update: { value: ledger, isActive: true },
  });
  return ledger;
}

export function buildReferralCode(companyId) {
  return `REF-${String(companyId || '').replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

export async function ensureCompanyReferralCode(companyId) {
  const code = buildReferralCode(companyId);
  const ledger = await getLedger();
  if (!ledger.codeToCompany[code]) {
    ledger.codeToCompany[code] = companyId;
    await saveLedger(ledger);
  }
  return code;
}

export async function getCompanyReferralSummary(companyId) {
  const [program, code, ledger] = await Promise.all([
    getReferralProgram(),
    ensureCompanyReferralCode(companyId),
    getLedger(),
  ]);

  return {
    program,
    referralCode: code,
    shareUrl: `${env.APP_URL}/signup?ref=${encodeURIComponent(code)}`,
    walletCredit: Number(ledger.wallets[companyId] || 0),
    rewardCoupons: Array.isArray(ledger.rewardCoupons[companyId])
      ? ledger.rewardCoupons[companyId]
      : [],
    referrals: ledger.referrals.filter(
      (r) => r.referrerCompanyId === companyId || r.refereeCompanyId === companyId
    ),
  };
}

export async function getAdminReferralStats() {
  const [program, ledger] = await Promise.all([getReferralProgram(), getLedger()]);
  const totalCreditsIssued = Object.values(ledger.wallets).reduce((sum, v) => sum + Number(v || 0), 0);
  return {
    program,
    totalReferrals: ledger.referrals.length,
    totalCreditsIssued,
    recentReferrals: ledger.referrals.slice(0, 20),
  };
}

export async function applyReferralOnSignup({ referralCode, refereeCompanyId, refereeCompanyName }) {
  const normalized = String(referralCode || '').trim().toUpperCase();
  if (!normalized) return null;

  const program = await getReferralProgram();
  if (!program.enabled) return null;

  const ledger = await getLedger();
  let referrerCompanyId = ledger.codeToCompany[normalized] || null;

  // Fallback: match deterministic REF-<8 hex> against existing companies
  if (!referrerCompanyId && normalized.startsWith('REF-') && normalized.length === 12) {
    const prefix = normalized.slice(4).toLowerCase();
    const companies = await prisma.company.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });
    const match = companies.find((c) => c.id.replace(/-/g, '').toLowerCase().startsWith(prefix));
    if (match) {
      referrerCompanyId = match.id;
      ledger.codeToCompany[normalized] = match.id;
    }
  }

  if (!referrerCompanyId || referrerCompanyId === refereeCompanyId) {
    return null;
  }

  // Prevent duplicate referral reward for the same referee company
  if (ledger.referrals.some((r) => r.refereeCompanyId === refereeCompanyId)) {
    return null;
  }

  // Ensure referee also gets their own referral code registered
  const refereeOwnCode = buildReferralCode(refereeCompanyId);
  ledger.codeToCompany[refereeOwnCode] = refereeCompanyId;

  let referrerRewardSummary = '';
  let refereeRewardSummary = '';

  // 1. Grant Referrer Reward
  if (program.referrerRewardType === 'FIXED_AMOUNT') {
    const amt = Number(program.referrerRewardValue || 0);
    if (amt > 0) {
      ledger.wallets[referrerCompanyId] = Number(ledger.wallets[referrerCompanyId] || 0) + amt;
      referrerRewardSummary = `INR ${amt} billing credit`;
    }
  } else {
    const pct = Number(program.referrerRewardValue || 0);
    if (pct > 0) {
      const cpnCode = `REFEARN${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const cpn = await createCoupon({
        code: cpnCode,
        title: `Referral Reward (${pct}% Off)`,
        description: `Earned for referring ${refereeCompanyName}`,
        discountType: 'PERCENTAGE',
        discountValue: pct,
        showOnLanding: false,
        isActive: true,
      }).catch(() => null);
      if (cpn) {
        ledger.rewardCoupons[referrerCompanyId] = [
          cpn,
          ...(ledger.rewardCoupons[referrerCompanyId] || []),
        ];
        referrerRewardSummary = `${pct}% off coupon (${cpn.code})`;
      }
    }
  }

  // 2. Grant Referee Reward
  if (program.refereeRewardType === 'FIXED_AMOUNT') {
    const amt = Number(program.refereeRewardValue || 0);
    if (amt > 0) {
      ledger.wallets[refereeCompanyId] = Number(ledger.wallets[refereeCompanyId] || 0) + amt;
      refereeRewardSummary = `INR ${amt} welcome billing credit`;
    }
  } else {
    const pct = Number(program.refereeRewardValue || 0);
    if (pct > 0) {
      const cpnCode = `WELCOME${refereeCompanyId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
      const cpn = await createCoupon({
        code: cpnCode,
        title: `Referral Welcome Offer (${pct}% Off)`,
        description: `Welcome discount from referral ${normalized}`,
        discountType: 'PERCENTAGE',
        discountValue: pct,
        showOnLanding: false,
        isActive: true,
      }).catch(() => null);
      if (cpn) {
        ledger.rewardCoupons[refereeCompanyId] = [
          cpn,
          ...(ledger.rewardCoupons[refereeCompanyId] || []),
        ];
        refereeRewardSummary = `${pct}% off coupon (${cpn.code})`;
      }
    }
  }

  const record = {
    id: `ref-${crypto.randomUUID().slice(0, 8)}`,
    referralCode: normalized,
    referrerCompanyId,
    refereeCompanyId,
    refereeCompanyName,
    referrerReward: referrerRewardSummary,
    refereeReward: refereeRewardSummary,
    createdAt: new Date().toISOString(),
  };
  ledger.referrals.unshift(record);
  await saveLedger(ledger);

  // Notify referrer's active user(s)
  const referrerUser = await prisma.user.findFirst({
    where: { companyId: referrerCompanyId, deletedAt: null, status: 'ACTIVE' },
    select: { id: true },
  });
  if (referrerUser) {
    await prisma.notification
      .create({
        data: {
          companyId: referrerCompanyId,
          recipientUserId: referrerUser.id,
          type: 'REFERRAL_REWARD',
          title: 'Referral Reward Earned!',
          message: `${refereeCompanyName} joined using your referral. You earned ${referrerRewardSummary}!`,
        },
      })
      .catch(() => {});
  }

  return record;
}

export async function consumeReferralWalletCredit(companyId, maxUsableAmount) {
  const ledger = await getLedger();
  const available = Number(ledger.wallets[companyId] || 0);
  if (available <= 0 || maxUsableAmount <= 1) {
    return { creditApplied: 0, remainingCredit: available };
  }
  const creditApplied = Math.min(available, Math.max(0, Number((maxUsableAmount - 1).toFixed(2))));
  const remainingCredit = Number((available - creditApplied).toFixed(2));
  ledger.wallets[companyId] = remainingCredit;
  await saveLedger(ledger);
  return { creditApplied, remainingCredit };
}
