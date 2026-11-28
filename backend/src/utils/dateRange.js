/**
 * Consistent UTC Date Range Parser & Safe CSV Exporter
 */

export function resolveDateRange({ range = '30d', dateFrom, dateTo } = {}) {
  const now = new Date();
  const end = dateTo ? new Date(dateTo) : now;
  let start;

  switch (String(range || '30d').toLowerCase()) {
    case 'today':
      start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
      break;
    case '7d':
      start = new Date(now.getTime() - 7 * 86400000);
      break;
    case '90d':
      start = new Date(now.getTime() - 90 * 86400000);
      break;
    case 'month':
      start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
      break;
    case 'prev_month': {
      const y = now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
      const m = now.getUTCMonth() === 0 ? 11 : now.getUTCMonth() - 1;
      start = new Date(Date.UTC(y, m, 1, 0, 0, 0));
      const prevEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
      return { start, end: prevEnd, range: 'prev_month' };
    }
    case 'year':
      start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0));
      break;
    case 'custom':
      start = dateFrom ? new Date(dateFrom) : new Date(now.getTime() - 30 * 86400000);
      break;
    case '30d':
    default:
      start = new Date(now.getTime() - 30 * 86400000);
      break;
  }

  return { start, end, range: String(range || '30d').toLowerCase() };
}

/**
 * Prevent CSV formula injection (=, +, -, @, \t, \r) and escape quotes.
 */
export function csvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function toCsv(headers, rows) {
  const headLine = headers.map(csvCell).join(',');
  const bodyLines = rows.map((row) => row.map(csvCell).join(','));
  return [headLine, ...bodyLines].join('\n');
}
