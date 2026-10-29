/**
 * Billing Repository
 * Database queries for invoice and payment management
 */

import { prisma } from '../../../config/prisma.js';

/**
 * Helper function to create audit log within transaction
 * @param {Object} tx - Prisma transaction client
 * @param {Object} auditData - Audit log data
 */
async function createAuditLogInTransaction(tx, auditData) {
  return await tx.auditLog.create({
    data: {
      adminId: auditData.adminId,
      action: auditData.action,
      entityType: auditData.entityType,
      entityId: auditData.entityId,
      oldValues: auditData.oldValues || null,
      newValues: auditData.newValues || null,
      ipAddress: auditData.ipAddress || null,
      userAgent: auditData.userAgent || null,
    },
  });
}

/**
 * Find invoices with filters and pagination
 * @param {Object} options - Query options
 * @returns {Promise<Object>}
 */
export async function findInvoices({ page, limit, companyId, status, subscriptionId, dateFrom, dateTo, sortBy, sortOrder }) {
  const skip = (page - 1) * limit;

  const where = {};

  if (companyId) {
    where.companyId = companyId;
  }

  if (status) {
    where.status = status;
  }

  if (subscriptionId) {
    where.subscriptionId = subscriptionId;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = new Date(dateFrom);
    }
    if (dateTo) {
      where.createdAt.lte = new Date(dateTo);
    }
  }

  const orderBy = {};
  if (sortBy && sortOrder) {
    orderBy[sortBy] = sortOrder;
  }

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
          },
        },
        subscription: {
          select: {
            id: true,
            status: true,
            billingInterval: true,
          },
        },
        items: {
          select: {
            id: true,
            description: true,
            quantity: true,
            unitPrice: true,
            amount: true,
          },
        },
        payments: {
          select: {
            id: true,
            status: true,
            amount: true,
            paidAt: true,
          },
        },
      },
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    invoices,
    total,
  };
}

/**
 * Find invoice by ID with full details
 * @param {string} invoiceId - Invoice UUID
 * @returns {Promise<Object|null>}
 */
export async function findInvoiceById(invoiceId) {
  return await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      company: {
        select: {
          id: true,
          name: true,
          legalName: true,
          email: true,
          phone: true,
          address: true,
          city: true,
          state: true,
          country: true,
          pincode: true,
        },
      },
      subscription: {
        select: {
          id: true,
          status: true,
          billingInterval: true,
          plan: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      },
      items: {
        select: {
          id: true,
          description: true,
          quantity: true,
          unitPrice: true,
          amount: true,
          metadata: true,
        },
      },
      payments: {
        select: {
          id: true,
          status: true,
          amount: true,
          currency: true,
          provider: true,
          paidAt: true,
          createdAt: true,
        },
      },
    },
  });
}

/**
 * Update invoice status with audit log
 * @param {string} invoiceId - Invoice UUID
 * @param {string} status - New status
 * @param {Object} auditData - Audit log data
 * @returns {Promise<Object>}
 */
export async function updateInvoiceStatus(invoiceId, status, auditData) {
  return await prisma.$transaction(async (tx) => {
    // Get old invoice for audit
    const oldInvoice = await tx.invoice.findUnique({
      where: { id: invoiceId },
    });

    // Update invoice status
    const invoice = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        status,
        ...(status === 'PAID' ? { paidAt: new Date() } : {}),
        ...(status === 'OPEN' && !oldInvoice.issuedAt ? { issuedAt: new Date() } : {}),
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        items: true,
      },
    });

    // Create audit log
    await createAuditLogInTransaction(tx, {
      ...auditData,
      entityId: invoiceId,
      oldValues: { status: oldInvoice.status },
      newValues: { status },
    });

    return invoice;
  });
}

/**
 * Find payments with filters and pagination
 * @param {Object} options - Query options
 * @returns {Promise<Object>}
 */
export async function findPayments({ page, limit, companyId, status, invoiceId, dateFrom, dateTo, sortBy, sortOrder }) {
  const skip = (page - 1) * limit;

  const where = {};

  if (companyId) {
    where.companyId = companyId;
  }

  if (status) {
    where.status = status;
  }

  if (invoiceId) {
    where.invoiceId = invoiceId;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = new Date(dateFrom);
    }
    if (dateTo) {
      where.createdAt.lte = new Date(dateTo);
    }
  }

  const orderBy = {};
  if (sortBy && sortOrder) {
    orderBy[sortBy] = sortOrder;
  }

  const [payments, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            amount: true,
            status: true,
          },
        },
        subscription: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    }),
    prisma.payment.count({ where }),
  ]);

  return {
    payments,
    total,
  };
}

/**
 * Find payment by ID with full details
 * @param {string} paymentId - Payment UUID
 * @returns {Promise<Object|null>}
 */
export async function findPaymentById(paymentId) {
  return await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      company: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      invoice: {
        select: {
          id: true,
          invoiceNumber: true,
          amount: true,
          status: true,
          currency: true,
        },
      },
      subscription: {
        select: {
          id: true,
          status: true,
          billingInterval: true,
        },
      },
    },
  });
}

/**
 * Create refund and update payment status
 * @param {string} paymentId - Payment UUID
 * @param {number} amount - Refund amount
 * @param {string} reason - Refund reason
 * @param {Object} metadata - Additional metadata
 * @param {Object} auditData - Audit log data
 * @returns {Promise<Object>}
 */
export async function createRefund(paymentId, amount, reason, metadata, auditData) {
  return await prisma.$transaction(async (tx) => {
    // Get payment details
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new Error('Payment not found');
    }

    // Calculate new status
    const refundedAmount = parseFloat(payment.metadata?.refundedAmount || 0) + amount;
    const totalAmount = parseFloat(payment.amount);
    let newStatus = payment.status;

    if (refundedAmount >= totalAmount) {
      newStatus = 'REFUNDED';
    } else if (refundedAmount > 0) {
      newStatus = 'PARTIALLY_REFUNDED';
    }

    // Update payment with refund info
    const updatedPayment = await tx.payment.update({
      where: { id: paymentId },
      data: {
        status: newStatus,
        metadata: {
          ...(payment.metadata || {}),
          refundedAmount,
          lastRefund: {
            amount,
            reason,
            refundedAt: new Date().toISOString(),
            ...metadata,
          },
        },
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
          },
        },
      },
    });

    // Create audit log
    await createAuditLogInTransaction(tx, {
      ...auditData,
      entityId: paymentId,
      oldValues: { status: payment.status },
      newValues: { status: newStatus, refundedAmount, reason },
    });

    return updatedPayment;
  });
}

/**
 * Get failed payments report
 * @param {Object} options - Query options
 * @returns {Promise<Object>}
 */
export async function getFailedPaymentsReport({ dateFrom, dateTo, companyId }) {
  const where = {
    status: 'FAILED',
  };

  if (companyId) {
    where.companyId = companyId;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      where.createdAt.gte = new Date(dateFrom);
    }
    if (dateTo) {
      where.createdAt.lte = new Date(dateTo);
    }
  }

  const failedPayments = await prisma.payment.findMany({
    where,
    include: {
      company: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      invoice: {
        select: {
          id: true,
          invoiceNumber: true,
          amount: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  // Aggregate by company
  const aggregatedByCompany = failedPayments.reduce((acc, payment) => {
    const companyId = payment.companyId;
    if (!acc[companyId]) {
      acc[companyId] = {
        company: payment.company,
        failedCount: 0,
        totalFailedAmount: 0,
        payments: [],
      };
    }
    acc[companyId].failedCount += 1;
    acc[companyId].totalFailedAmount += parseFloat(payment.amount);
    acc[companyId].payments.push({
      id: payment.id,
      amount: payment.amount,
      currency: payment.currency,
      createdAt: payment.createdAt,
      invoice: payment.invoice,
    });
    return acc;
  }, {});

  return {
    totalFailedPayments: failedPayments.length,
    totalFailedAmount: failedPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0),
    byCompany: Object.values(aggregatedByCompany),
  };
}

/**
 * Get revenue analytics grouped by period
 * @param {Object} options - Query options
 * @returns {Promise<Array>}
 */
export async function getRevenueAnalytics({ dateFrom, dateTo, groupBy }) {
  const where = {
    status: 'SUCCESS',
    paidAt: {
      gte: new Date(dateFrom),
      lte: new Date(dateTo),
    },
  };

  const payments = await prisma.payment.findMany({
    where,
    select: {
      amount: true,
      currency: true,
      paidAt: true,
    },
    orderBy: {
      paidAt: 'asc',
    },
  });

  // Group by period
  const grouped = {};
  payments.forEach((payment) => {
    const date = new Date(payment.paidAt);
    let key;

    if (groupBy === 'day') {
      key = date.toISOString().split('T')[0];
    } else if (groupBy === 'week') {
      const weekStart = new Date(date);
      weekStart.setDate(date.getDate() - date.getDay());
      key = weekStart.toISOString().split('T')[0];
    } else if (groupBy === 'month') {
      key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    }

    if (!grouped[key]) {
      grouped[key] = {
        period: key,
        totalRevenue: 0,
        paymentCount: 0,
        currency: payment.currency,
      };
    }

    grouped[key].totalRevenue += parseFloat(payment.amount);
    grouped[key].paymentCount += 1;
  });

  return Object.values(grouped);
}

/**
 * Get outstanding invoices
 * @param {Object} options - Query options
 * @returns {Promise<Object>}
 */
export async function getOutstandingInvoices({ companyId, overdueOnly, page, limit }) {
  const skip = (page - 1) * limit;

  const where = {
    status: {
      in: ['OPEN', 'DRAFT'],
    },
  };

  if (companyId) {
    where.companyId = companyId;
  }

  if (overdueOnly) {
    where.dueAt = {
      lt: new Date(),
    };
  }

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        dueAt: 'asc',
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        payments: {
          select: {
            id: true,
            status: true,
            amount: true,
          },
        },
      },
    }),
    prisma.invoice.count({ where }),
  ]);

  // Calculate aging for each invoice
  const now = new Date();
  const invoicesWithAging = invoices.map((invoice) => {
    const dueDate = invoice.dueAt ? new Date(invoice.dueAt) : null;
    let agingDays = 0;
    let agingBucket = 'current';

    if (dueDate && dueDate < now) {
      agingDays = Math.floor((now - dueDate) / (1000 * 60 * 60 * 24));
      if (agingDays <= 30) {
        agingBucket = '0-30';
      } else if (agingDays <= 60) {
        agingBucket = '31-60';
      } else if (agingDays <= 90) {
        agingBucket = '61-90';
      } else {
        agingBucket = '90+';
      }
    }

    return {
      ...invoice,
      agingDays,
      agingBucket,
    };
  });

  // Calculate totals by aging bucket
  const agingSummary = {
    'current': 0,
    '0-30': 0,
    '31-60': 0,
    '61-90': 0,
    '90+': 0,
  };

  invoicesWithAging.forEach((invoice) => {
    agingSummary[invoice.agingBucket] += parseFloat(invoice.amount);
  });

  return {
    invoices: invoicesWithAging,
    total,
    agingSummary,
  };
}
