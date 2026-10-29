/**
 * Billing Service
 * Business logic for invoice and payment management
 */

import * as billingRepository from './billing.repository.js';
import {
  listInvoicesQuerySchema,
  invoiceStatusSchema,
  listPaymentsQuerySchema,
  refundPaymentSchema,
  revenueAnalyticsQuerySchema,
  failedPaymentsReportQuerySchema,
  outstandingInvoicesQuerySchema,
} from '../../../validators/admin.validator.js';

// UUID validation regex
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Valid invoice status transitions
const INVOICE_STATUS_TRANSITIONS = {
  DRAFT: ['OPEN', 'VOID'],
  OPEN: ['PAID', 'VOID', 'UNCOLLECTIBLE'],
  PAID: ['VOID'],
  VOID: [],
  UNCOLLECTIBLE: ['VOID'],
  FAILED: ['OPEN', 'VOID'],
};

/**
 * List invoices with pagination and filters
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function listInvoices(query) {
  // Validate query parameters
  const validatedQuery = listInvoicesQuerySchema.parse(query);

  const { invoices, total } = await billingRepository.findInvoices(validatedQuery);

  const totalPages = Math.ceil(total / validatedQuery.limit);

  return {
    invoices,
    pagination: {
      page: validatedQuery.page,
      limit: validatedQuery.limit,
      total,
      totalPages,
    },
  };
}

/**
 * Get invoice details by ID
 * @param {string} invoiceId - Invoice UUID
 * @returns {Promise<Object>}
 */
export async function getInvoiceDetails(invoiceId) {
  // Validate UUID
  if (!UUID_REGEX.test(invoiceId)) {
    throw new Error('Invalid invoice ID format');
  }

  const invoice = await billingRepository.findInvoiceById(invoiceId);

  if (!invoice) {
    const error = new Error('Invoice not found');
    error.statusCode = 404;
    throw error;
  }

  // Calculate totals
  const subtotal = invoice.items.reduce((sum, item) => sum + parseFloat(item.amount), 0);
  const totalPaid = invoice.payments
    .filter((p) => p.status === 'SUCCESS')
    .reduce((sum, p) => sum + parseFloat(p.amount), 0);

  return {
    ...invoice,
    calculatedTotals: {
      subtotal,
      total: parseFloat(invoice.amount),
      totalPaid,
      balance: parseFloat(invoice.amount) - totalPaid,
    },
  };
}

/**
 * Update invoice status
 * @param {string} adminId - Admin user ID
 * @param {string} invoiceId - Invoice UUID
 * @param {string} status - New status
 * @param {Object} context - Request context
 * @returns {Promise<Object>}
 */
export async function updateInvoiceStatus(adminId, invoiceId, status, context) {
  // Validate UUID
  if (!UUID_REGEX.test(invoiceId)) {
    throw new Error('Invalid invoice ID format');
  }

  // Validate status
  const validatedData = invoiceStatusSchema.parse({ status });

  // Get current invoice
  const currentInvoice = await billingRepository.findInvoiceById(invoiceId);

  if (!currentInvoice) {
    const error = new Error('Invoice not found');
    error.statusCode = 404;
    throw error;
  }

  // Validate status transition
  const allowedTransitions = INVOICE_STATUS_TRANSITIONS[currentInvoice.status] || [];
  if (!allowedTransitions.includes(validatedData.status)) {
    const error = new Error(
      `Cannot transition from ${currentInvoice.status} to ${validatedData.status}`
    );
    error.statusCode = 409;
    throw error;
  }

  // Update invoice status
  const auditData = {
    adminId,
    action: 'INVOICE_STATUS_UPDATED',
    entityType: 'Invoice',
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  };

  const updatedInvoice = await billingRepository.updateInvoiceStatus(
    invoiceId,
    validatedData.status,
    auditData
  );

  return updatedInvoice;
}

/**
 * List payments with pagination and filters
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function listPayments(query) {
  // Validate query parameters
  const validatedQuery = listPaymentsQuerySchema.parse(query);

  const { payments, total } = await billingRepository.findPayments(validatedQuery);

  const totalPages = Math.ceil(total / validatedQuery.limit);

  return {
    payments,
    pagination: {
      page: validatedQuery.page,
      limit: validatedQuery.limit,
      total,
      totalPages,
    },
  };
}

/**
 * Get payment details by ID
 * @param {string} paymentId - Payment UUID
 * @returns {Promise<Object>}
 */
export async function getPaymentDetails(paymentId) {
  // Validate UUID
  if (!UUID_REGEX.test(paymentId)) {
    throw new Error('Invalid payment ID format');
  }

  const payment = await billingRepository.findPaymentById(paymentId);

  if (!payment) {
    const error = new Error('Payment not found');
    error.statusCode = 404;
    throw error;
  }

  return payment;
}

/**
 * Refund a payment
 * @param {string} adminId - Admin user ID
 * @param {string} paymentId - Payment UUID
 * @param {Object} refundData - Refund data (amount, reason, metadata)
 * @param {Object} context - Request context
 * @returns {Promise<Object>}
 */
export async function refundPayment(adminId, paymentId, refundData, context) {
  // Validate UUID
  if (!UUID_REGEX.test(paymentId)) {
    throw new Error('Invalid payment ID format');
  }

  // Validate refund data
  const validatedData = refundPaymentSchema.parse(refundData);

  // Get payment details
  const payment = await billingRepository.findPaymentById(paymentId);

  if (!payment) {
    const error = new Error('Payment not found');
    error.statusCode = 404;
    throw error;
  }

  // Validate payment status
  if (payment.status !== 'SUCCESS' && payment.status !== 'PARTIALLY_REFUNDED') {
    const error = new Error('Only successful or partially refunded payments can be refunded');
    error.statusCode = 409;
    throw error;
  }

  // Validate refund amount
  const alreadyRefunded = parseFloat(payment.metadata?.refundedAmount || 0);
  const totalAmount = parseFloat(payment.amount);
  const maxRefundable = totalAmount - alreadyRefunded;

  if (validatedData.amount > maxRefundable) {
    const error = new Error(
      `Refund amount (${validatedData.amount}) exceeds refundable amount (${maxRefundable})`
    );
    error.statusCode = 400;
    throw error;
  }

  // Create refund
  const auditData = {
    adminId,
    action: 'PAYMENT_REFUNDED',
    entityType: 'Payment',
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  };

  const refundedPayment = await billingRepository.createRefund(
    paymentId,
    validatedData.amount,
    validatedData.reason,
    validatedData.metadata || {},
    auditData
  );

  return refundedPayment;
}

/**
 * Get failed payments report
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getFailedPaymentsReport(query) {
  // Validate query parameters
  const validatedQuery = failedPaymentsReportQuerySchema.parse(query);

  const report = await billingRepository.getFailedPaymentsReport(validatedQuery);

  return report;
}

/**
 * Get revenue analytics
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getRevenueAnalytics(query) {
  // Validate query parameters
  const validatedQuery = revenueAnalyticsQuerySchema.parse(query);

  const revenueData = await billingRepository.getRevenueAnalytics(validatedQuery);

  // Calculate growth rate
  const totalRevenue = revenueData.reduce((sum, period) => sum + period.totalRevenue, 0);
  const totalPayments = revenueData.reduce((sum, period) => sum + period.paymentCount, 0);
  const averageRevenuePerPayment = totalPayments > 0 ? totalRevenue / totalPayments : 0;

  // Calculate MRR and ARR (simplified)
  const daysInPeriod = (new Date(validatedQuery.dateTo) - new Date(validatedQuery.dateFrom)) / (1000 * 60 * 60 * 24);
  const avgDailyRevenue = daysInPeriod > 0 ? totalRevenue / daysInPeriod : 0;
  const mrr = avgDailyRevenue * 30;
  const arr = mrr * 12;

  return {
    revenueByPeriod: revenueData,
    summary: {
      totalRevenue,
      totalPayments,
      averageRevenuePerPayment,
      estimatedMRR: mrr,
      estimatedARR: arr,
    },
  };
}

/**
 * Get outstanding invoices
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getOutstandingInvoices(query) {
  // Validate query parameters
  const validatedQuery = outstandingInvoicesQuerySchema.parse(query);

  const { invoices, total, agingSummary } = await billingRepository.getOutstandingInvoices(validatedQuery);

  const totalPages = Math.ceil(total / validatedQuery.limit);

  return {
    invoices,
    pagination: {
      page: validatedQuery.page,
      limit: validatedQuery.limit,
      total,
      totalPages,
    },
    agingSummary,
    totalOutstanding: Object.values(agingSummary).reduce((sum, amount) => sum + amount, 0),
  };
}
