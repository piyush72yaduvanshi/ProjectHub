# 📚 ProjectHub Database Architecture Documentation

> **Complete guide to understanding and implementing ProjectHub's database schema**

## 🎯 Overview

ProjectHub is a **multi-tenant SaaS platform** for project documentation, collaboration, and lifecycle management. This documentation covers all 102 models, their relationships, and practical usage patterns.

> 📘 **Master Architecture & PRD Blueprint:** For the complete 75-section functional, architectural, screen-by-screen, and RBAC blueprint, see **[SYSTEM_DESIGN_AND_PRD.md](../SYSTEM_DESIGN_AND_PRD.md)**.

---

## 📖 Documentation Structure

### 🏗️ Core Modules

1. **[Platform & Multi-tenancy](./01-platform-and-tenancy.md)**
   - Platform Admin Management
   - Company/Tenant Management
   - User Management & Hierarchy
   - Authentication & Security

2. **[Subscription & Billing](./02-subscription-billing.md)**
   - Plans & Features
   - Subscriptions & Lifecycle
   - Invoicing & Payments
   - Usage Tracking

3. **[Organization Structure](./03-organization.md)**
   - Roles & Permissions
   - Departments & Teams
   - User Assignments

4. **[Client & Lead Management](./04-clients-leads.md)**
   - Client Management
   - Lead Tracking
   - Quotations

5. **[Project Management](./05-project-management.md)**
   - Project Lifecycle
   - Project Members & Assignments
   - Project Stages & SLAs
   - Project Events & Audit

6. **[Document Management](./06-document-management.md)**
   - Project Documents
   - Document Versions
   - Section Management
   - Section Workflows

7. **[Design Management](./07-design-management.md)**
   - Design Lifecycle
   - Design Assignments
   - Design Feedback
   - Design Versions

8. **[Task & Workflow](./08-tasks-workflows.md)**
   - Task Management
   - Task Hierarchy
   - Staging Items
   - Queries & Conflicts

9. **[Quality Assurance](./09-qa-testing.md)**
   - Test Cases & Test Runs
   - Test Execution
   - Defect Management
   - QA Signoffs

10. **[API Management](./10-api-management.md)**
    - API Collections
    - API Endpoints & Parameters
    - API Testing
    - Postman Integration

11. **[Communication](./11-communication.md)**
    - Project Chat
    - Notifications
    - Delivery Channels

12. **[POC & Handbook](./12-poc-handbook.md)**
    - POC Management
    - POC Versioning & Approval
    - Handbook Generation
    - Handbook Export

13. **[AI & Intelligence](./13-ai-features.md)**
    - AI Request Tracking
    - Rate Limiting
    - Token Management

14. **[File Management](./14-file-management.md)**
    - File Assets
    - File Versions
    - Storage Strategy

---

## 🎨 Visual Guides

### Entity Relationship Diagrams
- [Complete ERD Overview](./diagrams/complete-erd.md)
- [Core Domain ERD](./diagrams/core-domain.md)
- [Project Lifecycle ERD](./diagrams/project-lifecycle.md)
- [Document Workflow ERD](./diagrams/document-workflow.md)

### Flow Diagrams
- [User Onboarding Flow](./flows/user-onboarding.md)
- [Project Creation Flow](./flows/project-creation.md)
- [Document Approval Flow](./flows/document-approval.md)
- [QA Testing Flow](./flows/qa-testing.md)

---

## 🚀 Quick Start Examples

### Example 1: Create a Company with First User
```javascript
// 1. Create Company
const company = await prisma.company.create({
  data: {
    name: "Acme Corp",
    slug: "acme-corp",
    email: "contact@acme.com",
    phone: "1234567890",
    status: "ACTIVE",
    onboardingCompleted: false,
    users: {
      create: {
        name: "John Doe",
        email: "john@acme.com",
        passwordHash: hashedPassword,
        status: "ACTIVE",
        scope: "TENANT"
      }
    }
  },
  include: { users: true }
});
```

### Example 2: Create a Project with Document
```javascript
const project = await prisma.project.create({
  data: {
    companyId: company.id,
    name: "Website Redesign",
    code: "WEB-001",
    stage: "INTAKE",
    status: "ACTIVE",
    visibility: "COMPANY",
    ownerId: user.id,
    createdById: user.id,
    documents: {
      create: {
        companyId: company.id,
        title: "Requirements Document",
        status: "DRAFT",
        createdById: user.id
      }
    }
  },
  include: { documents: true }
});
```

### Example 3: Complete QA Flow
```javascript
// 1. Create Test Case
const testCase = await prisma.testCase.create({
  data: {
    companyId: company.id,
    projectId: project.id,
    testCaseKey: "TC-001",
    title: "Login Flow Test",
    priority: "HIGH",
    testSteps: { steps: ["Open app", "Enter credentials", "Click login"] },
    createdById: qaUser.id
  }
});

// 2. Create Test Run
const testRun = await prisma.testRun.create({
  data: {
    companyId: company.id,
    projectId: project.id,
    name: "Sprint 1 Testing",
    status: "RUNNING",
    createdById: qaUser.id
  }
});

// 3. Execute Test
const execution = await prisma.testExecution.create({
  data: {
    companyId: company.id,
    testRunId: testRun.id,
    testCaseId: testCase.id,
    executedById: qaUser.id,
    result: "PASS"
  }
});
```

---

## 📊 Key Statistics

- **Total Models:** 102
- **Total Enums:** 72
- **Multi-tenant Support:** ✅ Full isolation via `companyId`
- **Audit Trail:** ✅ Complete platform + tenant level
- **Soft Deletes:** ✅ On key entities
- **Versioning:** ✅ Documents, Designs, Files, POC, Handbooks

---

## 🔑 Key Concepts

### Multi-Tenancy
Every tenant-scoped model has `companyId` for data isolation. Platform-level models (like `PlatformAdmin`) don't have this field.

### Hierarchical Relationships
- **User Hierarchy:** Users can report to managers (`managerId`)
- **Task Hierarchy:** Tasks can have sub-tasks (`parentTaskId`)
- **Organization:** Department → Team → Team Members

### Versioning Strategy
Major entities support versioning:
- **Documents:** `DocumentVersion` → `DocumentSectionVersion`
- **Designs:** `DesignVersion`
- **Files:** `FileVersion`
- **POC:** `PocVersion`
- **Handbooks:** `HandbookVersion`

### Status Workflows
Most entities follow status-based workflows:
- **Projects:** INTAKE → QUOTATION → STUDY → ... → DELIVERED
- **Documents:** DRAFT → IN_REVIEW → PUBLISHED
- **Tasks:** TODO → IN_PROGRESS → COMPLETED
- **Tests:** PLANNED → RUNNING → COMPLETED

---

## 🎓 Learning Path

**For Backend Developers:**
1. Start with [Platform & Multi-tenancy](./01-platform-and-tenancy.md)
2. Understand [Organization Structure](./03-organization.md)
3. Deep-dive into [Project Management](./05-project-management.md)
4. Master [Document Management](./06-document-management.md)

**For Frontend Developers:**
1. Review [User Management](./01-platform-and-tenancy.md#user-management)
2. Study [Project Lifecycle](./05-project-management.md)
3. Explore [Communication](./11-communication.md)
4. Check [Flow Diagrams](./flows/)

**For QA Engineers:**
1. Begin with [Quality Assurance](./09-qa-testing.md)
2. Learn [API Management](./10-api-management.md)
3. Review [Testing Flows](./flows/qa-testing.md)

---

## 🛠️ Tools & Utilities

### Prisma Client Usage
```javascript
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  log: ['query', 'info', 'warn', 'error'],
});
```

### Common Queries
See [Common Queries Guide](./common-queries.md) for frequently used patterns.

### Migration Strategy
See [Migration Guide](./migration-guide.md) for schema evolution best practices.

---

## 📞 Support

For questions or clarifications:
- Review the specific module documentation
- Check the flow diagrams
- Refer to practical examples in each section

---

**Last Updated:** January 2026  
**Schema Version:** 1.0.0  
**Total Models:** 102
