# 👥 Phase 3: RBAC & Org Hierarchy Developer Guide

> **8-Factor Policy Matrix, Roles & Permissions, Org Chart Trees, Department Structures, and Employee Reassignments.**

---

## 1. Objectives & Scope

Phase 3 implements the enterprise authorization engine:
- Multi-dimensional RBAC: Action-based permissions (`module:action`, e.g. `PROJECT:CREATE`, `SECTION:PUBLISH`).
- Self-referencing reporting tree: `User.managerId` creating the hierarchy (Owner ➡️ Manager ➡️ Team Lead ➡️ Devs).
- Department & Team management: Grouping developers under departmental heads and team leads.
- Employee reassignment workflow: Transferring employees across managers or teams with full audit trail in `user_reassignments`.

---

## 2. The 8-Factor Policy Matrix

In ProjectHub, checking `user.role === 'DEVELOPER'` is **never enough**. Developers must implement the 8-Factor check:

```mermaid
flowchart TD
    Req[Incoming Action Request] --> F1[1. Role Check: Developer]
    F1 --> F2[2. Tenant Match: request.companyId == resource.companyId]
    F2 --> F3[3. Project Membership: User is active in project_members]
    F3 --> F4[4. Hierarchy Lineage: Target user is in actor's reporting branch]
    F4 --> F5[5. Explicit Project Overrides: project_member_permissions ALLOW / DENY]
    F5 --> F6[6. Section Ownership: Is the user the assigned author?]
    F6 --> F7[7. Action Type: READ, UPDATE, SUBMIT, APPROVE, PUBLISH]
    F7 --> F8[8. Resource State: Is section DRAFT or LOCKED?]
    
    F8 --> Decision{All Factors Satisfied?}
    Decision -- Yes --> Allow[HTTP 200 / Execute Action]
    Decision -- No --> Deny[HTTP 403 Forbidden]
```

---

## 3. Fastify Multi-Factor RBAC Pre-Handler

```javascript
// src/middleware/authorize.js
import { prisma } from '../config/prisma.js';

export function authorize(requiredPermission) {
  return async (request, reply) => {
    const { id: userId, companyId } = request.user;

    // Check if user's assigned role includes the required permission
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
      return reply.code(403).send({
        success: false,
        code: 'FORBIDDEN',
        message: `You lack the required permission: ${requiredPermission}`
      });
    }
  };
}
```

---

## 4. Org Chart Reporting Tree Service

The Employee Hierarchy Tree endpoint powers the visual D3/Org-Chart UI:

```javascript
// src/services/organization/orgTree.service.js
import { prisma } from '../../config/prisma.js';

export async function getCompanyOrgTree(companyId, actorUser) {
  // If Owner or Admin, return from root (users with managerId: null)
  const isOwner = actorUser.scope === 'PLATFORM' || actorUser.role === 'owner';

  const rootUsers = await prisma.user.findMany({
    where: {
      companyId,
      deletedAt: null,
      managerId: isOwner ? null : actorUser.id
    },
    include: {
      memberships: { include: { role: true } },
      subordinates: {
        where: { deletedAt: null },
        include: {
          memberships: { include: { role: true } },
          subordinates: {
            where: { deletedAt: null },
            include: { memberships: { include: { role: true } } }
          }
        }
      }
    }
  });

  return rootUsers;
}
```

---

## 5. Employee Reassignment Service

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
      where: { id: employeeId, companyId }
    });

    const oldManagerId = employee.managerId;

    // 1. Update user managerId
    await tx.user.update({
      where: { id: employeeId },
      data: { managerId: newManagerId }
    });

    // 2. Update Team Membership if changed
    if (newTeamId) {
      await tx.teamMember.updateMany({
        where: { userId: employeeId, companyId },
        data: { isActive: false, leftAt: new Date() }
      });

      await tx.teamMember.create({
        data: {
          companyId,
          teamId: newTeamId,
          userId: employeeId,
          joinedAt: new Date(),
          isActive: true
        }
      });
    }

    // 3. Log Reassignment Audit Record
    const auditRecord = await tx.userReassignment.create({
      data: {
        companyId,
        userId: employeeId,
        oldManagerId,
        newManagerId,
        oldTeamId: null,
        newTeamId,
        reason,
        changedById: actorUserId
      }
    });

    return auditRecord;
  });
}
```
