/**
 * Payment Gateway Abstraction & Razorpay Provider
 * Supports live/test Razorpay API when keys are configured via env,
 * and deterministic local sandbox mode in non-production when keys are unset.
 */

import crypto from 'crypto';
import { env } from '../../config/env.js';
import { toMinorUnits } from '../../utils/billingMath.js';

const SANDBOX_FALLBACK_SECRET = 'projecthub_razorpay_sandbox_secret';

function getKeySecret() {
  if (env.RAZORPAY_KEY_SECRET) return env.RAZORPAY_KEY_SECRET;
  if (env.NODE_ENV !== 'production') return SANDBOX_FALLBACK_SECRET;
  throw new Error('RAZORPAY_KEY_SECRET is required in production');
}

function getWebhookSecret() {
  if (env.RAZORPAY_WEBHOOK_SECRET) return env.RAZORPAY_WEBHOOK_SECRET;
  if (env.RAZORPAY_KEY_SECRET) return env.RAZORPAY_KEY_SECRET;
  if (env.NODE_ENV !== 'production') return SANDBOX_FALLBACK_SECRET;
  throw new Error('RAZORPAY_WEBHOOK_SECRET is required in production');
}

export function isLiveGatewayConfigured() {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

export function getPublicGatewayConfig() {
  return {
    provider: 'RAZORPAY',
    mode: isLiveGatewayConfigured() ? 'RAZORPAY_API' : 'SANDBOX_LOCAL',
    keyId: env.RAZORPAY_KEY_ID || (env.NODE_ENV !== 'production' ? 'rzp_test_sandbox_local' : null),
  };
}

/**
 * Create a payment order on Razorpay (or local sandbox in non-production).
 */
export async function createPaymentOrder({ amount, currency = 'INR', receipt, notes = {} }) {
  const amountInSubunits = toMinorUnits(amount);
  if (amountInSubunits <= 0) {
    throw new Error('Order amount must be greater than zero');
  }

  if (isLiveGatewayConfigured()) {
    const authHeader = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountInSubunits,
        currency,
        receipt: String(receipt || '').slice(0, 40),
        notes,
      }),
    });

    const body = await res.json();
    if (!res.ok) {
      const err = new Error(body?.error?.description || 'Failed to create Razorpay order');
      err.statusCode = 502;
      err.code = 'PAYMENT_GATEWAY_ERROR';
      throw err;
    }

    return {
      provider: 'RAZORPAY',
      mode: 'RAZORPAY_API',
      orderId: body.id,
      amount: amountInSubunits,
      currency: body.currency,
      keyId: env.RAZORPAY_KEY_ID,
      raw: body,
    };
  }

  if (env.NODE_ENV === 'production') {
    const err = new Error('Razorpay credentials are not configured');
    err.statusCode = 503;
    err.code = 'GATEWAY_NOT_CONFIGURED';
    throw err;
  }

  const orderId = `order_sbx_${crypto.randomBytes(10).toString('hex')}`;
  return {
    provider: 'RAZORPAY',
    mode: 'SANDBOX_LOCAL',
    orderId,
    amount: amountInSubunits,
    currency,
    keyId: 'rzp_test_sandbox_local',
    raw: { id: orderId, amount: amountInSubunits, currency, receipt, notes, status: 'created' },
  };
}

/**
 * Timing-safe HMAC-SHA256 verification for Razorpay checkout signature.
 */
export function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  if (!orderId || !paymentId || !signature) return false;
  const secret = getKeySecret();
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const sigBuf = Buffer.from(String(signature), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Generate a valid checkout signature for local sandbox testing (non-production only).
 */
export function signSandboxCheckout({ orderId, paymentId }) {
  if (env.NODE_ENV === 'production') {
    throw new Error('Sandbox signing is disabled in production');
  }
  const secret = getKeySecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

/**
 * Timing-safe HMAC-SHA256 verification for Razorpay webhook signature.
 */
export function verifyWebhookSignature({ rawBody, signature }) {
  if (!rawBody || !signature) return false;
  const secret = getWebhookSecret();
  const payload = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  const sigBuf = Buffer.from(String(signature), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Refund a captured payment via Razorpay API (or sandbox fallback in non-production).
 */
export async function issueGatewayRefund({ providerPaymentId, amount, notes = {} }) {
  const amountInSubunits = toMinorUnits(amount);
  if (isLiveGatewayConfigured() && providerPaymentId && !providerPaymentId.startsWith('pay_sbx_')) {
    const authHeader = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(providerPaymentId)}/refund`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ amount: amountInSubunits, notes }),
    });
    const body = await res.json();
    if (!res.ok) {
      const err = new Error(body?.error?.description || 'Gateway refund failed');
      err.statusCode = 502;
      err.code = 'PAYMENT_GATEWAY_ERROR';
      throw err;
    }
    return { providerRefundId: body.id, mode: 'RAZORPAY_API', raw: body };
  }

  return {
    providerRefundId: `rfnd_sbx_${crypto.randomBytes(8).toString('hex')}`,
    mode: 'SANDBOX_LOCAL',
  };
}
