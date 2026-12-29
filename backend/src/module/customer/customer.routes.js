/**
 * Customer Portal Routes (/api/v1/customer/*)
 * Separate CustomerAccount identity scoped strictly to (companyId, clientId).
 * Never exposes internal employee APIs, internal notes, or private discussions.
 */

import bcrypt from 'bcryptjs';
import {invoiceTotals} from '../tenant/finance/finance.routes.js';
import {registerCustomerDeliveryRoutes} from '../tenant/workspace/client-delivery.routes.js';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { successResponse, errorResponse } from '../../utils/response.js';
import { generateOpaqueToken, hashOpaqueToken, requireTenantPermission } from '../tenant/shared/tenant.helpers.js';
import { sendEmail } from '../../utils/email.js';

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || 500;
  return reply.code(status).send(errorResponse(status<500?err.code||'CUSTOMER_ERROR':'INTERNAL_SERVER_ERROR', status<500?err.message:fallback));
}

async function authenticateCustomer(req, reply) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) {
    return reply.code(401).send(errorResponse('UNAUTHORIZED', 'Customer authentication required'));
  }
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (decoded?.scope !== 'CUSTOMER' || !decoded?.customerId || !decoded?.sessionId || !decoded?.clientId) {
      return reply.code(403).send(errorResponse('FORBIDDEN', 'Invalid customer token scope'));
    }
    const customer = await prisma.customerAccount.findFirst({
      where: { id: decoded.customerId, companyId: decoded.companyId, clientId: decoded.clientId, status: 'ACTIVE' },
    });
    if (!customer) {
      return reply.code(401).send(errorResponse('UNAUTHORIZED', 'Customer account inactive or not found'));
    }
    const [company,client,session]=await Promise.all([
      prisma.company.findFirst({where:{id:customer.companyId,deletedAt:null,status:{in:['ACTIVE','TRIAL','PENDING']}},select:{id:true}}),
      prisma.client.findFirst({where:{id:customer.clientId,companyId:customer.companyId,status:'ACTIVE',deletedAt:null},select:{id:true}}),
      prisma.customerSession.findFirst({where:{id:decoded.sessionId,customerId:customer.id,companyId:customer.companyId,revokedAt:null,expiresAt:{gt:new Date()}},select:{id:true}})
    ]);
    if(!company||!client||!session)return reply.code(401).send(errorResponse('UNAUTHORIZED','Customer session unavailable'));
    req.customer = customer;
    req.customerSessionId=session.id;
  } catch {
    return reply.code(401).send(errorResponse('UNAUTHORIZED', 'Invalid or expired customer token'));
  }
}

export default async function customerPortalRoutes(fastify) {
  registerCustomerDeliveryRoutes(fastify,{authenticate:authenticateCustomer});
  // Tenant-authenticated endpoint to invite a customer portal user
  fastify.post(
    '/invite',
    { preHandler: [fastify.authenticate, requireTenantPermission('customers.manage')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const { clientId, name, email } = req.body || {};
        const normalizedEmail = String(email || '').trim().toLowerCase();
        if (!clientId || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
          return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'clientId, name, and valid email are required'));
        }

        const client = await prisma.client.findFirst({ where: { id: clientId, companyId, deletedAt:null,status:'ACTIVE' } });
        if (!client) return reply.code(404).send(errorResponse('NOT_FOUND', 'Client not found'));

        const { plainToken, tokenHash } = generateOpaqueToken();
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        const customer = await prisma.customerAccount.upsert({
          where: { email: normalizedEmail,companyId,clientId,status:'INVITED' },
          update: {
            name: String(name).trim(),
            status: 'INVITED',
            inviteTokenHash: tokenHash,
            inviteExpiresAt: expiresAt,
          },
          create: {
            companyId,
            clientId,
            name: String(name).trim(),
            email: normalizedEmail,
            status: 'INVITED',
            inviteTokenHash: tokenHash,
            inviteExpiresAt: expiresAt,
          },
          select: { id: true, companyId: true, clientId: true, name: true, email: true, status: true },
        });

        void sendEmail({
          to: normalizedEmail,
          subject: 'Your ProjectHub Customer Portal Invitation',
          text: `Hi ${name}, activate your customer portal account: ${env.APP_URL}/customer/activate?token=${plainToken}`,
          html: `<p>Hello,</p><p>You have been invited to the ProjectHub Customer Portal.</p><p><a href="${env.APP_URL}/customer/activate?token=${plainToken}">Activate Account</a></p>`,
          idempotencyKey: `cust-invite:${customer.id}:${tokenHash.slice(0, 8)}`,
        }).catch(() => {});

        return reply.code(201).send(
          successResponse(
            {
              customer,
              ...(env.NODE_ENV !== 'production' ? { devInviteToken: plainToken } : {}),
            },
            'Customer portal invitation sent'
          )
        );
      } catch (err) {
        if(err.code==='P2002')return reply.code(409).send(errorResponse('INVITE_CONFLICT','This email cannot be invited. Contact the administrator.'));
        return handleErr(err, req, reply, 'Failed to invite customer');
      }
    }
  );

  // Activate customer account
  fastify.post('/activate', async (req, reply) => {
    try {
      const { token, password } = req.body || {};
      if (!token || !password || String(password).length < 8) {
        return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Valid token and 8+ char password required'));
      }
      const tokenHash = hashOpaqueToken(token);
      const customer = await prisma.customerAccount.findFirst({
        where: { inviteTokenHash: tokenHash, inviteExpiresAt: { gt: new Date() }, status:'INVITED' },
      });
      if (!customer) {
        return reply.code(400).send(errorResponse('INVALID_TOKEN', 'Invalid or expired activation token'));
      }
      const passwordHash = await bcrypt.hash(password, 10);
      const updated = await prisma.customerAccount.update({
        where: { id: customer.id,inviteTokenHash:tokenHash,status:'INVITED',inviteExpiresAt:{gt:new Date()} },
        data: { passwordHash, status: 'ACTIVE', inviteTokenHash: null, inviteExpiresAt: null },
        select: { id: true, name: true, email: true, clientId: true, companyId: true, status: true },
      });
      return reply.code(200).send(successResponse({ customer: updated }, 'Customer account activated'));
    } catch (err) {
      if(err.code==='P2025')return reply.code(400).send(errorResponse('INVALID_TOKEN','Invalid or expired activation token'));
      return handleErr(err, req, reply, 'Failed to activate customer account');
    }
  });

  // Customer login
  fastify.post('/login', async (req, reply) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const customer = await prisma.customerAccount.findUnique({ where: { email } });
      if (!customer || customer.status !== 'ACTIVE' || !customer.passwordHash) {
        return reply.code(401).send(errorResponse('INVALID_CREDENTIALS', 'Invalid email or password'));
      }
      const ok = await bcrypt.compare(password, customer.passwordHash);
      if (!ok) return reply.code(401).send(errorResponse('INVALID_CREDENTIALS', 'Invalid email or password'));

      const [company,client]=await Promise.all([
        prisma.company.findFirst({where:{id:customer.companyId,deletedAt:null,status:{in:['ACTIVE','TRIAL','PENDING']}},select:{id:true}}),
        prisma.client.findFirst({where:{id:customer.clientId,companyId:customer.companyId,status:'ACTIVE',deletedAt:null},select:{id:true}})
      ]);
      if(!company||!client)return reply.code(403).send(errorResponse('FORBIDDEN','Customer access unavailable'));
      const session=await prisma.$transaction(async tx=>{
        const created=await tx.customerSession.create({data:{customerId:customer.id,companyId:customer.companyId,refreshTokenHash:generateOpaqueToken().tokenHash,expiresAt:new Date(Date.now()+24*3600000)},select:{id:true}});
        await tx.customerAccount.update({where:{id:customer.id},data:{lastLoginAt:new Date()}});
        return created;
      });

      const accessToken = jwt.sign(
        {
          scope: 'CUSTOMER',
          sessionId:session.id,
          customerId: customer.id,
          clientId: customer.clientId,
          companyId: customer.companyId,
        },
        env.JWT_SECRET,
        { expiresIn: '24h' }
      );

      return reply.code(200).send(
        successResponse(
          {
            accessToken,
            customer: { id: customer.id, name: customer.name, email: customer.email, clientId: customer.clientId },
          },
          'Customer login successful'
        )
      );
    } catch (err) {
      return handleErr(err, req, reply, 'Customer login failed');
    }
  });

  fastify.post('/logout',{preHandler:[authenticateCustomer]},async(req,reply)=>{
    await prisma.customerSession.updateMany({where:{id:req.customerSessionId,companyId:req.customer.companyId,customerId:req.customer.id,revokedAt:null},data:{revokedAt:new Date()}});
    return reply.send(successResponse({loggedOut:true}));
  });
  // Customer profile
  fastify.get('/me', { preHandler: [authenticateCustomer] }, async (req, reply) => {
    const client = await prisma.client.findFirst({
      where: { id: req.customer.clientId, companyId:req.customer.companyId,deletedAt:null },
      select: { id: true, name: true, email: true, phone: true, website: true },
    });
    return reply.code(200).send(
      successResponse(
        {
          customer: {
            id: req.customer.id,
            name: req.customer.name,
            email: req.customer.email,
            clientId: req.customer.clientId,
          },
          client,
        },
        'Customer profile retrieved'
      )
    );
  });

  // Customer assigned projects (excludes internal notes, private discussions, internal audit logs)
  fastify.get('/projects', { preHandler: [authenticateCustomer] }, async (req, reply) => {
    const projects = await prisma.project.findMany({
      where: {
        companyId: req.customer.companyId,
        clientId: req.customer.clientId,
        deletedAt: null,
        status: { not: 'ARCHIVED' },
      },
      orderBy: [{ updatedAt: 'desc' },{id:'asc'}],
      take:100,
      select: {
        id: true,
        code: true,
        name: true,
        stage: true,
        status: true,
        startDate: true,
        targetEndDate: true,
        completedAt: true,
      },
    });
    return reply.code(200).send(successResponse({ projects }, 'Customer projects retrieved'));
  });

  fastify.get('/projects/:id', { preHandler: [authenticateCustomer] }, async (req, reply) => {
    const project = await prisma.project.findFirst({
      where: {
        id: req.params.id,
        status:{not:'ARCHIVED'},
        companyId: req.customer.companyId,
        clientId: req.customer.clientId,
        deletedAt: null,
      },
      select: {
        id: true,
        code: true,
        name: true,
        stage: true,
        status: true,
        startDate: true,
        targetEndDate: true,
        completedAt: true,
        documents: {
          where: {companyId:req.customer.companyId,status: { in: ['PUBLISHED', 'LOCKED'] },publishedVersionId:{not:null}, deletedAt: null },
          select: { id: true, title: true, status: true, publishedAt: true },
        },
        designs: {
          where: {companyId:req.customer.companyId,status: 'APPROVED' },
          select: { id: true, name: true, status: true, updatedAt: true },
        },
        stageHistory: {
          where:{companyId:req.customer.companyId},orderBy: { changedAt: 'asc' },take:100,
          select: { id: true, fromStage: true, toStage: true, changedAt: true },
        },
      },
    });
    if (!project) return reply.code(404).send(errorResponse('NOT_FOUND', 'Project not found'));
    return reply.code(200).send(successResponse({ project }, 'Customer project retrieved'));
  });

  fastify.get('/invoices',{preHandler:[authenticateCustomer]},async(req,reply)=>{
    const where={companyId:req.customer.companyId,clientId:req.customer.clientId,project:{companyId:req.customer.companyId,clientId:req.customer.clientId,deletedAt:null,status:{not:'ARCHIVED'}}};
    const invoices=await prisma.projectLedgerEntry.findMany({where:{...where,kind:'INVOICE'},select:{id:true,reference:true,title:true,currency:true,amount:true,effectiveAt:true,project:{select:{name:true,code:true}}},orderBy:[{effectiveAt:'desc'},{id:'asc'}],take:100});
    const paid=invoices.length?await prisma.projectLedgerEntry.groupBy({by:['invoiceId','kind','currency'],where:{...where,kind:{in:['PAYMENT','CREDIT_NOTE','REFUND']},invoiceId:{in:invoices.map(i=>i.id)}},_sum:{amount:true}}):[];
    return successResponse({invoices:invoices.map(i=>{const totals=invoiceTotals(i.amount,paid.filter(p=>p.invoiceId===i.id&&p.currency===i.currency));return {...i,...Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,v.toString()]))}}),limited:invoices.length===100});
  });
  // Customer quotations & accept/reject
  fastify.get('/quotations', { preHandler: [authenticateCustomer] }, async (req, reply) => {
    const quotations = await prisma.quotation.findMany({
      where: {
        companyId: req.customer.companyId,
        clientId: req.customer.clientId,
        status: { in: ['SUBMITTED', 'APPROVED', 'REJECTED'] },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        quotationNo: true,
        title: true,
        description: true,
        status: true,
        subtotal: true,
        tax: true,
        total: true,
        currency: true,
        validUntil: true,
        items: { select: { lineNumber: true, description: true, quantity: true, unitPrice: true, amount: true } },
      },
    });
    return reply.code(200).send(successResponse({ quotations }, 'Customer quotations retrieved'));
  });

  fastify.post('/quotations/:id/respond', { preHandler: [authenticateCustomer] }, async (req, reply) => {
    const { decision, reason = '' } = req.body || {};
    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'decision must be APPROVED or REJECTED'));
    }
    const q = await prisma.quotation.findFirst({
      where: { id: req.params.id, companyId: req.customer.companyId, clientId: req.customer.clientId },
    });
    if (!q) return reply.code(404).send(errorResponse('NOT_FOUND', 'Quotation not found'));
    if (q.status !== 'SUBMITTED' || (q.validUntil&&q.validUntil<=new Date())) {
      return reply.code(409).send(errorResponse('INVALID_STATUS', 'Only submitted quotations can be responded to'));
    }
    const updated = await prisma.quotation.updateMany({
      where: { id: q.id,companyId:req.customer.companyId,clientId:req.customer.clientId,status:'SUBMITTED',OR:[{validUntil:null},{validUntil:{gt:new Date()}}] },
      data: {
        status: decision,
        ...(decision === 'APPROVED' ? { approvedAt: new Date() } : { rejectedAt: new Date(), rejectionReason: reason }),
      },
    });
    if(updated.count!==1)return reply.code(409).send(errorResponse('INVALID_STATUS','Quotation is no longer available for response'));
    return reply.code(200).send(successResponse({ id:q.id,status:decision }, `Quotation ${decision}`));
  });

  // Customer support tickets (never returns isInternal comments)
  fastify.get('/tickets', { preHandler: [authenticateCustomer] }, async (req, reply) => {
    const tickets = await prisma.supportTicket.findMany({
      where: { companyId: req.customer.companyId, reporterCustomerId: req.customer.id },
      orderBy: { createdAt: 'desc' },
      include: {
        comments: {
          where: { companyId:req.customer.companyId,isInternal: false },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    return reply.code(200).send(successResponse({ tickets }, 'Customer tickets retrieved'));
  });

  fastify.post('/tickets', { preHandler: [authenticateCustomer] }, async (req, reply) => {
    const { subject, description, category = 'SUPPORT', priority = 'MEDIUM', projectId = null } = req.body || {};
    const input=z.object({subject:z.string().trim().min(2).max(160),description:z.string().trim().min(2).max(4000),category:z.string().max(50).optional(),priority:z.enum(['LOW','MEDIUM','HIGH','CRITICAL']).optional(),projectId:z.string().uuid().nullable().optional()}).strict().safeParse(req.body);
    if (!input.success) {
      return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'subject and description are required'));
    }
    if(projectId&&!await prisma.project.findFirst({where:{id:projectId,companyId:req.customer.companyId,clientId:req.customer.clientId,deletedAt:null,status:{not:'ARCHIVED'}},select:{id:true}}))return reply.code(404).send(errorResponse('NOT_FOUND','Project unavailable'));
    const now = new Date();
    const ticketNumber = `TKT-${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}-${randomUUID().slice(0,12)}`;
    const ticket = await prisma.supportTicket.create({
      data: {
        companyId: req.customer.companyId,
        ticketNumber,
        subject: String(subject).trim(),
        description: String(description).trim(),
        category,
        priority,
        status: 'OPEN',
        projectId: projectId || null,
        reporterCustomerId: req.customer.id,
      },
    });
    return reply.code(201).send(successResponse({ ticket }, 'Support ticket created'));
  });

  fastify.post('/tickets/:id/comments', { preHandler: [authenticateCustomer] }, async (req, reply) => {
    const body = String(req.body?.body || '').trim();
    if (!body||body.length>4000) return reply.code(400).send(errorResponse('VALIDATION_ERROR', 'Comment body required'));
    const ticket = await prisma.supportTicket.findFirst({
      where: { id: req.params.id, companyId: req.customer.companyId, reporterCustomerId: req.customer.id },
    });
    if (!ticket) return reply.code(404).send(errorResponse('NOT_FOUND', 'Ticket not found'));

    const comment = await prisma.supportTicketComment.create({
      data: {
        companyId: req.customer.companyId,
        ticketId: ticket.id,
        authorCustomerId: req.customer.id,
        authorName: req.customer.name,
        body,
        isInternal: false,
      },
    });
    return reply.code(201).send(successResponse({ comment }, 'Reply posted'));
  });
}
