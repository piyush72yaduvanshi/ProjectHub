/**
 * Decimal-safe Billing Arithmetic, Indian GST Calculator & Invoice Renderer
 * All currency math uses integer minor units (paise/cents) to avoid floating-point drift.
 */

import { env } from '../config/env.js';

export function toMinorUnits(amount) {
  const num = typeof amount === 'string' ? Number(amount) : Number(amount ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromMinorUnits(minor) {
  return Number((Number(minor || 0) / 100).toFixed(2));
}

export function round2(amount) {
  return fromMinorUnits(toMinorUnits(amount));
}

/**
 * Validate Indian 15-character GSTIN format (basic structural check).
 */
export function isValidGstin(gstin) {
  if (!gstin || typeof gstin !== 'string') return false;
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin.trim().toUpperCase());
}

/**
 * Calculate Indian GST breakdown using integer paise arithmetic.
 * - Intra-state (sellerStateCode === buyerStateCode): CGST + SGST (split evenly)
 * - Inter-state (different state codes or unknown buyer state): IGST
 */
export function calculateGstBreakdown({
  baseAmount,
  gstRate = env.GST_DEFAULT_RATE,
  sellerStateCode = env.PLATFORM_STATE_CODE,
  buyerStateCode = '',
  buyerGstin = '',
  isTaxExempt = false,
}) {
  const subtotalMinor = Math.max(0, toMinorUnits(baseAmount));
  const normalizedGstin = buyerGstin ? String(buyerGstin).trim().toUpperCase() : '';
  const resolvedBuyerState =
    (buyerStateCode ? String(buyerStateCode).trim() : '') ||
    (normalizedGstin.length >= 2 ? normalizedGstin.slice(0, 2) : '');
  const resolvedSellerState = String(sellerStateCode || env.PLATFORM_STATE_CODE).trim();

  if (isTaxExempt || !gstRate || gstRate <= 0 || subtotalMinor === 0) {
    const subtotal = fromMinorUnits(subtotalMinor);
    return {
      subtotal,
      taxRate: 0,
      cgstRate: 0,
      sgstRate: 0,
      igstRate: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      taxAmount: 0,
      totalAmount: subtotal,
      supplyType: 'EXEMPT',
      sellerGstin: env.PLATFORM_GSTIN,
      buyerGstin: normalizedGstin || null,
      sellerStateCode: resolvedSellerState,
      buyerStateCode: resolvedBuyerState || null,
    };
  }

  const rate = Number(gstRate);
  const taxMinor = Math.round((subtotalMinor * rate) / 100);
  const isIntraState = Boolean(resolvedBuyerState && resolvedBuyerState === resolvedSellerState);

  let cgstMinor = 0;
  let sgstMinor = 0;
  let igstMinor = 0;

  if (isIntraState) {
    cgstMinor = Math.floor(taxMinor / 2);
    sgstMinor = taxMinor - cgstMinor;
  } else {
    igstMinor = taxMinor;
  }

  return {
    subtotal: fromMinorUnits(subtotalMinor),
    taxRate: rate,
    cgstRate: isIntraState ? Number((rate / 2).toFixed(2)) : 0,
    sgstRate: isIntraState ? Number((rate / 2).toFixed(2)) : 0,
    igstRate: isIntraState ? 0 : rate,
    cgstAmount: fromMinorUnits(cgstMinor),
    sgstAmount: fromMinorUnits(sgstMinor),
    igstAmount: fromMinorUnits(igstMinor),
    taxAmount: fromMinorUnits(taxMinor),
    totalAmount: fromMinorUnits(subtotalMinor + taxMinor),
    supplyType: isIntraState ? 'INTRA_STATE' : 'INTER_STATE',
    sellerGstin: env.PLATFORM_GSTIN,
    buyerGstin: normalizedGstin || null,
    sellerStateCode: resolvedSellerState,
    buyerStateCode: resolvedBuyerState || null,
  };
}

/**
 * Calculate proration credit/charge when changing plans mid-cycle.
 */
export function calculateProration({
  currentPlanPrice,
  newPlanPrice,
  periodStart,
  periodEnd,
  now = new Date(),
}) {
  const startMs = new Date(periodStart).getTime();
  const endMs = new Date(periodEnd).getTime();
  const nowMs = new Date(now).getTime();

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return {
      remainingRatio: 1,
      unusedCredit: 0,
      proratedCharge: round2(newPlanPrice),
      netAmount: round2(newPlanPrice),
    };
  }

  const remainingMs = Math.max(0, Math.min(endMs - startMs, endMs - nowMs));
  const remainingRatio = remainingMs / (endMs - startMs);

  const unusedCreditMinor = Math.round(toMinorUnits(currentPlanPrice) * remainingRatio);
  const newChargeMinor = Math.round(toMinorUnits(newPlanPrice) * remainingRatio);
  const netMinor = Math.max(0, newChargeMinor - unusedCreditMinor);

  return {
    remainingRatio: Number(remainingRatio.toFixed(4)),
    unusedCredit: fromMinorUnits(unusedCreditMinor),
    proratedCharge: fromMinorUnits(newChargeMinor),
    netAmount: fromMinorUnits(netMinor),
  };
}

/**
 * Generate a unique sequential-style invoice number: INV-YYYYMM-XXXXXX
 */
export function generateInvoiceNumber() {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const rand = String(Math.floor(100000 + Math.random() * 900000));
  return `INV-${ym}-${rand}`;
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Render downloadable Tax Invoice HTML with GST breakdown.
 */
export function renderInvoiceHtml(invoice) {
  const tax = invoice.metadata?.gst || {};
  const items = Array.isArray(invoice.items) ? invoice.items : [];
  const companyName = invoice.company?.name || 'Customer Workspace';
  const buyerGstin = tax.buyerGstin || 'Unregistered / Not Provided';
  const sellerGstin = tax.sellerGstin || env.PLATFORM_GSTIN;
  const currency = invoice.currency || 'INR';

  const itemRows = items
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(item.description)}</td>
        <td style="text-align:right;">${Number(item.quantity).toFixed(2)}</td>
        <td style="text-align:right;">${currency} ${Number(item.unitPrice).toFixed(2)}</td>
        <td style="text-align:right;">${currency} ${Number(item.amount).toFixed(2)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Tax Invoice ${escapeHtml(invoice.invoiceNumber || invoice.id)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; margin: 32px; background: #fff; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 24px; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
    .totals { width: 320px; margin-left: auto; font-size: 14px; }
    .totals td { padding: 6px 8px; }
    .grand { font-weight: 700; font-size: 16px; border-top: 2px solid #0f172a; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #e2e8f0; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 style="margin:0;">TAX INVOICE</h1>
      <div style="color:#475569;margin-top:4px;">${escapeHtml(env.PLATFORM_COMPANY_NAME)}</div>
      <div style="color:#475569;font-size:13px;">GSTIN: ${escapeHtml(sellerGstin)}</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:18px;font-weight:700;">${escapeHtml(invoice.invoiceNumber || invoice.id)}</div>
      <div class="badge">${escapeHtml(invoice.status)}</div>
      <div style="font-size:13px;color:#475569;margin-top:6px;">
        Issued: ${invoice.issuedAt ? new Date(invoice.issuedAt).toISOString().slice(0, 10) : '-'}<br/>
        Due: ${invoice.dueAt ? new Date(invoice.dueAt).toISOString().slice(0, 10) : '-'}
      </div>
    </div>
  </div>
  <div class="meta">
    <div>
      <strong>Billed To:</strong><br/>
      ${escapeHtml(companyName)}<br/>
      GSTIN: ${escapeHtml(buyerGstin)}<br/>
      ${tax.buyerStateCode ? `State Code: ${escapeHtml(tax.buyerStateCode)}` : ''}
    </div>
    <div style="text-align:right;">
      <strong>Supply Type:</strong> ${escapeHtml(tax.supplyType || 'STANDARD')}<br/>
      <strong>Currency:</strong> ${escapeHtml(currency)}<br/>
      ${invoice.paidAt ? `<strong>Paid At:</strong> ${new Date(invoice.paidAt).toISOString().slice(0, 10)}` : ''}
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Description</th>
        <th style="text-align:right;">Qty</th>
        <th style="text-align:right;">Unit Price</th>
        <th style="text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows || `<tr><td>1</td><td>Subscription Charge</td><td style="text-align:right;">1.00</td><td style="text-align:right;">${currency} ${Number(invoice.amount).toFixed(2)}</td><td style="text-align:right;">${currency} ${Number(invoice.amount).toFixed(2)}</td></tr>`}
    </tbody>
  </table>
  <table class="totals">
    <tr><td>Subtotal</td><td style="text-align:right;">${currency} ${Number(tax.subtotal ?? invoice.amount).toFixed(2)}</td></tr>
    ${Number(tax.cgstAmount || 0) > 0 ? `<tr><td>CGST (${tax.cgstRate}%)</td><td style="text-align:right;">${currency} ${Number(tax.cgstAmount).toFixed(2)}</td></tr>` : ''}
    ${Number(tax.sgstAmount || 0) > 0 ? `<tr><td>SGST (${tax.sgstRate}%)</td><td style="text-align:right;">${currency} ${Number(tax.sgstAmount).toFixed(2)}</td></tr>` : ''}
    ${Number(tax.igstAmount || 0) > 0 ? `<tr><td>IGST (${tax.igstRate}%)</td><td style="text-align:right;">${currency} ${Number(tax.igstAmount).toFixed(2)}</td></tr>` : ''}
    <tr class="grand"><td>Total</td><td style="text-align:right;">${currency} ${Number(invoice.amount).toFixed(2)}</td></tr>
  </table>
</body>
</html>`;
}
