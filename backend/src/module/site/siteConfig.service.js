/**
 * Dynamic Site Configuration (CMS: Logo, Banner, Hero, Sitemap) & Coupons Service
 * Persisted in PlatformSettings (PostgreSQL) with safe defaults.
 */

import crypto from 'crypto';
import { prisma } from '../../config/prisma.js';

export const SITE_CONFIG_KEY = 'site_config';
export const SITE_COUPONS_KEY = 'site_coupons';

export const DEFAULT_SITE_CONFIG = {
  brandName: 'ProjectHub',
  logoUrl: '',
  announcement: {
    enabled: false,
    badge: 'NEW',
    text: 'Welcome to ProjectHub — 10-stage project lifecycle, live team chat, and GST-ready billing.',
    ctaText: 'Explore Plans',
    ctaLink: '/signup',
    theme: 'indigo', // indigo | emerald | amber | rose
  },
  hero: {
    badge: 'Unified Software Delivery Workspace',
    titleLine1: 'Plan, build, and document',
    titleLine2: 'every project in one place.',
    subtitle:
      'Replace scattered docs, spreadsheets, and trackers. ProjectHub connects project planning, living documentation, and real-time engineering execution in one unified workspace.',
    primaryCtaText: 'Get Started Free',
    secondaryCtaText: 'Documentation',
  },
  sitemapLinks: [
    { id: 'nav-products', label: 'Products', href: '#features', enabled: true },
    { id: 'nav-planning', label: 'Planning', href: '#workflow', enabled: true },
    { id: 'nav-docs', label: 'Documentation', href: '/docs', enabled: true },
  ],
  footerTagline:
    'Unified workspace for project planning, living documentation, and engineering execution.',
  copyrightText: 'ProjectHub Technologies Pvt Ltd. All rights reserved.',
};

export const DEFAULT_COUPONS = [
  {
    id: 'cpn-launch20',
    code: 'LAUNCH20',
    title: 'Launch Offer — 20% Off',
    description: 'Get 20% off on your first subscription billing cycle.',
    discountType: 'PERCENTAGE',
    discountValue: 20,
    showOnLanding: true,
    isActive: true,
    expiresAt: null,
  },
];

function mergeSiteConfig(raw) {
  const val = raw && typeof raw === 'object' ? raw : {};
  return {
    ...DEFAULT_SITE_CONFIG,
    ...val,
    announcement: {
      ...DEFAULT_SITE_CONFIG.announcement,
      ...(val.announcement && typeof val.announcement === 'object' ? val.announcement : {}),
    },
    hero: {
      ...DEFAULT_SITE_CONFIG.hero,
      ...(val.hero && typeof val.hero === 'object' ? val.hero : {}),
    },
    sitemapLinks: Array.isArray(val.sitemapLinks)
      ? val.sitemapLinks
      : DEFAULT_SITE_CONFIG.sitemapLinks,
  };
}

export async function getSiteConfig() {
  const row = await prisma.platformSettings.findUnique({ where: { key: SITE_CONFIG_KEY } });
  return mergeSiteConfig(row?.value);
}

export async function updateSiteConfig(payload) {
  const merged = mergeSiteConfig(payload);
  await prisma.platformSettings.upsert({
    where: { key: SITE_CONFIG_KEY },
    create: {
      key: SITE_CONFIG_KEY,
      value: merged,
      category: 'cms',
      description: 'Dynamic landing page branding, announcement banner, hero, and sitemap links',
      isActive: true,
    },
    update: {
      value: merged,
      isActive: true,
    },
  });
  return merged;
}

export async function getCoupons() {
  const row = await prisma.platformSettings.findUnique({ where: { key: SITE_COUPONS_KEY } });
  if (!row || !Array.isArray(row.value)) {
    return DEFAULT_COUPONS;
  }
  return row.value;
}

async function saveCoupons(coupons) {
  await prisma.platformSettings.upsert({
    where: { key: SITE_COUPONS_KEY },
    create: {
      key: SITE_COUPONS_KEY,
      value: coupons,
      category: 'promotions',
      description: 'Promotional discount coupons for landing showcase and billing checkout',
      isActive: true,
    },
    update: {
      value: coupons,
      isActive: true,
    },
  });
  return coupons;
}

export function isCouponCurrentlyValid(coupon) {
  if (!coupon || !coupon.isActive) return false;
  if (coupon.expiresAt) {
    const exp = new Date(coupon.expiresAt);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) return false;
  }
  return true;
}

export async function getPublicSitePayload() {
  const [config, coupons] = await Promise.all([getSiteConfig(), getCoupons()]);
  const landingCoupons = coupons.filter((c) => c.showOnLanding && isCouponCurrentlyValid(c));
  return { config, landingCoupons };
}

export async function createCoupon(input) {
  const coupons = await getCoupons();
  const code = String(input.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (!code || code.length < 3) {
    const err = new Error('Coupon code must be at least 3 alphanumeric characters');
    err.statusCode = 400;
    err.code = 'INVALID_COUPON_CODE';
    throw err;
  }
  if (coupons.some((c) => c.code.toUpperCase() === code)) {
    const err = new Error(`Coupon code ${code} already exists`);
    err.statusCode = 409;
    err.code = 'COUPON_EXISTS';
    throw err;
  }
  const discountType = input.discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE';
  const discountValue = Number(input.discountValue);
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    const err = new Error('Discount value must be greater than zero');
    err.statusCode = 400;
    err.code = 'INVALID_DISCOUNT';
    throw err;
  }
  if (discountType === 'PERCENTAGE' && discountValue > 90) {
    const err = new Error('Percentage discount cannot exceed 90%');
    err.statusCode = 400;
    err.code = 'INVALID_DISCOUNT';
    throw err;
  }

  const next = {
    id: `cpn-${crypto.randomUUID().slice(0, 8)}`,
    code,
    title: String(input.title || `${code} Offer`).trim(),
    description: String(input.description || '').trim(),
    discountType,
    discountValue,
    showOnLanding: input.showOnLanding !== false,
    isActive: input.isActive !== false,
    expiresAt: input.expiresAt || null,
  };
  await saveCoupons([next, ...coupons]);
  return next;
}

export async function updateCoupon(couponId, patch) {
  const coupons = await getCoupons();
  const idx = coupons.findIndex((c) => c.id === couponId);
  if (idx === -1) {
    const err = new Error('Coupon not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }
  const current = coupons[idx];
  const updated = {
    ...current,
    ...(patch.title !== undefined ? { title: String(patch.title).trim() } : {}),
    ...(patch.description !== undefined ? { description: String(patch.description).trim() } : {}),
    ...(patch.discountType !== undefined
      ? { discountType: patch.discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE' }
      : {}),
    ...(patch.discountValue !== undefined ? { discountValue: Number(patch.discountValue) } : {}),
    ...(patch.showOnLanding !== undefined ? { showOnLanding: Boolean(patch.showOnLanding) } : {}),
    ...(patch.isActive !== undefined ? { isActive: Boolean(patch.isActive) } : {}),
    ...(patch.expiresAt !== undefined ? { expiresAt: patch.expiresAt || null } : {}),
  };
  const nextList = [...coupons];
  nextList[idx] = updated;
  await saveCoupons(nextList);
  return updated;
}

export async function deleteCoupon(couponId) {
  const coupons = await getCoupons();
  const filtered = coupons.filter((c) => c.id !== couponId);
  if (filtered.length === coupons.length) {
    const err = new Error('Coupon not found');
    err.statusCode = 404;
    err.code = 'NOT_FOUND';
    throw err;
  }
  await saveCoupons(filtered);
  return true;
}

export async function validateCouponForAmount(code, subtotalAmount) {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return { valid: false, discountAmount: 0, finalAmount: subtotalAmount };
  const coupons = await getCoupons();
  const coupon = coupons.find((c) => c.code.toUpperCase() === normalized);
  if (!coupon || !isCouponCurrentlyValid(coupon)) {
    const err = new Error('Invalid or expired coupon code');
    err.statusCode = 400;
    err.code = 'INVALID_COUPON';
    throw err;
  }
  const rawDiscount =
    coupon.discountType === 'PERCENTAGE'
      ? (Number(subtotalAmount) * Number(coupon.discountValue)) / 100
      : Number(coupon.discountValue);
  const discountAmount = Math.min(Number(subtotalAmount), Math.max(0, Number(rawDiscount.toFixed(2))));
  const finalAmount = Math.max(1, Number((Number(subtotalAmount) - discountAmount).toFixed(2)));
  return {
    valid: true,
    coupon,
    discountAmount,
    finalAmount,
  };
}
