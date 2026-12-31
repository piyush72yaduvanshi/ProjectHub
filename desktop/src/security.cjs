'use strict';
const crypto = require('node:crypto');
const MAX_ORIGIN_LENGTH = 512;
const controls = /[\u0000-\u0020\u007f\\]/u;
function parseURL(value, max = 4096) {
  if (typeof value !== 'string' || !value.length || value.length > max || controls.test(value)) throw Error('Invalid URL.');
  let url;
  try { url = new URL(value); } catch { throw Error('Enter a valid HTTPS address.'); }
  if (url.username || url.password) throw Error('Credentials in URLs are not permitted.');
  return url;
}
function normalizeOrigin(value, { allowTestLoopback = false } = {}) {
  const raw = typeof value === 'string' ? value.trim() : value;
  const url = parseURL(raw, MAX_ORIGIN_LENGTH);
  const test = allowTestLoopback && url.protocol === 'http:' && url.hostname === '127.0.0.1' && Boolean(url.port);
  if (url.protocol !== 'https:' && !test) throw Error('Use the HTTPS address of your organization’s ProjectHub server.');
  if (!url.hostname || url.pathname !== '/' || url.search || url.hash || !/^https?:\/\/[^/?#]+\/?$/i.test(raw)) throw Error('Enter only the server address (no path, query, or fragment).');
  return url.origin;
}
function samePortal(value, origin) {
  try {
    const url = parseURL(value);
    return (url.protocol === 'https:' || (url.protocol === 'http:' && origin.startsWith('http://127.0.0.1:'))) && url.origin === origin;
  } catch { return false; }
}
function safeExternal(value) {
  try {
    const url = parseURL(value);
    return url.protocol === 'https:' && url.hostname ? url.href : null;
  } catch { return null; }
}
function allowedDownload(value, origin) {
  if (samePortal(value, origin)) return true;
  try { const url = parseURL(value); return url.protocol === 'blob:' && url.origin === origin; } catch { return false; }
}
function portalPartition(origin) {
  return 'persist:projecthub-' + crypto.createHash('sha256').update(origin).digest('hex');
}
function clipboardWriteOnly(permission, requestingOrigin, origin) {
  return permission === 'clipboard-sanitized-write' && samePortal(requestingOrigin, origin);
}
module.exports = { normalizeOrigin, samePortal, safeExternal, allowedDownload, portalPartition, clipboardWriteOnly };
