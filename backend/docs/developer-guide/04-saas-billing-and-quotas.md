# 💳 Phase 4: SaaS Billing & Quotas Developer Guide

> **Subscription Lifecycle, Feature Flags, Quota Limits, Stripe/Razorpay Webhooks, and Real-time Usage Metering.**

---

## 1. Objectives & Scope

Phase 4 establishes the commercial and resource enforcement layer:
- Plan tier packaging: Boolean features and quantitative quotas (`PlanLimit`).
- Subscription state engine: `TRIALING` ➡️ `ACTIVE` ➡️ `PAST_DUE` ➡️ `CANCELLED`.
- Idempotent webhook processor: Deduplicating external payment gateway callbacks in `billing_events`.
- Resource QuotaGuard middleware: Blocking excessive project creation or storage uploads before exceeding plan limits.

---

## 2. Quota & Billing Lifecycle

```mermaid
flowchart LR
    Action[User tries to Create Project / Upload File] --> Guard[QuotaGuard Middleware]
    Guard --> Sub[Query Active Subscription & PlanLimits]
    Guard --> Usage[Query Current UsageCounter]
    
    Usage --> Check{Usage < Limit?}
    Check -- Yes --> Proceed[Execute Business Logic & Increment UsageCounter]
    Check -- No --> Block[HTTP 429 Limit Exceeded / Prompt Upgrade]
```

---

## 3. QuotaGuard Middleware Implementation

```javascript
// src/middleware/quotaGuard.js
import { prisma } from '../config/prisma.js';

export function checkPlanLimit(metricCode) {
  return async (request, reply) => {
    const { companyId } = request.user;

    // 1. Fetch company active subscription with plan limits
    const subscription = await prisma.subscription.findFirst({
      where: {
        companyId,
        status: { in: ['ACTIVE', 'TRIALING'] }
      },
      include: {
        plan: {
          include: {
            limits: { where: { code: metricCode } }
          }
        }
      }
    });

    if (!subscription || !subscription.plan.limits.length) {
      return reply.code(403).send({
        success: false,
        code: 'FEATURE_LIMIT_UNDEFINED',
        message: `Your company plan does not permit access to ${metricCode}`
      });
    }

    const maxAllowed = subscription.plan.limits[0].limitValue;

    // 2. Fetch current usage counter
    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const counter = await prisma.usageCounter.findUnique({
      where: {
        companyId_metric_periodStart: {
          companyId,
          metric: metricCode,
          periodStart
        }
      }
    });

    const currentUsage = counter ? counter.currentValue : 0n;

    if (currentUsage >= maxAllowed) {
      return reply.code(429).send({
        success: false,
        code: 'QUOTA_EXCEEDED',
        message: `Plan limit of ${maxAllowed} reached for ${metricCode}. Please upgrade your subscription.`,
        currentUsage: Number(currentUsage),
        maxAllowed: Number(maxAllowed)
      });
    }
  };
}
```

---

## 4. Idempotent Payment Webhook Service

```javascript
// src/services/billing/webhook.service.js
import { prisma } from '../../config/prisma.js';

export async function handlePaymentWebhook({ provider, providerEventId, eventType, payload }) {
  // Step 1: Idempotency Check
  const existing = await prisma.billingEvent.findUnique({
    where: {
      provider_providerEventId: { provider, providerEventId }
    }
  });

  if (existing && existing.processedAt) {
    return { status: 'ALREADY_PROCESSED' };
  }

  // Record raw event in buffer
  const billingEvent = await prisma.billingEvent.upsert({
    where: { provider_providerEventId: { provider, providerEventId } },
    update: {},
    create: { provider, providerEventId, eventType, payload }
  });

  try {
    if (eventType === 'invoice.payment_succeeded' || eventType === 'order.paid') {
      const { subscriptionId, amount, invoiceNumber, paymentId } = payload;

      await prisma.$transaction(async (tx) => {
        const sub = await tx.subscription.findFirst({
          where: { providerSubscriptionId: subscriptionId }
        });

        if (!sub) return;

        // Create Invoice
        const invoice = await tx.invoice.create({
          data: {
            companyId: sub.companyId,
            subscriptionId: sub.id,
            invoiceNumber,
            amount,
            status: 'PAID',
            paidAt: new Date()
          }
        });

        // Record Payment
        await tx.payment.create({
          data: {
            companyId: sub.companyId,
            subscriptionId: sub.id,
            invoiceId: invoice.id,
            provider,
            providerPaymentId: paymentId,
            status: 'SUCCESS',
            amount,
            paidAt: new Date()
          }
        });

        // Mark Subscription ACTIVE
        await tx.subscription.update({
          where: { id: sub.id },
          data: { status: 'ACTIVE' }
        });
      });
    }

    await prisma.billingEvent.update({
      where: { id: billingEvent.id },
      data: { processedAt: new Date() }
    });

    return { status: 'SUCCESS' };
  } catch (err) {
    await prisma.billingEvent.update({
      where: { id: billingEvent.id },
      data: { failedAt: new Date(), errorMessage: err.message }
    });
    throw err;
  }
}
```
