/**
 * Tenant Quotations Routes (/api/v1/tenant/quotations/*)
 * Decimal-safe server-side calculations, approval workflow, immutable accepted revisions, HTML/PDF print export.
 */

import { prisma } from '../../../config/prisma.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { toMinorUnits, fromMinorUnits } from '../../../utils/billingMath.js';
import { createTenantAuditLog, requireTenantPermission } from '../shared/tenant.helpers.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply
    .code(status)
    .send(errorResponse(err.code || 'INTERNAL_SERVER_ERROR', err.message || fallback));
}

function computeQuotationTotals(items, discountAmount = 0, taxRatePercent = 18) {
  let rawSubtotalMinor = 0;
  const computedItems = items.map((item, idx) => {
    const qty = Math.max(0, Number(item.quantity || 1));
    const unitMinor = Math.max(0, toMinorUnits(item.unitPrice));
    const lineMinor = Math.round(qty * unitMinor);
    rawSubtotalMinor += lineMinor;
    return {
      lineNumber: idx + 1,
      description: String(item.description || '').trim(),
      quantity: qty,
      unitPrice: fromMinorUnits(unitMinor),
      amount: fromMinorUnits(lineMinor),
    };
  });

  const discountMinor = Math.min(rawSubtotalMinor, Math.max(0, toMinorUnits(discountAmount)));
  const discountedSubtotalMinor = rawSubtotalMinor - discountMinor;
  const taxMinor = Math.round((discountedSubtotalMinor * Math.max(0, Number(taxRatePercent || 0))) / 100);
  const totalMinor = discountedSubtotalMinor + taxMinor;

  return {
    items: computedItems,
    subtotal: fromMinorUnits(discountedSubtotalMinor),
    discount: fromMinorUnits(discountMinor),
    taxRate: Number(taxRatePercent || 0),
    tax: fromMinorUnits(taxMinor),
    total: fromMinorUnits(totalMinor),
  };
}

export default async function tenantQuotationRoutes(fastify) {
  fastify.get(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('quotations.read')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const status = req.query?.status ? String(req.query.status).toUpperCase() : undefined;
        const quotations = await prisma.quotation.findMany({
          where: { companyId, ...(status ? { status } : {}) },
          orderBy: { createdAt: 'desc' },
          include: {
            client: { select: { id: true, name: true, email: true } },
            preparedBy: { select: { id: true, name: true } },
            approvedBy: { select: { id: true, name: true } },
            items: { orderBy: { lineNumber: 'asc' } },
          },
        });
        return reply.code(200).send(successResponse({ quotations }, 'Quotations retrieved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list quotations');
      }
    }
  );

  // Create quotation with server-calculated decimal-safe totals
  fastify.post(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('quotations.manage')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const {
          clientId,
          projectId = null,
          title,
          description = '',
          items = [],
          discount = 0,
          taxRate = 18,
          currency = 'INR',
          validUntil = null,
          terms = '',
          internalNotes = '',
        } = req.body || {};

        if (!clientId || !UUID_REGEX.test(clientId)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Valid clientId is required'));
        }
        if (!Array.isArray(items) || items.length === 0) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'At least one line item is required'));
        }

        const client = await prisma.client.findFirst({ where: { id: clientId, companyId } });
        if (!client) return reply.code(404).send(errorResponse('NOT_FOUND', 'Client not found'));

        const calc = computeQuotationTotals(items, discount, taxRate);
        const now = new Date();
        const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
        const quotationNo = `QTN-${ym}-${Math.floor(100000 + Math.random() * 900000)}`;

        const quotation = await prisma.quotation.create({
          data: {
            companyId,
            clientId,
            quotationNo,
            status: 'DRAFT',
            title: title ? String(title).trim() : `Quotation for ${client.name}`,
            description: description || null,
            subtotal: calc.subtotal,
            tax: calc.tax,
            total: calc.total,
            currency,
            validUntil: validUntil ? new Date(validUntil) : null,
            preparedById: req.user.id,
            metadata: {
              projectId,
              discount: calc.discount,
              taxRate: calc.taxRate,
              terms,
              internalNotes,
              revision: 1,
            },
            items: { create: calc.items },
          },
          include: { items: true, client: true },
        });

        await createTenantAuditLog({
          companyId,
          actorUserId: req.user.id,
          action: 'QUOTATION_CREATED',
          entityType: 'Quotation',
          entityId: quotation.id,
          newValues: { quotationNo, total: calc.total },
        });

        return reply.code(201).send(successResponse({ quotation }, 'Quotation created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to create quotation');
      }
    }
  );

  // Edit DRAFT quotation only
  fastify.patch(
    '/:id',
    { preHandler: [fastify.authenticate, requireTenantPermission('quotations.manage')] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const existing = await prisma.quotation.findFirst({
          where: { id, companyId: req.user.companyId },
        });
        if (!existing) return reply.code(404).send(errorResponse('NOT_FOUND', 'Quotation not found'));
        if (existing.status !== 'DRAFT') {
          return reply
            .code(409)
            .send(errorResponse('IMMUTABLE_QUOTATION', 'Only DRAFT quotations can be edited. Use revise for approved quotations.'));
        }

        const { title, description, items, discount = 0, taxRate = 18, validUntil } = req.body || {};
        const calc = Array.isArray(items) && items.length > 0 ? computeQuotationTotals(items, discount, taxRate) : null;

        const updated = await prisma.$transaction(async (tx) => {
          if (calc) {
            await tx.quotationItem.deleteMany({ where: { quotationId: id } });
            await tx.quotationItem.createMany({
              data: calc.items.map((it) => ({ ...it, quotationId: id })),
            });
          }
          return tx.quotation.update({
            where: { id },
            data: {
              ...(title !== undefined ? { title: String(title).trim() } : {}),
              ...(description !== undefined ? { description } : {}),
              ...(validUntil !== undefined ? { validUntil: validUntil ? new Date(validUntil) : null } : {}),
              ...(calc ? { subtotal: calc.subtotal, tax: calc.tax, total: calc.total } : {}),
            },
            include: { items: true, client: true },
          });
        });

        return reply.code(200).send(successResponse({ quotation: updated }, 'Quotation updated'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to update quotation');
      }
    }
  );

  // Submit / Approve / Reject / Revise
  fastify.post(
    '/:id/submit',
    { preHandler: [fastify.authenticate, requireTenantPermission('quotations.manage')] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const q = await prisma.quotation.findFirst({ where: { id, companyId: req.user.companyId } });
        if (!q) return reply.code(404).send(errorResponse('NOT_FOUND', 'Quotation not found'));
        if (q.status !== 'DRAFT') return reply.code(409).send(errorResponse('INVALID_STATUS', 'Only DRAFT quotations can be submitted'));
        const updated = await prisma.quotation.update({ where: { id }, data: { status: 'SUBMITTED' } });
        return reply.code(200).send(successResponse({ quotation: updated }, 'Quotation submitted'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to submit quotation');
      }
    }
  );

  fastify.post(
    '/:id/approve',
    { preHandler: [fastify.authenticate, requireTenantPermission('quotations.approve')] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const q = await prisma.quotation.findFirst({ where: { id, companyId: req.user.companyId } });
        if (!q) return reply.code(404).send(errorResponse('NOT_FOUND', 'Quotation not found'));
        if (!['SUBMITTED', 'DRAFT'].includes(q.status)) {
          return reply.code(409).send(errorResponse('INVALID_STATUS', 'Quotation cannot be approved from current status'));
        }
        const updated = await prisma.quotation.update({
          where: { id },
          data: { status: 'APPROVED', approvedById: req.user.id, approvedAt: new Date() },
        });
        await createTenantAuditLog({
          companyId: req.user.companyId,
          actorUserId: req.user.id,
          action: 'QUOTATION_APPROVED',
          entityType: 'Quotation',
          entityId: id,
        });
        return reply.code(200).send(successResponse({ quotation: updated }, 'Quotation approved'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to approve quotation');
      }
    }
  );

  fastify.post(
    '/:id/reject',
    { preHandler: [fastify.authenticate, requireTenantPermission('quotations.approve')] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const q = await prisma.quotation.findFirst({ where: { id, companyId: req.user.companyId } });
        if (!q) return reply.code(404).send(errorResponse('NOT_FOUND', 'Quotation not found'));
        const updated = await prisma.quotation.update({
          where: { id },
          data: {
            status: 'REJECTED',
            rejectedAt: new Date(),
            rejectionReason: req.body?.reason || 'Rejected',
          },
        });
        return reply.code(200).send(successResponse({ quotation: updated }, 'Quotation rejected'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to reject quotation');
      }
    }
  );

  // Revise an approved/rejected quotation without mutating historical version
  fastify.post(
    '/:id/revise',
    { preHandler: [fastify.authenticate, requireTenantPermission('quotations.manage')] },
    async (req, reply) => {
      try {
        const { id } = req.params;
        const oldQ = await prisma.quotation.findFirst({
          where: { id, companyId: req.user.companyId },
          include: { items: true },
        });
        if (!oldQ) return reply.code(404).send(errorResponse('NOT_FOUND', 'Quotation not found'));

        const revNum = Number(oldQ.metadata?.revision || 1) + 1;
        const newQ = await prisma.$transaction(async (tx) => {
          await tx.quotation.update({ where: { id }, data: { status: 'REVISED' } });
          return tx.quotation.create({
            data: {
              companyId: oldQ.companyId,
              clientId: oldQ.clientId,
              quotationNo: `${oldQ.quotationNo.split('-R')[0]}-R${revNum}`,
              status: 'DRAFT',
              title: oldQ.title,
              description: oldQ.description,
              subtotal: oldQ.subtotal,
              tax: oldQ.tax,
              total: oldQ.total,
              currency: oldQ.currency,
              validUntil: oldQ.validUntil,
              preparedById: req.user.id,
              metadata: {
                ...(oldQ.metadata && typeof oldQ.metadata === 'object' ? oldQ.metadata : {}),
                revision: revNum,
                revisedFromId: oldQ.id,
              },
              items: {
                create: oldQ.items.map((it) => ({
                  lineNumber: it.lineNumber,
                  description: it.description,
                  quantity: it.quantity,
                  unitPrice: it.unitPrice,
                  amount: it.amount,
                })),
              },
            },
            include: { items: true },
          });
        });
        return reply.code(201).send(successResponse({ quotation: newQ }, 'Quotation revision created'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to revise quotation');
      }
    }
  );

  // Printable Quotation HTML/PDF download
  fastify.get(
    '/:id/pdf',
    { preHandler: [fastify.authenticate, requireTenantPermission('quotations.read')] },
    async (req, reply) => {
      try {
        const q = await prisma.quotation.findFirst({
          where: { id: req.params.id, companyId: req.user.companyId },
          include: { items: { orderBy: { lineNumber: 'asc' } }, client: true },
        });
        if (!q) return reply.code(404).send(errorResponse('NOT_FOUND', 'Quotation not found'));

        const rows = q.items
          .map(
            (i) =>
              `<tr><td>${i.lineNumber}</td><td>${i.description}</td><td>${Number(i.quantity)}</td><td>${q.currency} ${Number(i.unitPrice).toFixed(2)}</td><td>${q.currency} ${Number(i.amount).toFixed(2)}</td></tr>`
          )
          .join('');
        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${q.quotationNo}</title><style>body{font-family:sans-serif;margin:32px;}table{width:100%;border-collapse:collapse;margin-top:16px;}th,td{border-bottom:1px solid #e2e8f0;padding:8px;text-align:left;}</style></head><body><h1>QUOTATION ${q.quotationNo}</h1><p><strong>Client:</strong> ${q.client?.name || ''} | <strong>Status:</strong> ${q.status}</p><p>${q.description || ''}</p><table><thead><tr><th>#</th><th>Description</th><th>Qty</th><th>Unit Price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table><h3>Subtotal: ${q.currency} ${Number(q.subtotal).toFixed(2)}</h3><h3>Tax: ${q.currency} ${Number(q.tax).toFixed(2)}</h3><h2>Total: ${q.currency} ${Number(q.total).toFixed(2)}</h2></body></html>`;

        return reply
          .header('Content-Type', 'text/html; charset=utf-8')
          .header('Content-Disposition', `attachment; filename="${q.quotationNo}.html"`)
          .code(200)
          .send(html);
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to export quotation');
      }
    }
  );
}
