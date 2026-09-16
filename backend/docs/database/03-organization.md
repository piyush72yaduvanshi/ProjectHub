# 👥 Organization Structure & RBAC Architecture

> Complete technical guide to Roles, Permissions, Departments, Teams, Reporting Hierarchies, and Employee Reassignments in ProjectHub.

---

## 📋 Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Role Hierarchy & Organizational Structure](#role-hierarchy--organizational-structure)
3. [Domain Models & Schema](#domain-models--schema)
   - [Role & UserRole](#1-role--userrole-models)
   - [Permission & RolePermission](#2-permission--rolepermission-models)
   - [Department](#3-department-model)
   - [Team & TeamMember](#4-team--teammember-models)
   - [User Hierarchy & UserReassignment](#5-user-hierarchy--userreassignment-models)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Seed Enterprise Default Roles & Permissions](#example-1-seed-enterprise-default-roles--permissions)
   - [Example 2: RBAC Authorization Middleware (Fastify)](#example-2-rbac-authorization-middleware-fastify)
   - [Example 3: Create Department & Team with Team Lead](#example-3-create-department--team-with-team-lead)
   - [Example 4: Recursive Reporting Hierarchy Query (Manager ➡️ TL ➡️ Devs)](#example-4-recursive-reporting-hierarchy-query-manager-️-tl-️-devs)
   - [Example 5: Employee Manager & Team Reassignment with Audit](#example-5-employee-manager--team-reassignment-with-audit)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🏗️ Architecture Overview

ProjectHub uses a **hybrid Role-Based Access Control (RBAC)** + **Reporting Tree** structure:
- **Global Roles**: Scoped per company (`Role` with unique `[companyId, slug]`), allowing custom enterprise role definitions.
- **Granular Permissions**: Action-based (`module:action`, e.g. `DOCUMENT:APPROVE`, `PROJECT:CREATE`).
- **Department & Teams**: Logical groupings of users under departmental heads and team leads.
- **Reporting Hierarchy**: Built into `User.managerId` (self-referencing), enabling supervisor approval chains and escalation flows.

```mermaid
flowchart TD
    subgraph Org Tree
        Owner[Company Owner / Admin] --> Mgr[Manager]
        Mgr --> TL[Team Lead]
        TL --> Heads[Functional Heads]
        Heads --> BDE[BDE / Lead Intake]
        Heads --> ACC[Accounts / Quotations]
        Heads --> DH[Dev Head / Tech Study]
        Heads --> DSH[Design Head / Reviews]
        DH --> FED[Frontend Dev]
        DH --> BED[Backend Dev]
        DH --> QA[QA / Tester]
        DSH --> DES[UI/UX Designer]
        BED --> JDEV[Junior Developer]
    end

    subgraph RBAC Matrix
        User[User] -->|Belongs to| UserRole[UserRole]
        UserRole --> Role[Role]
        Role --> RolePerm[RolePermission]
        RolePerm --> Perm[Permission]
    end
```

---

## 🏛️ Domain Models & Schema

### 1. Role & UserRole Models

**Purpose:** Defines roles within a tenant company and maps them to employees.

```prisma
model Role {
  id          String   @id @default(uuid()) @db.Uuid
  companyId   String   @db.Uuid
  name        String
  slug        String   // "owner", "manager", "team-lead", "dev-head", "developer"
  description String?
  isSystem    Boolean  @default(false)
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  company            Company             @relation(fields: [companyId], references: [id])
  users              UserRole[]
  permissions        RolePermission[]
  sectionPermissions SectionPermission[]

  @@unique([companyId, slug])
  @@index([companyId])
  @@map("roles")
}

model UserRole {
  userId     String   @db.Uuid
  companyId  String   @db.Uuid
  roleId     String   @db.Uuid
  assignedAt DateTime @default(now())

  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  role       Role     @relation(fields: [roleId], references: [id], onDelete: Cascade)
  company    Company  @relation(fields: [companyId], references: [id], onDelete: Cascade)

  @@id([userId, roleId])
  @@index([roleId])
  @@index([companyId])
  @@map("user_roles")
}
```

---

### 2. Permission & RolePermission Models

**Purpose:** Master catalog of granular permissions assigned to roles.

```prisma
model Permission {
  id          String   @id @default(uuid()) @db.Uuid
  code        String   @unique // e.g. "PROJECT:CREATE", "SECTION:PUBLISH"
  module      String   // "PROJECT", "DOCUMENT", "BILLING", "QA"
  action      String   // "CREATE", "VIEW", "EDIT", "DELETE", "APPROVE"
  description String?
  createdAt   DateTime @default(now())

  roles            RolePermission[]
  projectOverrides ProjectMemberPermission[]

  @@index([module])
  @@map("permissions")
}

model RolePermission {
  roleId       String   @db.Uuid
  permissionId String   @db.Uuid

  role         Role       @relation(fields: [roleId], references: [id], onDelete: Cascade)
  permission   Permission @relation(fields: [permissionId], references: [id], onDelete: Cascade)

  @@id([roleId, permissionId])
  @@index([permissionId])
  @@map("role_permissions")
}
```

---

### 3. Department Model

**Purpose:** Top-level business units within a company (e.g., Engineering, Design, Sales, Accounts).

```prisma
model Department {
  id          String    @id @default(uuid()) @db.Uuid
  companyId   String    @db.Uuid
  name        String
  code        String?   // "ENG", "DESIGN", "SALES"
  description String?
  headUserId  String?   @db.Uuid
  isActive    Boolean   @default(true)
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  deletedAt   DateTime?

  company     Company   @relation(fields: [companyId], references: [id])
  head        User?     @relation("DepartmentHead", fields: [headUserId], references: [id])
  teams       Team[]

  @@unique([companyId, name])
  @@unique([companyId, code])
  @@index([companyId])
  @@index([headUserId])
  @@map("departments")
}
```

---

### 4. Team & TeamMember Models

**Purpose:** Sub-units under departments led by Team Leads with assigned employee members.

```prisma
model Team {
  id           String       @id @default(uuid()) @db.Uuid
  companyId    String       @db.Uuid
  departmentId String       @db.Uuid
  name         String
  code         String?
  description  String?
  teamLeadId   String?      @db.Uuid
  isActive     Boolean      @default(true)
  createdAt    DateTime     @default(now())
  updatedAt    DateTime     @updatedAt
  deletedAt    DateTime?

  company      Company      @relation(fields: [companyId], references: [id])
  department   Department   @relation(fields: [departmentId], references: [id])
  teamLead     User?        @relation("TeamLead", fields: [teamLeadId], references: [id])
  members      TeamMember[]

  @@unique([companyId, name])
  @@unique([companyId, code])
  @@index([companyId])
  @@index([departmentId])
  @@index([teamLeadId])
  @@map("teams")
}

model TeamMember {
  teamId    String    @db.Uuid
  companyId String    @db.Uuid
  userId    String    @db.Uuid
  joinedAt  DateTime  @default(now())
  leftAt    DateTime?
  isActive  Boolean   @default(true)

  team      Team      @relation(fields: [teamId], references: [id], onDelete: Cascade)
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  company   Company   @relation(fields: [companyId], references: [id], onDelete: Cascade)

  @@id([teamId, userId])
  @@index([userId])
  @@index([companyId])
  @@map("team_members")
}
```

---

### 5. User Hierarchy & UserReassignment Models

**Purpose:** Direct manager-to-report relationships and historical logging of departmental or supervisor reassignments.

```prisma
// In model User:
// managerId   String?  @db.Uuid
// manager     User?    @relation("UserHierarchy", fields: [managerId], references: [id])
// subordinates User[] @relation("UserHierarchy")

model UserReassignment {
  id           String   @id @default(uuid()) @db.Uuid
  companyId    String   @db.Uuid
  userId       String   @db.Uuid
  oldManagerId String?  @db.Uuid
  newManagerId String?  @db.Uuid
  oldTeamId    String?  @db.Uuid
  newTeamId    String?  @db.Uuid
  reason       String?
  changedById  String   @db.Uuid
  createdAt    DateTime @default(now())

  company      Company  @relation(fields: [companyId], references: [id])
  user         User     @relation("ReassignmentUser", fields: [userId], references: [id])
  changedBy    User     @relation("ReassignmentActor", fields: [changedById], references: [id])

  @@index([companyId])
  @@index([userId, createdAt])
  @@index([changedById])
  @@map("user_reassignments")
}
```

---

## 💻 Backend Implementation Examples

### Example 1: Seed Enterprise Default Roles & Permissions

```javascript
// src/services/organization/seedRoles.service.js
import { prisma } from '../../config/prisma.js';

export async function seedCompanyRolesAndPermissions(companyId) {
  return await prisma.$transaction(async (tx) => {
    // 1. Ensure master permissions exist
    const permissionsData = [
      { code: 'PROJECT:CREATE', module: 'PROJECT', action: 'CREATE', description: 'Create new projects' },
      { code: 'PROJECT:STAGE_UPDATE', module: 'PROJECT', action: 'EDIT', description: 'Change project lifecycle stage' },
      { code: 'DOCUMENT:WRITE', module: 'DOCUMENT', action: 'EDIT', description: 'Edit document sections' },
      { code: 'DOCUMENT:APPROVE', module: 'DOCUMENT', action: 'APPROVE', description: 'Approve and publish sections' },
      { code: 'DESIGN:ASSIGN', module: 'DESIGN', action: 'EDIT', description: 'Assign design screens to designers' },
      { code: 'POC:PUBLISH', module: 'POC', action: 'APPROVE', description: 'Publish read-only customer POC' }
    ];

    for (const perm of permissionsData) {
      await tx.permission.upsert({
        where: { code: perm.code },
        update: {},
        create: perm
      });
    }

    // 2. Define System Roles
    const systemRoles = [
      {
        name: 'Company Owner',
        slug: 'owner',
        isSystem: true,
        permissions: permissionsData.map(p => p.code)
      },
      {
        name: 'Project Manager',
        slug: 'manager',
        isSystem: true,
        permissions: ['PROJECT:CREATE', 'PROJECT:STAGE_UPDATE', 'POC:PUBLISH']
      },
      {
        name: 'Team Lead',
        slug: 'team-lead',
        isSystem: true,
        permissions: ['PROJECT:STAGE_UPDATE', 'DOCUMENT:WRITE', 'DOCUMENT:APPROVE']
      },
      {
        name: 'Developer',
        slug: 'developer',
        isSystem: true,
        permissions: ['DOCUMENT:WRITE']
      }
    ];

    for (const roleDef of systemRoles) {
      const role = await tx.role.upsert({
        where: {
          companyId_slug: { companyId, slug: roleDef.slug }
        },
        update: {},
        create: {
          companyId,
          name: roleDef.name,
          slug: roleDef.slug,
          isSystem: roleDef.isSystem
        }
      });

      // Link permissions
      const perms = await tx.permission.findMany({
        where: { code: { in: roleDef.permissions } }
      });

      for (const p of perms) {
        await tx.rolePermission.upsert({
          where: {
            roleId_permissionId: { roleId: role.id, permissionId: p.id }
          },
          update: {},
          create: { roleId: role.id, permissionId: p.id }
        });
      }
    }
  });
}
```

---

### Example 2: RBAC Authorization Middleware (Fastify)

```javascript
// src/middleware/authorize.js
import { prisma } from '../config/prisma.js';

export function authorize(requiredPermission) {
  return async (request, reply) => {
    const userId = request.user.id;
    const companyId = request.user.companyId;

    // Check if user has role containing required permission
    const hasPermission = await prisma.userRole.findFirst({
      where: {
        userId,
        companyId,
        role: {
          isActive: true,
          permissions: {
            some: {
              permission: { code: requiredPermission }
            }
          }
        }
      }
    });

    if (!hasPermission) {
      return reply.status(403).send({
        success: false,
        code: 'FORBIDDEN',
        message: `You lack the required permission: ${requiredPermission}`
      });
    }
  };
}
```

---

### Example 3: Create Department & Team with Team Lead

```javascript
// src/services/organization/team.service.js
import { prisma } from '../../config/prisma.js';

export async function createDepartmentWithTeam({ companyId, departmentName, deptCode, teamName, teamLeadId }) {
  return await prisma.$transaction(async (tx) => {
    // 1. Create or Find Department
    const department = await tx.department.create({
      data: {
        companyId,
        name: departmentName,
        code: deptCode
      }
    });

    // 2. Create Team under Department
    const team = await tx.team.create({
      data: {
        companyId,
        departmentId: department.id,
        name: teamName,
        teamLeadId
      }
    });

    // 3. Add Team Lead to Team Members
    if (teamLeadId) {
      await tx.teamMember.create({
        data: {
          teamId: team.id,
          companyId,
          userId: teamLeadId,
          joinedAt: new Date()
        }
      });
    }

    return { department, team };
  });
}
```

---

### Example 4: Recursive Reporting Hierarchy Query (Manager ➡️ TL ➡️ Devs)

```javascript
// src/services/organization/hierarchy.service.js
import { prisma } from '../../config/prisma.js';

export async function getManagerReportingTree(managerUserId) {
  return await prisma.user.findUnique({
    where: { id: managerUserId },
    select: {
      id: true,
      name: true,
      email: true,
      memberships: {
        select: { role: { select: { name: true, slug: true } } }
      },
      subordinates: {
        where: { deletedAt: null, status: 'ACTIVE' },
        select: {
          id: true,
          name: true,
          email: true,
          memberships: {
            select: { role: { select: { name: true, slug: true } } }
          },
          subordinates: {
            where: { deletedAt: null, status: 'ACTIVE' },
            select: {
              id: true,
              name: true,
              email: true,
              memberships: {
                select: { role: { select: { name: true, slug: true } } }
              }
            }
          }
        }
      }
    }
  });
}
```

---

### Example 5: Employee Manager & Team Reassignment with Audit

```javascript
// src/services/organization/reassignment.service.js
import { prisma } from '../../config/prisma.js';

export async function reassignEmployee({
  companyId,
  employeeId,
  newManagerId,
  newTeamId,
  reason,
  actorUserId
}) {
  return await prisma.$transaction(async (tx) => {
    const employee = await tx.user.findUniqueOrThrow({
      where: { id: employeeId },
      include: { teamMemberships: { where: { isActive: true } } }
    });

    const oldManagerId = employee.managerId;
    const oldTeamId = employee.teamMemberships[0]?.teamId || null;

    // 1. Update User Manager
    await tx.user.update({
      where: { id: employeeId },
      data: { managerId: newManagerId }
    });

    // 2. Transfer Team
    if (newTeamId && newTeamId !== oldTeamId) {
      if (oldTeamId) {
        await tx.teamMember.updateMany({
          where: { userId: employeeId, teamId: oldTeamId },
          data: { isActive: false, leftAt: new Date() }
        });
      }

      await tx.teamMember.upsert({
        where: { teamId_userId: { teamId: newTeamId, userId: employeeId } },
        update: { isActive: true, leftAt: null },
        create: {
          companyId,
          teamId: newTeamId,
          userId: employeeId,
          joinedAt: new Date(),
          isActive: true
        }
      });
    }

    // 3. Record Audit in user_reassignments
    const reassignment = await tx.userReassignment.create({
      data: {
        companyId,
        userId: employeeId,
        oldManagerId,
        newManagerId,
        oldTeamId,
        newTeamId,
        reason,
        changedById: actorUserId
      }
    });

    return reassignment;
  });
}
```

---

## 📡 Frontend Integration Contract

### GET `/api/v1/organization/hierarchy`
**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "e9b8b600-4d3b-4659-b3a1-111111111111",
    "name": "Sarah Connor",
    "role": "Manager",
    "reports": [
      {
        "id": "a1b2c3d4-1111-2222-3333-444444444444",
        "name": "Alex DevHead",
        "role": "Team Lead",
        "reports": [
          {
            "id": "f5e4d3c2-5555-6666-7777-888888888888",
            "name": "John Doe",
            "role": "Backend Developer"
          },
          {
            "id": "99aa88bb-7777-8888-9999-000000000000",
            "name": "Jane Smith",
            "role": "Frontend Developer"
          }
        ]
      }
    ]
  }
}
```
