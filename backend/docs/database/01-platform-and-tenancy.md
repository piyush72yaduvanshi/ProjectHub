# 🏢 Platform & Multi-Tenancy

> Foundation models for platform administration and tenant management

---

## 📋 Table of Contents

1. [Platform Administration](#platform-administration)
2. [Company/Tenant Management](#company-tenant-management)
3. [User Management](#user-management)
4. [Authentication & Sessions](#authentication--sessions)
5. [Security Events](#security-events)

---

## 1. Platform Administration

### 🎯 PlatformAdmin Model

**Purpose:** Super-admin accounts that manage the entire platform across all tenants.

**Schema:**
```prisma
model PlatformAdmin {
  id           String              @id @default(uuid())
  email        String              @unique
  passwordHash String
  name         String
  role         PlatformAdminRole   @default(SUPPORT_ADMIN)
  status       PlatformAdminStatus @default(ACTIVE)
  lastLoginAt  DateTime?
  createdAt    DateTime            @default(now())
  updatedAt    DateTime            @updatedAt
  
  sessions     PlatformAdminSession[]
  auditLogs    PlatformAuditLog[]
}

enum PlatformAdminRole {
  SUPER_ADMIN         // Full platform access
  SUPPORT_ADMIN       // Customer support
  BILLING_ADMIN       // Billing operations
  OPERATIONS_ADMIN    // System operations
}
```

**Use Cases:**
- Creating/suspending companies
- Managing billing issues
- Investigating support tickets
- System-wide operations

**Example: Create Platform Admin**
```javascript
const admin = await prisma.platformAdmin.create({
  data: {
    email: "admin@platform.com",
    passwordHash: await hash("secure_password"),
    name: "Platform Admin",
    role: "SUPER_ADMIN",
    status: "ACTIVE"
  }
});
```

**Example: Admin Login**
```javascript
// 1. Authenticate
const admin = await prisma.platformAdmin.findUnique({
  where: { email: "admin@platform.com" }
});

if (admin && await verify(password, admin.passwordHash)) {
  // 2. Create session
  const session = await prisma.platformAdminSession.create({
    data: {
      adminId: admin.id,
      refreshTokenHash: await hash(refreshToken),
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
    }
  });
  
  // 3. Update last login
  await prisma.platformAdmin.update({
    where: { id: admin.id },
    data: { lastLoginAt: new Date() }
  });
}
```

---

### 🔐 PlatformAdminSession Model

**Purpose:** Manage platform admin authentication sessions with refresh tokens.

**Schema:**
```prisma
model PlatformAdminSession {
  id               String        @id @default(uuid())
  adminId          String
  refreshTokenHash String        @unique
  ipAddress        String?
  userAgent        String?
  expiresAt        DateTime
  revokedAt        DateTime?
  lastUsedAt       DateTime?
  createdAt        DateTime      @default(now())
  
  admin            PlatformAdmin @relation(fields: [adminId], references: [id])
}
```

**Example: Session Management**
```javascript
// Revoke all sessions for an admin
await prisma.platformAdminSession.updateMany({
  where: { adminId: admin.id, revokedAt: null },
  data: { revokedAt: new Date() }
});

// Clean expired sessions
await prisma.platformAdminSession.deleteMany({
  where: {
    expiresAt: { lt: new Date() }
  }
});
```

---

### 📝 PlatformAuditLog Model

**Purpose:** Track all platform-level administrative actions.

**Example: Log Admin Action**
```javascript
await prisma.platformAuditLog.create({
  data: {
    platformAdminId: admin.id,
    companyId: company.id, // if company-specific
    action: "COMPANY_SUSPENDED",
    entityType: "Company",
    entityId: company.id,
    oldValues: { status: "ACTIVE" },
    newValues: { status: "SUSPENDED" },
    ipAddress: req.ip,
    userAgent: req.headers['user-agent']
  }
});
```

---

## 2. Company/Tenant Management

### 🏢 Company Model

**Purpose:** Central tenant entity. Every tenant-scoped data belongs to a company.

**Schema:**
```prisma
model Company {
  id          String        @id @default(uuid())
  name        String
  slug        String        @unique
  legalName   String?
  email       String
  phone       String
  website     String?
  
  status      CompanyStatus @default(PENDING)
  onboardingCompleted Boolean @default(false)
  timezone    String        @default("Asia/Kolkata")
  currency    String        @default("INR")
  logoUrl     String?
  
  createdAt   DateTime      @default(now())
  updatedAt   DateTime      @updatedAt
  deletedAt   DateTime?
  
  // Relations to ALL tenant-scoped data
  users       User[]
  projects    Project[]
  clients     Client[]
  // ... 80+ more relations
}

enum CompanyStatus {
  PENDING    // Awaiting activation
  ACTIVE     // Fully operational
  SUSPENDED  // Temporarily disabled
  CANCELLED  // Subscription ended
}
```

**Lifecycle Flow:**
```
┌─────────┐    signup     ┌─────────┐   activate   ┌────────┐
│ PENDING │──────────────>│ ACTIVE  │─────────────>│RUNNING │
└─────────┘               └─────────┘              └────────┘
                               │                        │
                               │ suspend                │
                               v                        v
                          ┌──────────┐            ┌──────────┐
                          │SUSPENDED │            │CANCELLED │
                          └──────────┘            └──────────┘
```

**Example: Complete Company Setup**
```javascript
// 1. Create company during signup
const company = await prisma.company.create({
  data: {
    name: "Acme Corporation",
    slug: "acme-corp",
    email: "contact@acme.com",
    phone: "+1234567890",
    website: "https://acme.com",
    status: "PENDING",
    onboardingCompleted: false,
    
    // Create first admin user
    users: {
      create: {
        name: "John Doe",
        email: "john@acme.com",
        passwordHash: await hash(password),
        status: "ACTIVE",
        scope: "TENANT",
        
        // Assign admin role
        memberships: {
          create: {
            role: {
              connect: { id: adminRoleId }
            }
          }
        }
      }
    },
    
    // Create billing customer
    billingCustomer: {
      create: {
        provider: "stripe",
        providerCustomerId: stripeCustomerId,
        billingEmail: "billing@acme.com"
      }
    },
    
    // Start trial subscription
    subscriptions: {
      create: {
        planId: trialPlanId,
        status: "TRIALING",
        billingInterval: "MONTHLY",
        trialStart: new Date(),
        trialEnd: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      }
    }
  },
  include: {
    users: true,
    subscriptions: true
  }
});
```

**Example: Complete Onboarding**
```javascript
await prisma.company.update({
  where: { id: companyId },
  data: {
    onboardingCompleted: true,
    status: "ACTIVE",
    logoUrl: uploadedLogoUrl,
    
    // Create default roles
    roles: {
      createMany: {
        data: [
          { name: "Admin", slug: "admin", isSystem: true },
          { name: "Manager", slug: "manager", isSystem: true },
          { name: "Developer", slug: "developer", isSystem: true },
          { name: "QA", slug: "qa", isSystem: true }
        ]
      }
    },
    
    // Create default department
    departments: {
      create: {
        name: "Engineering",
        code: "ENG",
        isActive: true
      }
    }
  }
});
```

---

### ⚙️ CompanySetting Model

**Purpose:** Store company-specific configuration as JSON.

**Example:**
```javascript
await prisma.companySetting.upsert({
  where: { companyId: company.id },
  create: {
    companyId: company.id,
    settings: {
      branding: {
        primaryColor: "#0066CC",
        logo: "https://..."
      },
      notifications: {
        emailEnabled: true,
        slackWebhook: "https://hooks.slack.com/..."
      },
      projectDefaults: {
        defaultStage: "INTAKE",
        requireApproval: true
      }
    }
  },
  update: {
    settings: { /* updated settings */ }
  }
});
```

---

## 3. User Management

### 👤 User Model

**Purpose:** Represents all users (tenant users + platform scope users).

**Schema:**
```prisma
model User {
  id          String            @id @default(uuid())
  companyId   String?           // null for platform-scope users
  
  scope       PlatformUserScope @default(TENANT)
  
  name        String
  email       String            @unique
  passwordHash String?
  phone       String?
  avatarUrl   String?
  
  managerId   String?           // Reports-to hierarchy
  
  status      UserStatus        @default(INVITED)
  
  emailVerifiedAt    DateTime?
  mustChangePassword Boolean   @default(false)
  lastLoginAt DateTime?
  
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  deletedAt   DateTime?
  
  // Hierarchy
  manager      User?  @relation("UserHierarchy", fields: [managerId])
  subordinates User[] @relation("UserHierarchy")
  
  // Roles & Permissions
  memberships UserRole[]
  
  // 80+ other relations...
}

enum UserStatus {
  INVITED     // Invitation sent
  ACTIVE      // Email verified, active
  INACTIVE    // Temporarily disabled
  SUSPENDED   // Admin suspended
  DELETED     // Soft deleted
}
```

**User Hierarchy Example:**
```
CEO (managerId: null)
├── CTO (managerId: CEO.id)
│   ├── Backend Lead (managerId: CTO.id)
│   │   ├── Senior Dev 1
│   │   └── Senior Dev 2
│   └── Frontend Lead
│       ├── UI Developer
│       └── UX Developer
└── COO (managerId: CEO.id)
    └── Operations Manager
```

**Example: Create User with Hierarchy**
```javascript
const seniorDev = await prisma.user.create({
  data: {
    companyId: company.id,
    name: "Alice Developer",
    email: "alice@acme.com",
    passwordHash: await hash(tempPassword),
    managerId: backendLeadId,  // Reports to backend lead
    status: "INVITED",
    mustChangePassword: true,
    
    // Assign role
    memberships: {
      create: {
        companyId: company.id,
        roleId: developerRoleId
      }
    }
  }
});

// Send invitation email
await sendInvitationEmail(seniorDev.email, invitationToken);
```

**Example: Get Team Hierarchy**
```javascript
const cto = await prisma.user.findUnique({
  where: { id: ctoId },
  include: {
    subordinates: {
      include: {
        subordinates: {  // Nested 2 levels
          include: {
            subordinates: true
          }
        }
      }
    }
  }
});

// Result structure:
// CTO
//  ├─ Backend Lead
//  │   ├─ Senior Dev 1
//  │   └─ Senior Dev 2
//  └─ Frontend Lead
```

---

### 🎫 Invitation Model

**Purpose:** Manage user invitations before account creation.

**Invitation Flow:**
```
┌──────────┐   send invite   ┌─────────┐   accept   ┌─────────┐
│ PENDING  │────────────────>│ SENT    │───────────>│ACCEPTED │
└──────────┘                 └─────────┘            └─────────┘
     │                            │
     │ expires                    │ revoke
     v                            v
┌─────────┐                  ┌─────────┐
│ EXPIRED │                  │ REVOKED │
└─────────┘                  └─────────┘
```

**Example: Send Invitation**
```javascript
const token = crypto.randomBytes(32).toString('hex');
const tokenHash = await hash(token);

const invitation = await prisma.invitation.create({
  data: {
    companyId: company.id,
    email: "newuser@acme.com",
    name: "New User",
    tokenHash: tokenHash,
    roleId: developerRoleId,
    reportsToId: managerId,
    status: "PENDING",
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    invitedById: currentUser.id
  }
});

// Send email with link
const inviteLink = `https://app.acme.com/accept-invite?token=${token}`;
await sendEmail(invitation.email, inviteLink);
```

**Example: Accept Invitation**
```javascript
// 1. Verify token
const invitation = await prisma.invitation.findFirst({
  where: {
    tokenHash: await hash(token),
    status: "PENDING",
    expiresAt: { gt: new Date() }
  }
});

if (!invitation) throw new Error("Invalid or expired invitation");

// 2. Create user
const user = await prisma.user.create({
  data: {
    companyId: invitation.companyId,
    email: invitation.email,
    name: invitation.name,
    passwordHash: await hash(password),
    managerId: invitation.reportsToId,
    status: "ACTIVE",
    emailVerifiedAt: new Date(),
    
    memberships: invitation.roleId ? {
      create: {
        companyId: invitation.companyId,
        roleId: invitation.roleId
      }
    } : undefined
  }
});

// 3. Mark invitation as accepted
await prisma.invitation.update({
  where: { id: invitation.id },
  data: {
    status: "ACCEPTED",
    acceptedAt: new Date()
  }
});
```

---

## 4. Authentication & Sessions

### 🔐 Session Models

**UserSession vs Session:**
- `UserSession`: Primary session model (preferred)
- `Session`: Legacy/alternative session model

**Example: Login Flow**
```javascript
// 1. Authenticate user
const user = await prisma.user.findUnique({
  where: { email: credentials.email },
  include: { company: true }
});

if (!user || !(await verify(credentials.password, user.passwordHash))) {
  throw new Error("Invalid credentials");
}

// 2. Create session
const refreshToken = crypto.randomBytes(32).toString('hex');
const session = await prisma.userSession.create({
  data: {
    userId: user.id,
    companyId: user.companyId,
    refreshTokenHash: await hash(refreshToken),
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    lastUsedAt: new Date()
  }
});

// 3. Generate tokens
const accessToken = jwt.sign(
  {
    userId: user.id,
    companyId: user.companyId,
    email: user.email,
    sessionId: session.id
  },
  JWT_SECRET,
  { expiresIn: '15m' }
);

// 4. Update last login
await prisma.user.update({
  where: { id: user.id },
  data: { lastLoginAt: new Date() }
});

// 5. Log security event
await prisma.securityEvent.create({
  data: {
    companyId: user.companyId,
    userId: user.id,
    type: "LOGIN_SUCCESS",
    ipAddress: req.ip,
    userAgent: req.headers['user-agent']
  }
});

return { accessToken, refreshToken };
```

**Example: Token Refresh**
```javascript
const session = await prisma.userSession.findFirst({
  where: {
    refreshTokenHash: await hash(refreshToken),
    expiresAt: { gt: new Date() },
    revokedAt: null
  },
  include: { user: true }
});

if (!session) throw new Error("Invalid session");

// Update last used
await prisma.userSession.update({
  where: { id: session.id },
  data: { lastUsedAt: new Date() }
});

// Generate new access token
const accessToken = jwt.sign(
  {
    userId: session.userId,
    companyId: session.companyId,
    sessionId: session.id
  },
  JWT_SECRET,
  { expiresIn: '15m' }
);

return { accessToken };
```

**Example: Logout**
```javascript
await prisma.userSession.update({
  where: { id: sessionId },
  data: { revokedAt: new Date() }
});

await prisma.securityEvent.create({
  data: {
    companyId: user.companyId,
    userId: user.id,
    type: "LOGOUT",
    ipAddress: req.ip
  }
});
```

---

### 🔑 Password Reset Flow

**PasswordResetToken Model**

```javascript
// 1. Request password reset
const token = crypto.randomBytes(32).toString('hex');
const resetToken = await prisma.passwordResetToken.create({
  data: {
    userId: user.id,
    tokenHash: await hash(token),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000) // 1 hour
  }
});

await sendPasswordResetEmail(user.email, token);

// 2. Verify and reset password
const resetToken = await prisma.passwordResetToken.findFirst({
  where: {
    tokenHash: await hash(token),
    expiresAt: { gt: new Date() },
    usedAt: null
  }
});

if (!resetToken) throw new Error("Invalid or expired token");

// 3. Update password
await prisma.user.update({
  where: { id: resetToken.userId },
  data: { passwordHash: await hash(newPassword) }
});

// 4. Mark token as used
await prisma.passwordResetToken.update({
  where: { id: resetToken.id },
  data: { usedAt: new Date() }
});

// 5. Revoke all sessions
await prisma.userSession.updateMany({
  where: { userId: resetToken.userId },
  data: { revokedAt: new Date() }
});

// 6. Log event
await prisma.securityEvent.create({
  data: {
    userId: resetToken.userId,
    type: "PASSWORD_RESET",
    ipAddress: req.ip
  }
});
```

---

## 5. Security Events

### 🔒 SecurityEvent Model

**Purpose:** Track all security-related events for auditing and monitoring.

**Example: Track Security Events**
```javascript
// Failed login attempt
await prisma.securityEvent.create({
  data: {
    companyId: company.id,
    userId: null,  // Unknown user
    type: "LOGIN_FAILED",
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    metadata: {
      email: attemptedEmail,
      reason: "Invalid credentials"
    }
  }
});

// Suspicious activity detection
const recentFailures = await prisma.securityEvent.count({
  where: {
    type: "LOGIN_FAILED",
    ipAddress: req.ip,
    createdAt: { gt: new Date(Date.now() - 10 * 60 * 1000) } // Last 10 mins
  }
});

if (recentFailures >= 5) {
  await prisma.securityEvent.create({
    data: {
      type: "SUSPICIOUS_ACTIVITY",
      ipAddress: req.ip,
      metadata: { reason: "Multiple failed login attempts" }
    }
  });
  
  // Lock account if user identified
  if (userId) {
    await prisma.user.update({
      where: { id: userId },
      data: { status: "SUSPENDED" }
    });
    
    await prisma.securityEvent.create({
      data: {
        userId: userId,
        type: "ACCOUNT_LOCKED",
        ipAddress: req.ip
      }
    });
  }
}
```

---

## 🎯 Complete Example: User Onboarding Journey

```javascript
async function completeUserOnboarding() {
  // 1. Company signs up
  const company = await createCompany({
    name: "Tech Startup",
    email: "contact@startup.com",
    adminEmail: "founder@startup.com",
    adminName: "Jane Founder",
    adminPassword: "SecurePass123!"
  });
  
  // 2. Admin activates account
  await verifyEmail(company.users[0].id, emailVerificationToken);
  
  // 3. Admin completes onboarding
  await completeCompanyOnboarding(company.id, {
    logo: logoFile,
    timezone: "America/New_York",
    currency: "USD"
  });
  
  // 4. Admin invites team
  const invitations = await Promise.all([
    inviteUser(company.id, "cto@startup.com", "CTO", "ADMIN"),
    inviteUser(company.id, "dev1@startup.com", "Developer", "DEVELOPER"),
    inviteUser(company.id, "qa@startup.com", "QA Lead", "QA")
  ]);
  
  // 5. Team members accept invitations
  for (const invite of invitations) {
    await acceptInvitation(invite.tokenHash, {
      password: "TempPassword123!",
      name: invite.name
    });
  }
  
  // 6. Setup organization structure
  await setupOrganization(company.id, {
    departments: [
      { name: "Engineering", code: "ENG" },
      { name: "Operations", code: "OPS" }
    ],
    teams: [
      { name: "Backend Team", departmentCode: "ENG" },
      { name: "Frontend Team", departmentCode: "ENG" }
    ]
  });
  
  return company;
}
```

---

## 🔗 Related Documentation

- **Next:** [Subscription & Billing →](./02-subscription-billing.md)
- **See Also:** [Organization Structure](./03-organization.md)
- **Flow Diagram:** [User Onboarding Flow](./flows/user-onboarding.md)

