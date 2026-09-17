# 💳 Subscription & Billing Architecture

> Complete technical guide to SaaS plans, subscription lifecycle, invoicing, payment webhooks, and usage metering in ProjectHub.

---

## 📋 Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Domain Models & Schema](#domain-models--schema)
   - [Plan](#1-plan-model)
   - [Feature](#2-feature-model)
   - [PlanFeature](#3-planfeature-model)
   - [PlanLimit](#4-planlimit-model)
   - [Subscription](#5-subscription-model)
   - [SubscriptionEvent](#6-subscriptionevent-model)
   - [BillingCustomer](#7-billingcustomer-model)
   - [Invoice & InvoiceItem](#8-invoice--invoiceitem-models)
   - [Payment](#9-payment-model)
   - [BillingEvent](#10-billingevent-model)
   - [UsageCounter & UsageEvent](#11-usagecounter--usageevent-models)
3. [Subscription Lifecycle & State Machine](#subscription-lifecycle--state-machine)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Seed / Create SaaS Plans & Features](#example-1-seed--create-saas-plans--features)
   - [Example 2: Start Subscription / Checkout Creation](#example-2-start-subscription--checkout-creation)
   - [Example 3: Payment Webhook Handler (Stripe / Razorpay)](#example-3-payment-webhook-handler-stripe--razorpay)
   - [Example 4: Feature Gate & Quota Limit Middleware](#example-4-feature-gate--quota-limit-middleware)
   - [Example 5: Plan Upgrade / Downgrade Transaction](#example-5-plan-upgrade--downgrade-transaction)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🏗️ Architecture Overview

ProjectHub implements a multi-tiered **SaaS Billing Engine** supporting:
- **Feature Flags & Limits**: Boolean switches (e.g., AI document assistant) and quantitative quotas (e.g., max projects, storage GB).
- **Subscription States**: Support for trials, active renewals, grace periods (`PAST_DUE`), pauses, and cancellations.
- **Provider Agnostic Webhooks**: Stores incoming payment events in an idempotent log (`BillingEvent`) before updating subscriptions and invoices.
- **Usage Metering**: Tracks real-time resource consumption (`UsageCounter`) and auditable usage events (`UsageEvent`) per billing window.

```mermaid
flowchart TD
    Tenant[Company / Tenant] -->|Has One| Sub[Subscription]
    Sub -->|Belongs to| Plan[Plan]
    Plan -->|Defines| PF[PlanFeature / Feature]
    Plan -->|Defines| PL[PlanLimit]
    Tenant -->|Metered By| UC[UsageCounter]
    Tenant -->|Generates| UE[UsageEvent]
    Tenant -->|Owns| BC[BillingCustomer]
    BC -->|Generates| Inv[Invoice]
    Inv -->|Has Many| II[InvoiceItem]
    Inv -->|Paid Via| Pay[Payment]
    Webhook[Payment Gateway Webhook] -->|Idempotent Ingestion| BE[BillingEvent]
    BE -->|Triggers Update| Sub
    BE -->|Marks Paid| Inv
```

---

## 🏛️ Domain Models & Schema

### 1. Plan Model

**Purpose:** Defines SaaS packaging tiers (e.g., Free Trial, Starter, Professional, Enterprise).

```prisma
model Plan {
  id           String         @id @default(uuid()) @db.Uuid
  name         String
  code         String         @unique
  slug         String?
  description  String?
  priceMonthly Decimal        @db.Decimal(12, 2)
  priceYearly  Decimal        @db.Decimal(12, 2)
  currency     String         @default("INR")
  trialDays    Int            @default(0)
  status       PlanStatus     @default(ACTIVE)
  isPublic     Boolean        @default(true)
  createdAt    DateTime       @default(now())
  updatedAt    DateTime       @updatedAt

  features      PlanFeature[]
  subscriptions Subscription[]
  limits        PlanLimit[]

  @@index([status])
  @@map("plans")
}

enum PlanStatus {
  DRAFT
  ACTIVE
  ARCHIVED
}
```

---

### 2. Feature Model

**Purpose:** Master catalog of capabilities available in the application.

```prisma
model Feature {
  id          String        @id @default(uuid()) @db.Uuid
  code        String        @unique
  name        String
  description String?
  type        FeatureType
  isActive    Boolean       @default(true)
  createdAt   DateTime      @default(now())
  updatedAt   DateTime      @updatedAt

  plans       PlanFeature[]

  @@map("features")
}

enum FeatureType {
  BOOLEAN   // Feature toggle (On/Off)
  LIMIT     // Numeric threshold (tracked via PlanLimit)
}
```

---

### 3. PlanFeature Model

**Purpose:** Many-to-many link associating features to plans with JSON configuration values.

```prisma
model PlanFeature {
  planId    String   @db.Uuid
  featureId String   @db.Uuid
  value     Json

  plan      Plan     @relation(fields: [planId], references: [id], onDelete: Cascade)
  feature   Feature  @relation(fields: [featureId], references: [id], onDelete: Cascade)

  @@id([planId, featureId])
  @@map("plan_features")
}
```

---

### 4. PlanLimit Model

**Purpose:** Hard or soft quantitative boundaries enforced on a plan.

```prisma
model PlanLimit {
  id          String    @id @default(uuid()) @db.Uuid
  planId      String    @db.Uuid
  code        String    // e.g. "MAX_PROJECTS", "STORAGE_GB", "AI_MONTHLY_TOKENS"
  name        String
  type        LimitType
  limitValue  BigInt
  resetPeriod String?   // "MONTHLY", "NEVER"
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  plan        Plan      @relation(fields: [planId], references: [id], onDelete: Cascade)

  @@unique([planId, code])
  @@map("plan_limits")
}

enum LimitType {
  COUNT
  STORAGE_BYTES
  TOKENS
  CREDITS
  REQUESTS
}
```

---

### 5. Subscription Model

**Purpose:** Active commercial contract between a Company (tenant) and a Plan.

```prisma
model Subscription {
  id                     String             @id @default(uuid()) @db.Uuid
  companyId              String             @db.Uuid
  planId                 String             @db.Uuid
  status                 SubscriptionStatus @default(TRIALING)
  billingInterval        BillingInterval
  provider               String?            // "STRIPE", "RAZORPAY"
  providerCustomerId     String?
  providerSubscriptionId String?
  trialStart             DateTime?
  trialEnd               DateTime?
  currentPeriodStart     DateTime
  currentPeriodEnd       DateTime
  cancelledAt            DateTime?
  cancelAtPeriodEnd      Boolean            @default(false)
  createdAt              DateTime           @default(now())
  updatedAt              DateTime           @updatedAt

  company                Company            @relation(fields: [companyId], references: [id])
  plan                   Plan               @relation(fields: [planId], references: [id])
  events                 SubscriptionEvent[]
  invoices               Invoice[]
  payments               Payment[]

  @@index([companyId])
  @@index([companyId, status])
  @@index([providerSubscriptionId])
  @@map("subscriptions")
}

enum SubscriptionStatus {
  TRIALING
  PAST_DUE
  PAUSED
  ACTIVE
  CANCELLED
  EXPIRED
}

enum BillingInterval {
  MONTHLY
  ANNUAL
}
```

---

### 6. SubscriptionEvent Model

**Purpose:** Immutable audit ledger of all lifecycle shifts (upgrades, downgrades, payment failures, renewals).

```prisma
model SubscriptionEvent {
  id              String                @id @default(uuid()) @db.Uuid
  subscriptionId  String                @db.Uuid
  eventType       SubscriptionEventType
  providerEventId String?
  previousPlanId  String?               @db.Uuid
  newPlanId       String?               @db.Uuid
  metadata        Json?
  createdAt       DateTime              @default(now())

  subscription    Subscription          @relation(fields: [subscriptionId], references: [id], onDelete: Cascade)

  @@index([subscriptionId])
  @@index([eventType])
  @@index([providerEventId])
  @@map("subscription_events")
}

enum SubscriptionEventType {
  CREATED
  ACTIVATED
  UPGRADED
  DOWNGRADED
  RENEWED
  PAYMENT_SUCCESS
  PAYMENT_FAILED
  CANCELLED
  PAUSED
  RESUMED
  EXPIRED
  TRIAL_STARTED
  TRIAL_ENDED
}
```

---

### 7. BillingCustomer Model

**Purpose:** Maps internal tenant (`companyId`) to external payment gateway customer identifiers (Stripe `cus_xxx` or Razorpay `cust_xxx`).

```prisma
model BillingCustomer {
  id                 String    @id @default(uuid()) @db.Uuid
  companyId          String    @unique @db.Uuid
  provider           String    // "STRIPE", "RAZORPAY"
  providerCustomerId String
  billingEmail       String?
  createdAt          DateTime  @default(now())
  updatedAt          DateTime  @updatedAt

  company            Company   @relation(fields: [companyId], references: [id], onDelete: Cascade)
  invoices           Invoice[]

  @@unique([provider, providerCustomerId])
  @@map("billing_customers")
}
```

---

### 8. Invoice & InvoiceItem Models

**Purpose:** Commercial records generated for subscription recurring charges or one-off add-ons.

```prisma
model Invoice {
  id                String           @id @default(uuid()) @db.Uuid
  companyId         String           @db.Uuid
  subscriptionId    String?          @db.Uuid
  billingCustomerId String?          @db.Uuid
  invoiceNumber     String?          @unique
  amount            Decimal          @db.Decimal(12, 2)
  currency          String           @default("INR")
  status            InvoiceStatus    @default(DRAFT)
  providerInvoiceId String?
  issuedAt          DateTime?
  dueAt             DateTime?
  paidAt            DateTime?
  metadata          Json?
  createdAt         DateTime         @default(now())
  updatedAt         DateTime         @updatedAt

  company           Company          @relation(fields: [companyId], references: [id])
  subscription      Subscription?    @relation(fields: [subscriptionId], references: [id], onDelete: SetNull)
  billingCustomer   BillingCustomer? @relation(fields: [billingCustomerId], references: [id], onDelete: SetNull)
  items             InvoiceItem[]
  payments          Payment[]

  @@index([companyId])
  @@index([subscriptionId])
  @@index([status])
  @@map("invoices")
}

model InvoiceItem {
  id          String   @id @default(uuid()) @db.Uuid
  invoiceId   String   @db.Uuid
  description String
  quantity    Decimal  @db.Decimal(12, 2)
  unitPrice   Decimal  @db.Decimal(12, 2)
  amount      Decimal  @db.Decimal(12, 2)
  metadata    Json?
  createdAt   DateTime @default(now())

  invoice     Invoice  @relation(fields: [invoiceId], references: [id], onDelete: Cascade)

  @@index([invoiceId])
  @@map("invoice_items")
}

enum InvoiceStatus {
  DRAFT
  OPEN
  PAID
  VOID
  UNCOLLECTIBLE
  FAILED
}
```

---

### 9. Payment Model

**Purpose:** Captures payment transactions processed against invoices or subscriptions.

```prisma
model Payment {
  id                String        @id @default(uuid()) @db.Uuid
  companyId         String        @db.Uuid
  subscriptionId    String?       @db.Uuid
  invoiceId         String?       @db.Uuid
  provider          String
  providerPaymentId String?
  status            PaymentStatus @default(PENDING)
  amount            Decimal       @db.Decimal(12, 2)
  currency          String        @default("INR")
  paidAt            DateTime?
  metadata          Json?
  createdAt         DateTime      @default(now())
  updatedAt         DateTime      @updatedAt

  company           Company       @relation(fields: [companyId], references: [id])
  subscription      Subscription? @relation(fields: [subscriptionId], references: [id], onDelete: SetNull)
  invoice           Invoice?      @relation(fields: [invoiceId], references: [id], onDelete: SetNull)

  @@index([companyId])
  @@index([subscriptionId])
  @@index([invoiceId])
  @@index([providerPaymentId])
  @@map("payments")
}

enum PaymentStatus {
  PENDING
  SUCCESS
  FAILED
  REFUNDED
  PARTIALLY_REFUNDED
}
```

---

### 10. BillingEvent Model

**Purpose:** Idempotency buffer for raw webhooks from Stripe/Razorpay to prevent duplicate processing.

```prisma
model BillingEvent {
  id              String    @id @default(uuid()) @db.Uuid
  companyId       String?   @db.Uuid
  provider        String    // "STRIPE", "RAZORPAY"
  providerEventId String
  eventType       String    // "payment_intent.succeeded", "invoice.payment_failed"
  payload         Json
  processedAt     DateTime?
  failedAt        DateTime?
  errorMessage    String?
  createdAt       DateTime  @default(now())

  company         Company?  @relation(fields: [companyId], references: [id], onDelete: SetNull)

  @@unique([provider, providerEventId])
  @@index([companyId])
  @@index([eventType])
  @@index([processedAt])
  @@map("billing_events")
}
```

---

### 11. UsageCounter & UsageEvent Models

**Purpose:** Real-time quota monitoring and aggregate usage billing.

```prisma
model UsageCounter {
  id           String    @id @default(uuid()) @db.Uuid
  companyId    String    @db.Uuid
  metric       String    // e.g., "AI_TOKENS", "ACTIVE_PROJECTS", "STORAGE_BYTES"
  currentValue BigInt    @default(0)
  periodStart  DateTime
  periodEnd    DateTime?
  updatedAt    DateTime  @updatedAt
  createdAt    DateTime  @default(now())

  company      Company   @relation(fields: [companyId], references: [id], onDelete: Cascade)

  @@unique([companyId, metric, periodStart])
  @@index([companyId])
  @@index([metric])
  @@map("usage_counters")
}

model UsageEvent {
  id         String   @id @default(uuid()) @db.Uuid
  companyId  String   @db.Uuid
  metric     String
  quantity   BigInt
  entityType String?  // "Project", "FileAsset", "AIRequest"
  entityId   String?
  metadata   Json?
  createdAt  DateTime @default(now())

  company    Company  @relation(fields: [companyId], references: [id], onDelete: Cascade)

  @@index([companyId])
  @@index([companyId, metric, createdAt])
  @@index([entityType, entityId])
  @@map("usage_events")
}
```

---

## 🔄 Subscription Lifecycle & State Machine

```mermaid
stateDiagram-v2
    [*] --> TRIALING : Company Created (14-day trial)
    TRIALING --> ACTIVE : Payment Method Added & First Invoice Paid
    TRIALING --> EXPIRED : Trial Ends Without Payment
    ACTIVE --> PAST_DUE : Recurring Payment Fails
    PAST_DUE --> ACTIVE : Retry Payment Succeeds
    PAST_DUE --> CANCELLED : Grace Period Exceeded (7 days)
    ACTIVE --> PAUSED : Manual Pause Requested
    PAUSED --> ACTIVE : Resumed
    ACTIVE --> CANCELLED : Customer Requests Cancellation (Immediate or End-of-period)
    CANCELLED --> [*]
```

---

## 💻 Backend Implementation Examples

### Example 1: Seed / Create SaaS Plans & Features

```javascript
// src/services/billing/plan.service.js
import { prisma } from '../../config/prisma.js';

export async function seedSubscriptionPlans() {
  return await prisma.$transaction(async (tx) => {
    // 1. Create Feature Flags & Limits
    const aiFeature = await tx.feature.upsert({
      where: { code: 'AI_ASSISTANT' },
      update: {},
      create: {
        code: 'AI_ASSISTANT',
        name: 'AI Document Assistant',
        description: 'Auto-generate and review document sections with LLMs',
        type: 'BOOLEAN'
      }
    });

    const projectQuota = await tx.feature.upsert({
      where: { code: 'PROJECT_QUOTA' },
      update: {},
      create: {
        code: 'PROJECT_QUOTA',
        name: 'Project Quota',
        description: 'Number of active concurrent projects allowed',
        type: 'LIMIT'
      }
    });

    // 2. Create Pro Plan
    const proPlan = await tx.plan.upsert({
      where: { code: 'PRO_MONTHLY' },
      update: {},
      create: {
        name: 'ProjectHub Professional',
        code: 'PRO_MONTHLY',
        slug: 'pro-monthly',
        description: 'Ideal for growing agencies and product teams',
        priceMonthly: 4999.00,
        priceYearly: 49990.00,
        currency: 'INR',
        trialDays: 14,
        status: 'ACTIVE',
        isPublic: true,
        limits: {
          create: [
            {
              code: 'MAX_PROJECTS',
              name: 'Maximum Active Projects',
              type: 'COUNT',
              limitValue: 50n
            },
            {
              code: 'STORAGE_BYTES',
              name: 'Max Cloud Storage',
              type: 'STORAGE_BYTES',
              limitValue: 53687091200n // 50 GB
            },
            {
              code: 'AI_MONTHLY_TOKENS',
              name: 'Monthly AI Token Quota',
              type: 'TOKENS',
              limitValue: 1000000n, // 1 Million tokens
              resetPeriod: 'MONTHLY'
            }
          ]
        },
        features: {
          create: [
            {
              featureId: aiFeature.id,
              value: { enabled: true, maxRequestsPerDay: 500 }
            },
            {
              featureId: projectQuota.id,
              value: { max: 50 }
            }
          ]
        }
      },
      include: { limits: true, features: true }
    });

    return proPlan;
  });
}
```

---

### Example 2: Start Subscription / Checkout Creation

```javascript
// src/services/billing/subscription.service.js
import { prisma } from '../../config/prisma.js';

export async function initiateSubscriptionCheckout({ companyId, planId, billingInterval }) {
  const plan = await prisma.plan.findUnique({
    where: { id: planId },
    include: { limits: true }
  });

  if (!plan || plan.status !== 'ACTIVE') {
    throw new Error('Selected plan is not available for purchase');
  }

  const now = new Date();
  const periodEnd = new Date(now);
  if (billingInterval === 'ANNUAL') {
    periodEnd.setFullYear(periodEnd.getFullYear() + 1);
  } else {
    periodEnd.setMonth(periodEnd.getMonth() + 1);
  }

  // Create or retrieve Subscription in TRIALING or PENDING state
  const subscription = await prisma.subscription.create({
    data: {
      companyId,
      planId: plan.id,
      status: plan.trialDays > 0 ? 'TRIALING' : 'PAST_DUE',
      billingInterval,
      trialStart: plan.trialDays > 0 ? now : null,
      trialEnd: plan.trialDays > 0 ? new Date(now.getTime() + plan.trialDays * 86400000) : null,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      events: {
        create: {
          eventType: plan.trialDays > 0 ? 'TRIAL_STARTED' : 'CREATED',
          newPlanId: plan.id,
          metadata: { planCode: plan.code, interval: billingInterval }
        }
      }
    }
  });

  return subscription;
}
```

---

### Example 3: Payment Webhook Handler (Stripe / Razorpay)

```javascript
// src/services/billing/webhook.service.js
import { prisma } from '../../config/prisma.js';

export async function processPaymentGatewayWebhook({
  provider,
  providerEventId,
  eventType,
  payload
}) {
  // Step 1: Idempotency Check
  const existingEvent = await prisma.billingEvent.findUnique({
    where: {
      provider_providerEventId: {
        provider,
        providerEventId
      }
    }
  });

  if (existingEvent && existingEvent.processedAt) {
    return { status: 'ALREADY_PROCESSED' };
  }

  // Record raw event in billing buffer
  const billingEvent = await prisma.billingEvent.upsert({
    where: {
      provider_providerEventId: { provider, providerEventId }
    },
    update: {},
    create: {
      provider,
      providerEventId,
      eventType,
      payload
    }
  });

  try {
    if (eventType === 'invoice.payment_succeeded' || eventType === 'order.paid') {
      const { customerId, subscriptionId, invoiceNumber, amount, paymentId } = payload;

      await prisma.$transaction(async (tx) => {
        // Find subscription by provider ID
        const subscription = await tx.subscription.findFirst({
          where: { providerSubscriptionId: subscriptionId }
        });

        if (!subscription) return;

        // 1. Create or Update Invoice
        const invoice = await tx.invoice.create({
          data: {
            companyId: subscription.companyId,
            subscriptionId: subscription.id,
            invoiceNumber,
            amount,
            currency: 'INR',
            status: 'PAID',
            paidAt: new Date(),
            items: {
              create: {
                description: `Subscription recurring charge - ${subscription.billingInterval}`,
                quantity: 1,
                unitPrice: amount,
                amount
              }
            }
          }
        });

        // 2. Record Payment Entry
        await tx.payment.create({
          data: {
            companyId: subscription.companyId,
            subscriptionId: subscription.id,
            invoiceId: invoice.id,
            provider,
            providerPaymentId: paymentId,
            status: 'SUCCESS',
            amount,
            paidAt: new Date()
          }
        });

        // 3. Mark Subscription Active & extend period
        const nextPeriodEnd = new Date(subscription.currentPeriodEnd);
        nextPeriodEnd.setMonth(nextPeriodEnd.getMonth() + 1);

        await tx.subscription.update({
          where: { id: subscription.id },
          data: {
            status: 'ACTIVE',
            currentPeriodStart: subscription.currentPeriodEnd,
            currentPeriodEnd: nextPeriodEnd
          }
        });

        // 4. Audit Event
        await tx.subscriptionEvent.create({
          data: {
            subscriptionId: subscription.id,
            eventType: 'PAYMENT_SUCCESS',
            providerEventId,
            metadata: { invoiceId: invoice.id, amount }
          }
        });
      });
    }

    // Mark billing event completed
    await prisma.billingEvent.update({
      where: { id: billingEvent.id },
      data: { processedAt: new Date() }
    });

    return { status: 'SUCCESS' };
  } catch (error) {
    await prisma.billingEvent.update({
      where: { id: billingEvent.id },
      data: { failedAt: new Date(), errorMessage: error.message }
    });
    throw error;
  }
}
```

---

### Example 4: Feature Gate & Quota Limit Middleware

```javascript
// src/middleware/quotaGuard.js
import { prisma } from '../config/prisma.js';

export function checkPlanLimit(metricCode) {
  return async (request, reply) => {
    const companyId = request.user.companyId;

    // 1. Fetch current subscription with active limits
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
      return reply.status(403).send({
        success: false,
        code: 'FEATURE_LIMIT_UNDEFINED',
        message: `Your company plan does not permit access to ${metricCode}`
      });
    }

    const maxAllowed = subscription.plan.limits[0].limitValue;

    // 2. Fetch current usage counter for current billing cycle
    const usage = await prisma.usageCounter.findFirst({
      where: {
        companyId,
        metric: metricCode,
        periodStart: { lte: new Date() }
      },
      orderBy: { periodStart: 'desc' }
    });

    const currentUsed = usage ? usage.currentValue : 0n;

    if (currentUsed >= maxAllowed) {
      return reply.status(429).send({
        success: false,
        code: 'LIMIT_EXCEEDED',
        message: `Plan limit of ${maxAllowed} reached for ${metricCode}. Please upgrade your subscription.`,
        currentUsed: Number(currentUsed),
        maxAllowed: Number(maxAllowed)
      });
    }
  };
}
```

---

### Example 5: Plan Upgrade / Downgrade Transaction

```javascript
// src/services/billing/upgrade.service.js
import { prisma } from '../../config/prisma.js';

export async function changeSubscriptionPlan({ companyId, newPlanId }) {
  return await prisma.$transaction(async (tx) => {
    const currentSub = await tx.subscription.findFirst({
      where: { companyId, status: 'ACTIVE' }
    });

    if (!currentSub) {
      throw new Error('No active subscription found to upgrade');
    }

    const targetPlan = await tx.plan.findUniqueOrThrow({
      where: { id: newPlanId }
    });

    const isUpgrade = targetPlan.priceMonthly > currentSub.priceMonthly;

    // Update subscription plan
    const updatedSub = await tx.subscription.update({
      where: { id: currentSub.id },
      data: {
        planId: targetPlan.id,
        updatedAt: new Date()
      }
    });

    // Record immutable audit event
    await tx.subscriptionEvent.create({
      data: {
        subscriptionId: currentSub.id,
        eventType: isUpgrade ? 'UPGRADED' : 'DOWNGRADED',
        previousPlanId: currentSub.planId,
        newPlanId: targetPlan.id,
        metadata: {
          targetPlanCode: targetPlan.code,
          effectiveDate: new Date()
        }
      }
    });

    return updatedSub;
  });
}
```

---

## 📡 Frontend Integration Contract

### GET `/api/v1/billing/subscription`
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "subscriptionId": "8f888f88-1111-2222-3333-444444444444",
    "status": "ACTIVE",
    "plan": {
      "code": "PRO_MONTHLY",
      "name": "ProjectHub Professional",
      "price": 4999.00,
      "currency": "INR",
      "billingInterval": "MONTHLY"
    },
    "currentPeriod": {
      "start": "2026-09-01T00:00:00.000Z",
      "end": "2026-10-01T00:00:00.000Z",
      "cancelAtPeriodEnd": false
    },
    "usage": [
      {
        "metric": "MAX_PROJECTS",
        "current": 14,
        "limit": 50,
        "unit": "projects"
      },
      {
        "metric": "STORAGE_BYTES",
        "current": 10737418240,
        "limit": 53687091200,
        "unit": "bytes"
      }
    ]
  }
}
```
