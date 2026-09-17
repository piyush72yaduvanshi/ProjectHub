# 🌊 FLOW-08: Company Onboarding, Subscription & User Provisioning

> **SaaS Company registration, subscription plan limits, user invitation, role assignment, and reporting hierarchy.**

---

```mermaid
sequenceDiagram
    autonumber
    actor SuperAdmin as Platform Super-Admin
    actor CompAdmin as Company Admin
    actor Employee as New Employee
    participant API as Fastify API
    participant DB as PostgreSQL
    participant Email as Email Service (Resend)

    Note over SuperAdmin,DB: 1. Tenant Company Provisioning
    SuperAdmin->>API: POST /api/v1/platform/companies (name, slug, planId: "plan_enterprise")
    API->>DB: prisma.$transaction([<br/>  Insert Company,<br/>  Insert Subscription (status: ACTIVE),<br/>  Seed Default Roles (Company Admin, Dev Head, TL, Dev, QA, BDE)<br/>])
    API-->>SuperAdmin: Company Created (companyId: "comp_101")

    Note over CompAdmin,Email: 2. Employee Invitation
    CompAdmin->>API: POST /api/v1/users/invite (email, roleId: "role_dev", departmentId, managerId: "user_tl_01")
    API->>DB: Insert User (status: INVITED, inviteTokenHash, inviteExpiresAt)
    API->>Email: Send Invitation Email with Accept Link
    API-->>CompAdmin: 201 Created: Invitation sent

    Note over Employee,DB: 3. Password Set & Activation
    Employee->>API: POST /api/v1/auth/accept-invite (inviteToken, password, name)
    API->>DB: Verify token hash & expiry<br/>Hash password with Argon2id<br/>Update User status: ACTIVE
    API-->>Employee: Return Access Token & Refresh Token Cookie

    Note over Employee,API: 4. Authenticated Session & Tenant Context
    Employee->>API: GET /api/v1/profile (Bearer AccessToken)
    API->>API: Tenant Context Hook extracts companyId<br/>Attaches user, role, permissions, and reporting tree to request
    API-->>Employee: User Profile & Permitted Modules
```
