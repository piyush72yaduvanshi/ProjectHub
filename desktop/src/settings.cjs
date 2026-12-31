'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { normalizeOrigin } = require('./security.cjs');
const filename = dir => path.join(dir, 'desktop-settings.json');
async function readSettings(dir, options = {}) {
  let data;
  try {
    const file = filename(dir);
    if ((await fs.stat(file)).size > 4096) throw Error('Settings file is too large.');
    data = JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw Error('Desktop settings could not be read. Enter a trusted server address again.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).sort().join(',') !== 'origin,version' || data.version !== 1) throw Error('Desktop settings are invalid.');
  return { version: 1, origin: normalizeOrigin(data.origin, options) };
}
async function writeSettings(dir, address, options = {}) {
  const origin = normalizeOrigin(address, options);
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const target = filename(dir), temporary = path.join(dir, '.desktop-settings-' + randomUUID() + '.tmp');
  try {
    await fs.writeFile(temporary, JSON.stringify({ version: 1, origin }) + '\n', { mode: 0o600, flag: 'wx' });
    await fs.rename(temporary, target);
  } finally { await fs.rm(temporary, { force: true }); }
  return { version: 1, origin };
}
async function deleteSettings(dir) { await fs.rm(filename(dir), { force: true }); }
module.exports = { readSettings, writeSettings, deleteSettings };
