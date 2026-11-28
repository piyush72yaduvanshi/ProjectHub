import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { hashApiKey, signWebhookPayload } from '../src/module/tenant/integrations/integrations.routes.js';

test('hashApiKey produces deterministic SHA-256 hex digest without plaintext', () => {
  const raw = 'phk_test_secret_123';
  const digest = hashApiKey(raw);
  assert.equal(digest.length, 64);
  assert.notEqual(digest, raw);
  assert.equal(digest, crypto.createHash('sha256').update(raw).digest('hex'));
});

test('signWebhookPayload produces valid HMAC-SHA256 signature', () => {
  const secret = 'whsec_test_abc';
  const payload = { event: 'PROJECT_CREATED', projectId: 'p1' };
  const sig = signWebhookPayload(secret, payload);
  const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
  assert.equal(sig, expected);
});
