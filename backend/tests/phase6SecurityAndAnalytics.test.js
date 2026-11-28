import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDateRange, csvCell, toCsv } from '../src/utils/dateRange.js';

test('resolveDateRange supports today, 7d, 30d, 90d, month, prev_month, year, custom', () => {
  for (const range of ['today', '7d', '30d', '90d', 'month', 'prev_month', 'year']) {
    const res = resolveDateRange({ range });
    assert.ok(res.start instanceof Date && !isNaN(res.start.getTime()));
    assert.ok(res.end instanceof Date && !isNaN(res.end.getTime()));
    assert.ok(res.start <= res.end);
  }
  const custom = resolveDateRange({
    range: 'custom',
    dateFrom: '2026-01-01T00:00:00Z',
    dateTo: '2026-01-15T00:00:00Z',
  });
  assert.equal(custom.start.toISOString(), '2026-01-01T00:00:00.000Z');
  assert.equal(custom.end.toISOString(), '2026-01-15T00:00:00.000Z');
});

test('csvCell neutralizes formula injection prefixes (=, +, -, @)', () => {
  assert.equal(csvCell('=CMD()'), `"'=CMD()"`);
  assert.equal(csvCell('+1+1'), `"'+1+1"`);
  assert.equal(csvCell('-100'), `"'-100"`);
  assert.equal(csvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(csvCell('Normal "Text"'), `'"Normal ""Text"""'`.slice(1, -1));
});

test('toCsv formats headers and rows cleanly', () => {
  const csv = toCsv(['Name', 'Amount'], [['Acme', 100]]);
  assert.equal(csv, '"Name","Amount"\n"Acme","100"');
});
