import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  toMinorUnits,
  fromMinorUnits,
  calculateGstBreakdown,
  calculateProration,
  isValidGstin,
  renderInvoiceHtml,
} from '../src/utils/billingMath.js';
import {
  signSandboxCheckout,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from '../src/module/billing/paymentGateway.js';
import { sendEmail } from '../src/utils/email.js';

test('Decimal-safe minor units avoid floating-point drift', () => {
  assert.equal(toMinorUnits(19.99), 1999);
  assert.equal(fromMinorUnits(1999), 19.99);
  assert.equal(toMinorUnits(0.1) + toMinorUnits(0.2), 30);
});

test('Indian GST intra-state splits evenly into CGST + SGST', () => {
  const gst = calculateGstBreakdown({
    baseAmount: 1000,
    gstRate: 18,
    sellerStateCode: '27',
    buyerGstin: '27AABCU9603R1ZM',
  });
  assert.equal(gst.supplyType, 'INTRA_STATE');
  assert.equal(gst.cgstAmount, 90);
  assert.equal(gst.sgstAmount, 90);
  assert.equal(gst.igstAmount, 0);
  assert.equal(gst.taxAmount, 180);
  assert.equal(gst.totalAmount, 1180);
});

test('Indian GST inter-state applies IGST', () => {
  const gst = calculateGstBreakdown({
    baseAmount: 999,
    gstRate: 18,
    sellerStateCode: '27',
    buyerStateCode: '29',
  });
  assert.equal(gst.supplyType, 'INTER_STATE');
  assert.equal(gst.cgstAmount, 0);
  assert.equal(gst.sgstAmount, 0);
  assert.equal(gst.igstAmount, 179.82);
  assert.equal(gst.totalAmount, 1178.82);
});

test('GSTIN validator accepts valid format and rejects invalid', () => {
  assert.equal(isValidGstin('27AABCU9603R1ZM'), true);
  assert.equal(isValidGstin('INVALID_GSTIN'), false);
});

test('Proration computes remaining ratio and net amount accurately', () => {
  const start = new Date('2026-01-01T00:00:00Z');
  const end = new Date('2026-01-31T00:00:00Z');
  const mid = new Date('2026-01-16T00:00:00Z');
  const p = calculateProration({
    currentPlanPrice: 1000,
    newPlanPrice: 2000,
    periodStart: start,
    periodEnd: end,
    now: mid,
  });
  assert.equal(p.remainingRatio, 0.5);
  assert.equal(p.unusedCredit, 500);
  assert.equal(p.proratedCharge, 1000);
  assert.equal(p.netAmount, 500);
});

test('Razorpay sandbox checkout HMAC-SHA256 verification succeeds and rejects tampering', () => {
  const orderId = 'order_sbx_12345';
  const paymentId = 'pay_sbx_67890';
  const sig = signSandboxCheckout({ orderId, paymentId });

  assert.equal(verifyCheckoutSignature({ orderId, paymentId, signature: sig }), true);
  assert.equal(verifyCheckoutSignature({ orderId, paymentId: 'pay_tampered', signature: sig }), false);
  assert.equal(verifyCheckoutSignature({ orderId, paymentId, signature: 'bad_sig' }), false);
});

test('Razorpay webhook HMAC-SHA256 verification succeeds and rejects invalid signature', () => {
  const rawBody = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1' } } } });
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || 'projecthub_razorpay_sandbox_secret';
  const sig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  assert.equal(verifyWebhookSignature({ rawBody, signature: sig }), true);
  assert.equal(verifyWebhookSignature({ rawBody, signature: 'wrong_signature' }), false);
});

test('renderInvoiceHtml includes GSTIN, invoice number, and GST lines', () => {
  const html = renderInvoiceHtml({
    id: 'inv-1',
    invoiceNumber: 'INV-202611-123456',
    status: 'PAID',
    amount: 1180,
    currency: 'INR',
    issuedAt: '2026-11-28T00:00:00Z',
    company: { name: 'Acme Corp' },
    items: [{ description: 'Pro Plan (MONTHLY)', quantity: 1, unitPrice: 1000, amount: 1000 }],
    metadata: {
      gst: {
        subtotal: 1000,
        cgstRate: 9,
        sgstRate: 9,
        cgstAmount: 90,
        sgstAmount: 90,
        sellerGstin: '27AABCP1234F1Z5',
        buyerGstin: '27AABCU9603R1ZM',
        supplyType: 'INTRA_STATE',
      },
    },
  });
  assert.match(html, /INV-202611-123456/);
  assert.match(html, /CGST \(9%\)/);
  assert.match(html, /27AABCU9603R1ZM/);
});

test('sendEmail deduplicates repeated idempotencyKey in dev fallback', async () => {
  const key = `test-dedupe-${Date.now()}`;
  const first = await sendEmail({ to: 'a@example.com', subject: 'Hello', text: 'Hi', idempotencyKey: key });
  const second = await sendEmail({ to: 'a@example.com', subject: 'Hello', text: 'Hi', idempotencyKey: key });
  assert.equal(first.devFallback || first.sent, true);
  assert.equal(second.deduplicated, true);
});
