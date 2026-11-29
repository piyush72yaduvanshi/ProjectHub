/**
 * Email Service & Reusable Templates
 * Uses Nodemailer over SMTP when configured, with safe non-secret dev fallback.
 */

import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let cachedTransporter = null;
const recentIdempotencyKeys = new Map();
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;

function pruneIdempotencyCache() {
  const now = Date.now();
  for (const [key, expiresAt] of recentIdempotencyKeys.entries()) {
    if (expiresAt <= now) recentIdempotencyKeys.delete(key);
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getTransporter() {
  if (!env.SMTP_HOST) return null;
  if (cachedTransporter) return cachedTransporter;

  cachedTransporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    ...(env.SMTP_USER && env.SMTP_PASS
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }
      : {}),
  });

  return cachedTransporter;
}

function wrapHtmlLayout({ title, bodyHtml, preheader = '' }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader)}</div>` : ''}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;">
          <tr>
            <td style="padding:20px 28px;background:#0f172a;color:#ffffff;font-size:18px;font-weight:700;letter-spacing:-0.01em;">
              ProjectHub
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:15px;line-height:1.6;color:#334155;">
              <h1 style="margin:0 0 16px;font-size:20px;color:#0f172a;">${escapeHtml(title)}</h1>
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
              This is an automated message from ${escapeHtml(env.PLATFORM_COMPANY_NAME)}.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Send email with retry and idempotency deduplication.
 * Never logs plaintext secrets or tokens.
 */
export async function sendEmail({ to, subject, html, text, idempotencyKey }) {
  if (!to || !subject) {
    return { sent: false, skipped: true, reason: 'INVALID_PARAMS' };
  }

  pruneIdempotencyCache();
  if (idempotencyKey && recentIdempotencyKeys.has(idempotencyKey)) {
    return { sent: false, deduplicated: true, idempotencyKey };
  }

  const transporter = getTransporter();
  if (!transporter) {
    if (env.NODE_ENV === 'production') {
      console.warn(`[EMAIL:WARN] SMTP_HOST is not configured; skipped email "${subject}" to ${to}`);
      return { sent: false, skipped: true, reason: 'SMTP_NOT_CONFIGURED' };
    }
    console.info(`[EMAIL:DEV_FALLBACK] to=${to} subject="${subject}"`);
    if (idempotencyKey) {
      recentIdempotencyKeys.set(idempotencyKey, Date.now() + IDEMPOTENCY_TTL_MS);
    }
    return { sent: false, devFallback: true };
  }

  const maxAttempts = 3;
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const info = await transporter.sendMail({
        from: env.SMTP_FROM,
        to,
        subject,
        text,
        html,
      });
      if (idempotencyKey) {
        recentIdempotencyKeys.set(idempotencyKey, Date.now() + IDEMPOTENCY_TTL_MS);
      }
      return { sent: true, messageId: info.messageId, attempt };
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
      }
    }
  }

  console.error(`[EMAIL:ERROR] Failed to send "${subject}" to ${to}: ${lastError?.message}`);
  return { sent: false, error: lastError?.message || 'SMTP_SEND_FAILED' };
}

export async function sendInvitationEmail({
  to,
  inviteeName,
  companyName,
  inviteToken,
  expiresAt,
  idempotencyKey,
}) {
  const inviteUrl = `${env.APP_URL}/accept-invitation?token=${encodeURIComponent(inviteToken)}`;
  const expiryText = expiresAt ? new Date(expiresAt).toUTCString() : '7 days';
  const safeName = escapeHtml(inviteeName || 'there');
  const safeCompany = escapeHtml(companyName || 'your workspace');

  const html = wrapHtmlLayout({
    title: `You are invited to ${companyName || 'ProjectHub'}`,
    preheader: `Join ${companyName || 'ProjectHub'} workspace`,
    bodyHtml: `
      <p>Hi ${safeName},</p>
      <p>You have been invited to join <strong>${safeCompany}</strong> on ProjectHub.</p>
      <p style="margin:24px 0;">
        <a href="${escapeHtml(inviteUrl)}" style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">
          Accept Invitation
        </a>
      </p>
      <p style="font-size:13px;color:#64748b;">This invitation expires on ${escapeHtml(expiryText)}. If you did not expect this invitation, you can safely ignore this email.</p>
    `,
  });

  const text = `Hi ${inviteeName || 'there'},\n\nYou have been invited to join ${companyName || 'ProjectHub'} on ProjectHub.\nAccept your invitation: ${inviteUrl}\nExpires: ${expiryText}\n`;

  return sendEmail({
    to,
    subject: `Invitation to join ${companyName || 'ProjectHub'}`,
    html,
    text,
    idempotencyKey,
  });
}

export async function sendPasswordResetEmail({
  to,
  userName,
  resetToken,
  expiresMinutes = 60,
  idempotencyKey,
}) {
  const resetUrl = `${env.APP_URL}/reset-password?token=${encodeURIComponent(resetToken)}`;
  const safeName = escapeHtml(userName || 'there');

  const html = wrapHtmlLayout({
    title: 'Reset your ProjectHub password',
    preheader: 'Password reset instructions',
    bodyHtml: `
      <p>Hi ${safeName},</p>
      <p>We received a request to reset your ProjectHub password. This link is valid for ${expiresMinutes} minutes and can be used once.</p>
      <p style="margin:24px 0;">
        <a href="${escapeHtml(resetUrl)}" style="display:inline-block;padding:12px 20px;background:#4f46e5;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">
          Reset Password
        </a>
      </p>
      <p style="font-size:13px;color:#64748b;">If you did not request a password reset, no changes were made to your account.</p>
    `,
  });

  const text = `Hi ${userName || 'there'},\n\nReset your ProjectHub password (valid ${expiresMinutes} minutes):\n${resetUrl}\n\nIf you did not request this, ignore this email.\n`;

  return sendEmail({
    to,
    subject: 'Reset your ProjectHub password',
    html,
    text,
    idempotencyKey,
  });
}

export async function sendSecurityAlertEmail({ to, userName, title, message, idempotencyKey }) {
  const html = wrapHtmlLayout({
    title: title || 'Security Notification',
    bodyHtml: `
      <p>Hi ${escapeHtml(userName || 'there')},</p>
      <p>${escapeHtml(message)}</p>
      <p style="font-size:13px;color:#64748b;">If you do not recognize this activity, please contact your workspace administrator immediately.</p>
    `,
  });
  const text = `Hi ${userName || 'there'},\n\n${title}: ${message}\n`;
  return sendEmail({ to, subject: `[ProjectHub Security] ${title}`, html, text, idempotencyKey });
}

export async function sendBillingEmail({
  to,
  companyName,
  subject,
  title,
  message,
  invoiceNumber,
  amount,
  currency = 'INR',
  idempotencyKey,
}) {
  const billingUrl = `${env.APP_URL}/workspace/billing`;
  const summaryRows = [
    companyName ? `<li><strong>Workspace:</strong> ${escapeHtml(companyName)}</li>` : '',
    invoiceNumber ? `<li><strong>Invoice:</strong> ${escapeHtml(invoiceNumber)}</li>` : '',
    amount != null ? `<li><strong>Amount:</strong> ${escapeHtml(currency)} ${escapeHtml(amount)}</li>` : '',
  ]
    .filter(Boolean)
    .join('');

  const html = wrapHtmlLayout({
    title,
    bodyHtml: `
      <p>${escapeHtml(message)}</p>
      ${summaryRows ? `<ul style="padding-left:18px;color:#334155;">${summaryRows}</ul>` : ''}
      <p style="margin:24px 0;">
        <a href="${escapeHtml(billingUrl)}" style="display:inline-block;padding:10px 18px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">
          View Billing Portal
        </a>
      </p>
    `,
  });

  const text = `${title}\n\n${message}\n${invoiceNumber ? `Invoice: ${invoiceNumber}\n` : ''}${amount != null ? `Amount: ${currency} ${amount}\n` : ''}Billing Portal: ${billingUrl}\n`;

  return sendEmail({ to, subject, html, text, idempotencyKey });
}
