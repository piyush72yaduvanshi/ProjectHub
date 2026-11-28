/**
 * Billing Controller
 * HTTP handlers for invoice and payment management
 */

import * as billingService from './billing.service.js';
import { successResponse } from '../../../utils/response.js';

/**
 * List invoices handler
 * GET /api/v1/admin/billing/invoices
 */
export async function listInvoicesHandler(req, reply) {
  try {
    const result = await billingService.listInvoices(req.query);
    return reply.code(200).send(
      successResponse(result, 'Invoices retrieved successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: error.errors,
      });
    }
    throw error;
  }
}

/**
 * Get invoice details handler
 * GET /api/v1/admin/billing/invoices/:id
 */
export async function getInvoiceDetailsHandler(req, reply) {
  try {
    const invoice = await billingService.getInvoiceDetails(req.params.id);
    return reply.code(200).send(
      successResponse({ invoice }, 'Invoice details retrieved successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.statusCode === 404) {
      return reply.code(404).send({
        success: false,
        code: 'NOT_FOUND',
        message: error.message,
      });
    }
    if (error.message.includes('Invalid invoice ID format')) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: error.message,
      });
    }
    throw error;
  }
}

/**
 * Update invoice status handler
 * PATCH /api/v1/admin/billing/invoices/:id/status
 */
export async function updateInvoiceStatusHandler(req, reply) {
  try {
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      adminId: req.admin.id,
    };

    const invoice = await billingService.updateInvoiceStatus(
      req.admin.id,
      req.params.id,
      req.body.status,
      context
    );

    return reply.code(200).send(
      successResponse({ invoice }, 'Invoice status updated successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.statusCode === 404) {
      return reply.code(404).send({
        success: false,
        code: 'NOT_FOUND',
        message: error.message,
      });
    }
    if (error.statusCode === 409) {
      return reply.code(409).send({
        success: false,
        code: 'CONFLICT',
        message: error.message,
      });
    }
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        errors: error.errors,
      });
    }
    throw error;
  }
}

/**
 * List payments handler
 * GET /api/v1/admin/billing/payments
 */
export async function listPaymentsHandler(req, reply) {
  try {
    const result = await billingService.listPayments(req.query);
    return reply.code(200).send(
      successResponse(result, 'Payments retrieved successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: error.errors,
      });
    }
    throw error;
  }
}

/**
 * Get payment details handler
 * GET /api/v1/admin/billing/payments/:id
 */
export async function getPaymentDetailsHandler(req, reply) {
  try {
    const payment = await billingService.getPaymentDetails(req.params.id);
    return reply.code(200).send(
      successResponse({ payment }, 'Payment details retrieved successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.statusCode === 404) {
      return reply.code(404).send({
        success: false,
        code: 'NOT_FOUND',
        message: error.message,
      });
    }
    if (error.message.includes('Invalid payment ID format')) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: error.message,
      });
    }
    throw error;
  }
}

/**
 * Refund payment handler
 * POST /api/v1/admin/billing/payments/:id/refund
 */
export async function refundPaymentHandler(req, reply) {
  try {
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      adminId: req.admin.id,
    };

    const payment = await billingService.refundPayment(
      req.admin.id,
      req.params.id,
      req.body,
      context
    );

    return reply.code(201).send(
      successResponse({ payment }, 'Payment refunded successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.statusCode === 404) {
      return reply.code(404).send({
        success: false,
        code: 'NOT_FOUND',
        message: error.message,
      });
    }
    if (error.statusCode === 409) {
      return reply.code(409).send({
        success: false,
        code: 'CONFLICT',
        message: error.message,
      });
    }
    if (error.statusCode === 400 || error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: error.message || 'Invalid request body',
        errors: error.errors,
      });
    }
    throw error;
  }
}

/**
 * Get failed payments report handler
 * GET /api/v1/admin/billing/reports/failed-payments
 */
export async function getFailedPaymentsReportHandler(req, reply) {
  try {
    const report = await billingService.getFailedPaymentsReport(req.query);
    return reply.code(200).send(
      successResponse(report, 'Failed payments report retrieved successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: error.errors,
      });
    }
    throw error;
  }
}

/**
 * Get revenue analytics handler
 * GET /api/v1/admin/billing/analytics/revenue
 */
export async function getRevenueAnalyticsHandler(req, reply) {
  try {
    const analytics = await billingService.getRevenueAnalytics(req.query);
    return reply.code(200).send(
      successResponse(analytics, 'Revenue analytics retrieved successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: error.errors,
      });
    }
    throw error;
  }
}

/**
 * Get outstanding invoices handler
 * GET /api/v1/admin/billing/invoices/outstanding
 */
export async function getOutstandingInvoicesHandler(req, reply) {
  try {
    const result = await billingService.getOutstandingInvoices(req.query);
    return reply.code(200).send(
      successResponse(result, 'Outstanding invoices retrieved successfully')
    );
  } catch (error) {
    req.log.error(error);
    if (error.name === 'ZodError') {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: error.errors,
      });
    }
    throw error;
  }
}
