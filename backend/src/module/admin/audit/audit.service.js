import * as auditRepository from './audit.repository.js';
import { createAuditLog } from '../../../lib/auditLogger.js';

/**
 * List audit logs with filters and pagination
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function listAuditLogs(query) {
  const { logs, total } = await auditRepository.findAuditLogs(query);

  const totalPages = Math.ceil(total / query.limit);
  const hasNextPage = query.page < totalPages;
  const hasPreviousPage = query.page > 1;

  return {
    logs,
    pagination: {
      total,
      page: query.page,
      limit: query.limit,
      totalPages,
      hasNextPage,
      hasPreviousPage,
    },
  };
}

/**
 * Get audit log details by ID
 * @param {string} auditLogId - Audit log ID
 * @returns {Promise<Object>}
 */
export async function getAuditLogDetails(auditLogId) {
  const log = await auditRepository.findAuditLogById(auditLogId);

  if (!log) {
    const error = new Error('Audit log not found');
    error.statusCode = 404;
    throw error;
  }

  // Format oldValues and newValues for better display
  return {
    ...log,
    oldValues: log.oldValues ? formatJsonForDisplay(log.oldValues) : null,
    newValues: log.newValues ? formatJsonForDisplay(log.newValues) : null,
  };
}

/**
 * Export audit logs in CSV or JSON format
 * @param {Object} query - Export parameters
 * @param {string} format - Export format (CSV or JSON)
 * @returns {Promise<{ data: string|Object, filename: string, contentType: string }>}
 */
export async function exportAuditLogs(query, format) {
  const logs = await auditRepository.exportAuditLogs({
    filters: query.filters || {},
    maxRecords: query.maxRecords || 10000,
  });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
  const filename = `audit-logs-${timestamp}.${format.toLowerCase()}`;

  if (format === 'JSON') {
    return {
      data: logs,
      filename,
      contentType: 'application/json',
    };
  }

  // Generate CSV
  const csvData = generateCSV(logs);

  return {
    data: csvData,
    filename,
    contentType: 'text/csv',
  };
}

/**
 * List security events with filters and pagination
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function listSecurityEvents(query) {
  const { events, total } = await auditRepository.findSecurityEvents(query);

  const totalPages = Math.ceil(total / query.limit);
  const hasNextPage = query.page < totalPages;
  const hasPreviousPage = query.page > 1;

  return {
    events,
    pagination: {
      total,
      page: query.page,
      limit: query.limit,
      totalPages,
      hasNextPage,
      hasPreviousPage,
    },
  };
}

/**
 * Get security event details by ID
 * @param {string} eventId - Security event ID
 * @returns {Promise<Object>}
 */
export async function getSecurityEventDetails(eventId) {
  const event = await auditRepository.findSecurityEventById(eventId);

  if (!event) {
    const error = new Error('Security event not found');
    error.statusCode = 404;
    throw error;
  }

  return {
    ...event,
    metadata: event.metadata ? formatJsonForDisplay(event.metadata) : null,
  };
}

/**
 * List failed login attempts with pattern detection
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function listFailedLoginAttempts(query) {
  const { attempts, total, aggregated } = await auditRepository.findFailedLoginAttempts(query);

  const totalPages = Math.ceil(total / query.limit);
  const hasNextPage = query.page < totalPages;
  const hasPreviousPage = query.page > 1;

  return {
    attempts,
    pagination: {
      total,
      page: query.page,
      limit: query.limit,
      totalPages,
      hasNextPage,
      hasPreviousPage,
    },
    aggregated: {
      topIPs: aggregated.topIPs,
      suspiciousPatterns: aggregated.topIPs.filter((ip) => ip.count >= 5),
    },
  };
}

/**
 * Helper: Format JSON for display (pretty-print)
 * @param {Object} json - JSON object
 * @returns {Object}
 */
function formatJsonForDisplay(json) {
  if (typeof json === 'string') {
    try {
      return JSON.parse(json);
    } catch {
      return json;
    }
  }
  return json;
}

/**
 * Helper: Generate CSV from audit logs
 * @param {Array} logs - Audit logs array
 * @returns {string}
 */
function generateCSV(logs) {
  if (logs.length === 0) {
    return 'id,adminId,adminName,adminEmail,companyId,action,entityType,entityId,ipAddress,userAgent,createdAt\n';
  }

  // CSV headers
  const headers = [
    'id',
    'adminId',
    'adminName',
    'adminEmail',
    'companyId',
    'action',
    'entityType',
    'entityId',
    'ipAddress',
    'userAgent',
    'createdAt',
  ];

  const csvRows = [headers.join(',')];

  // CSV rows
  for (const log of logs) {
    const row = [
      escapeCSV(log.id),
      escapeCSV(log.adminId || ''),
      escapeCSV(log.admin?.name || ''),
      escapeCSV(log.admin?.email || ''),
      escapeCSV(log.companyId || ''),
      escapeCSV(log.action),
      escapeCSV(log.entityType),
      escapeCSV(log.entityId || ''),
      escapeCSV(log.ipAddress || ''),
      escapeCSV(log.userAgent || ''),
      escapeCSV(log.createdAt.toISOString()),
    ];
    csvRows.push(row.join(','));
  }

  return csvRows.join('\n');
}

/**
 * Helper: Escape CSV values
 * @param {string} value - Value to escape
 * @returns {string}
 */
function escapeCSV(value) {
  if (value == null) return '';
  const stringValue = String(value);
  if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}
