# 🚀 Flow Guide: Company Onboarding & User Setup

> Step-by-step walkthrough of the end-to-end company registration, multi-tenant initialization, and employee onboarding flow.

---

## 📋 Flow Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Company Owner
    participant API as Fastify API
    participant DB as PostgreSQL (Prisma)
    participant Mail as Notification Service

    Admin->>API: POST /api/v1/auth/register-company
    Note over API,DB: Transaction Begins
    API->>DB: 1. Create Company (status: ACTIVE)
    API->>DB: 2. Create CompanySetting & BillingCustomer
    API->>DB: 3. Create Owner User (status: ACTIVE)
    API->>DB: 4. Seed Default Roles (Owner, Manager, TL, Dev, QA)
    API->>DB: 5. Assign 'owner' Role to Owner User
    API->>DB: 6. Assign 14-day TRIALING Subscription (Plan: BASE)
    API->>DB: 7. Seed Default Department (Engineering) & Team
    Note over API,DB: Transaction Committed
    API->>DB: 8. Create Session & JWT Refresh Token
    API-->>Admin: Return Token + User Profile
    
    Admin->>API: POST /api/v1/users/invite (Invite Team Lead)
    API->>DB: Create User (status: INVITED) & Invitation Token
    API->>Mail: Dispatch Invitation Email with Registration Link
```

---

## 💻 Full Backend Code Walkthrough

```javascript
// src/services/onboarding/onboarding.service.js
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma.js';
import { seedCompanyRolesAndPermissions } from '../organization/seedRoles.service.js';

export async function onboardNewCompany({
  companyName,
  slug,
  email,
  phone,
  adminName,
  adminPassword
}) {
  return await prisma.$transaction(async (tx) => {
    // Step 1: Create Company Tenant
    const company = await tx.company.create({
      data: {
        name: companyName,
        slug,
        email,
        phone,
        status: 'ACTIVE',
        onboardingCompleted: true,
        settings: {
          create: {
            settings: {
              timezone: 'Asia/Kolkata',
              dateFormat: 'YYYY-MM-DD',
              allowAiAssistance: true
            }
          }
        }
      }
    });

    // Step 2: Hash Password & Create Owner User
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    const user = await tx.user.create({
      data: {
        companyId: company.id,
        name: adminName,
        email,
        phone,
        passwordHash,
        status: 'ACTIVE',
        scope: 'TENANT',
        emailVerifiedAt: new Date()
      }
    });

    // Step 3: Seed Company Roles & Permissions
    await seedCompanyRolesAndPermissions(company.id);

    // Step 4: Assign Owner Role
    const ownerRole = await tx.role.findUniqueOrThrow({
      where: {
        companyId_slug: {
          companyId: company.id,
          slug: 'owner'
        }
      }
    });

    await tx.userRole.create({
      data: {
        companyId: company.id,
        userId: user.id,
        roleId: ownerRole.id
      }
    });

    // Step 5: Assign Default Trial Subscription
    const basePlan = await tx.plan.findFirst({
      where: { status: 'ACTIVE' },
      orderBy: { priceMonthly: 'asc' }
    });

    if (basePlan) {
      const now = new Date();
      await tx.subscription.create({
        data: {
          companyId: company.id,
          planId: basePlan.id,
          status: 'TRIALING',
          billingInterval: 'MONTHLY',
          trialStart: now,
          trialEnd: new Date(now.getTime() + 14 * 86400000), // 14 days
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + 14 * 86400000),
          events: {
            create: {
              eventType: 'TRIAL_STARTED',
              newPlanId: basePlan.id
            }
          }
        }
      });
    }

    return { company, user };
  });
}
```
