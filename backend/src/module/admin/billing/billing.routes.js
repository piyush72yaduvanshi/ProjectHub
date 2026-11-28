/**
 * Billing Routes
 * Routes for admin billing and payment management
 */

import * as billingController from './billing.controller.js';
import { prisma } from '../../../config/prisma.js';
import { renderInvoiceHtml } from '../../../utils/billingMath.js';
import { runBillingLifecycleJobs } from '../../../jobs/billingJobs.js';
import { successResponse, errorResponse } from '../../../utils/response.js';

export default async function billingRoutes(fastify, options) {
  /**
   * SA-037: GET /api/v1/admin/billing/invoices/outstanding
   * Get outstanding invoices report
   * IMPORTANT: Must be defined BEFORE /:id route to avoid path collision
   */
  fastify.get('/invoices/outstanding', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Billing'],
      summary: 'Get outstanding invoices',
      description: 'Get list of outstanding (unpaid) invoices with aging analysis',
      querystring: {
        type: 'object',
        properties: {
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Filter by company ID',
          },
          overdueOnly: {
            type: 'boolean',
            default: false,
            description: 'Show only overdue invoices',
          },
          page: {
            type: 'integer',
            minimum: 1,
            default: 1,
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: 10,
          },
        },
      },
      response: {
        200: {
          description: 'Outstanding invoices retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object', additionalProperties: true },
          },
        },
      },
    },
    handler: billingController.getOutstandingInvoicesHandler,
  });

  /**
   * SA-038: GET /api/v1/admin/billing/invoices
   * List invoices with filters
   */
  fastify.get('/invoices', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Billing'],
      summary: 'List invoices',
      description: 'Get paginated list of invoices with filters',
      querystring: {
        type: 'object',
        properties: {
          page: {
            type: 'integer',
            minimum: 1,
            default: 1,
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: 10,
          },
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Filter by company ID',
          },
          subscriptionId: {
            type: 'string',
            format: 'uuid',
            description: 'Filter by subscription ID',
          },
          status: {
            type: 'string',
            enum: ['DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE', 'FAILED'],
            description: 'Filter by status',
          },
          dateFrom: {
            type: 'string',
            format: 'date-time',
            description: 'Filter by date from',
          },
          dateTo: {
            type: 'string',
            format: 'date-time',
            description: 'Filter by date to',
          },
          sortBy: {
            type: 'string',
            enum: ['createdAt', 'amount', 'status', 'issuedAt', 'dueAt'],
            default: 'createdAt',
          },
          sortOrder: {
            type: 'string',
            enum: ['asc', 'desc'],
            default: 'desc',
          },
        },
      },
      response: {
        200: {
          description: 'Invoices retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object', additionalProperties: true },
          },
        },
      },
    },
    handler: billingController.listInvoicesHandler,
  });

  /**
   * SA-039: GET /api/v1/admin/billing/invoices/:id
   * Get invoice details
   */
  fastify.get('/invoices/:id', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Billing'],
      summary: 'Get invoice details',
      description: 'Get full details of an invoice including items and payments',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Invoice ID',
          },
        },
      },
      response: {
        200: {
          description: 'Invoice details retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object', additionalProperties: true },
          },
        },
        404: {
          description: 'Invoice not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'NOT_FOUND' },
            message: { type: 'string' },
          },
        },
      },
    },
    handler: billingController.getInvoiceDetailsHandler,
  });

  /**
   * SA-040: PATCH /api/v1/admin/billing/invoices/:id/status
   * Update invoice status
   */
  fastify.patch('/invoices/:id/status', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Billing'],
      summary: 'Update invoice status',
      description: 'Update the status of an invoice (e.g., mark as paid or void)',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Invoice ID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['status'],
        properties: {
          status: {
            type: 'string',
            enum: ['DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE', 'FAILED'],
            description: 'New invoice status',
          },
        },
      },
      response: {
        200: {
          description: 'Invoice status updated successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object', additionalProperties: true },
          },
        },
        404: {
          description: 'Invoice not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'NOT_FOUND' },
            message: { type: 'string' },
          },
        },
        409: {
          description: 'Invalid status transition',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'CONFLICT' },
            message: { type: 'string' },
          },
        },
      },
    },
    handler: billingController.updateInvoiceStatusHandler,
  });

  /**
   * SA-041: GET /api/v1/admin/billing/payments
   * List payments with filters
   */
  fastify.get('/payments', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Billing'],
      summary: 'List payments',
      description: 'Get paginated list of payments with filters',
      querystring: {
        type: 'object',
        properties: {
          page: {
            type: 'integer',
            minimum: 1,
            default: 1,
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: 10,
          },
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Filter by company ID',
          },
          invoiceId: {
            type: 'string',
            format: 'uuid',
            description: 'Filter by invoice ID',
          },
          status: {
            type: 'string',
            enum: ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'],
            description: 'Filter by status',
          },
          dateFrom: {
            type: 'string',
            format: 'date-time',
            description: 'Filter by date from',
          },
          dateTo: {
            type: 'string',
            format: 'date-time',
            description: 'Filter by date to',
          },
          sortBy: {
            type: 'string',
            enum: ['createdAt', 'amount', 'status', 'paidAt'],
            default: 'createdAt',
          },
          sortOrder: {
            type: 'string',
            enum: ['asc', 'desc'],
            default: 'desc',
          },
        },
      },
      response: {
        200: {
          description: 'Payments retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object', additionalProperties: true },
          },
        },
      },
    },
    handler: billingController.listPaymentsHandler,
  });

  /**
   * SA-042: GET /api/v1/admin/billing/payments/:id
   * Get payment details
   */
  fastify.get('/payments/:id', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Billing'],
      summary: 'Get payment details',
      description: 'Get full details of a payment',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Payment ID',
          },
        },
      },
      response: {
        200: {
          description: 'Payment details retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object', additionalProperties: true },
          },
        },
        404: {
          description: 'Payment not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'NOT_FOUND' },
            message: { type: 'string' },
          },
        },
      },
    },
    handler: billingController.getPaymentDetailsHandler,
  });

  /**
   * SA-043: POST /api/v1/admin/billing/payments/:id/refund
   * Refund a payment
   */
  fastify.post('/payments/:id/refund', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Billing'],
      summary: 'Refund payment',
      description: 'Issue a full or partial refund for a payment',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Payment ID',
          },
        },
      },
      body: {
        type: 'object',
        required: ['amount', 'reason'],
        properties: {
          amount: {
            type: 'number',
            minimum: 0.01,
            description: 'Refund amount',
          },
          reason: {
            type: 'string',
            minLength: 5,
            maxLength: 500,
            description: 'Reason for refund',
          },
          metadata: {
            type: 'object',
            description: 'Additional metadata',
          },
        },
      },
      response: {
        201: {
          description: 'Payment refunded successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object', additionalProperties: true },
          },
        },
        404: {
          description: 'Payment not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'NOT_FOUND' },
            message: { type: 'string' },
          },
        },
        409: {
          description: 'Cannot refund payment',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'CONFLICT' },
            message: { type: 'string' },
          },
        },
      },
    },
    handler: billingController.refundPaymentHandler,
  });

  /**
   * SA-044: GET /api/v1/admin/billing/reports/failed-payments
   * Get failed payments report
   */
  fastify.get('/reports/failed-payments', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Billing'],
      summary: 'Get failed payments report',
      description: 'Get aggregated report of failed payments by company',
      querystring: {
        type: 'object',
        properties: {
          dateFrom: {
            type: 'string',
            format: 'date-time',
            description: 'Filter by date from',
          },
          dateTo: {
            type: 'string',
            format: 'date-time',
            description: 'Filter by date to',
          },
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Filter by company ID',
          },
        },
      },
      response: {
        200: {
          description: 'Failed payments report retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object', additionalProperties: true },
          },
        },
      },
    },
    handler: billingController.getFailedPaymentsReportHandler,
  });

  /**
   * SA-045: GET /api/v1/admin/billing/analytics/revenue
   * Get revenue analytics
   */
  fastify.get('/analytics/revenue', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Billing'],
      summary: 'Get revenue analytics',
      description: 'Get revenue analytics grouped by period (day/week/month)',
      querystring: {
        type: 'object',
        required: ['dateFrom', 'dateTo'],
        properties: {
          dateFrom: {
            type: 'string',
            format: 'date-time',
            description: 'Start date for analytics',
          },
          dateTo: {
            type: 'string',
            format: 'date-time',
            description: 'End date for analytics',
          },
          groupBy: {
            type: 'string',
            enum: ['day', 'week', 'month'],
            default: 'day',
            description: 'Group results by period',
          },
        },
      },
      response: {
        200: {
          description: 'Revenue analytics retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object', additionalProperties: true },
          },
        },
      },
    },
    handler: billingController.getRevenueAnalyticsHandler,
  });

  /**
   * Download GST Tax Invoice HTML (Super Admin / Admin)
   */
  fastify.get('/invoices/:id/download', {
    preHandler: [fastify.requireAdmin],
    handler: async (req, reply) => {
      const { id } = req.params;
      const invoice = await prisma.invoice.findUnique({
        where: { id },
        include: { items: true, company: { select: { id: true, name: true, email: true } } },
      });
      if (!invoice) {
        return reply.code(404).send(errorResponse('NOT_FOUND', 'Invoice not found'));
      }
      const html = renderInvoiceHtml(invoice);
      return reply
        .header('Content-Type', 'text/html; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="${invoice.invoiceNumber || invoice.id}.html"`)
        .code(200)
        .send(html);
    },
  });

  /**
   * Manually trigger billing lifecycle jobs (Super Admin only)
   */
  fastify.post('/jobs/run', {
    preHandler: [fastify.requireSuperAdmin],
    handler: async (req, reply) => {
      const summary = await runBillingLifecycleJobs();
      return reply.code(200).send(successResponse({ summary }, 'Billing lifecycle jobs executed'));
    },
  });
}
