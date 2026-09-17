# 📊 Phase 12: Realtime, Notifications & Dashboards Developer Guide

> **WebSockets Project Chat Rooms, Multi-Channel Notification Pipeline, and Role-Based Dashboard Aggregations (Owner / Manager / TL / Dev).**

---

## 1. Objectives & Scope

Phase 12 delivers the operational monitoring and real-time collaboration layer:
- WebSockets communication: Authorized project rooms for real-time project chat and stage progression broadcasts.
- Multi-channel notification engine: Fan-out alerts for stage shifts, query aging, conflict flags, edit requests, and SLA breaches.
- Role-specific dashboard aggregations: Tailored KPI payloads for Owner, Manager, Team Lead, and Employee.

---

## 2. Real-time & Notification Architecture

```mermaid
flowchart TD
    Event["Domain Event: Stage Moved / Conflict Raised"] --> Bus["Event Dispatcher"]
    
    Bus --> WS["WebSocket Gateway"]
    WS --> Room["Project Room: project_id"]
    Room --> Users["Connected Frontend Clients"]

    Bus --> Queue["BullMQ Notification Queue"]
    Queue --> InAppWorker["In-App Notification Worker"]
    Queue --> EmailWorker["Email Dispatch Worker"]
    
    InAppWorker --> DB[("PostgreSQL notifications table")]
    EmailWorker --> SMTP["SMTP / Amazon SES"]
```

---

## 3. Role-Based Dashboard Aggregation Services

### Owner Dashboard Aggregator
```javascript
// src/services/dashboard/ownerDashboard.service.js
import { prisma } from '../../config/prisma.js';

export async function getOwnerDashboardSummary(companyId) {
  const [
    totalProjects,
    projectsByStage,
    activeBlockers,
    pendingApprovals,
    teamCount
  ] = await Promise.all([
    prisma.project.count({ where: { companyId, deletedAt: null } }),
    prisma.project.groupBy({
      by: ['stage'],
      where: { companyId, deletedAt: null },
      _count: { id: true }
    }),
    prisma.conflict.count({
      where: { companyId, status: { in: ['OPEN', 'INVESTIGATING'] } }
    }),
    prisma.editRequest.count({
      where: { companyId, status: 'PENDING' }
    }),
    prisma.user.count({ where: { companyId, deletedAt: null } })
  ]);

  return {
    totalProjects,
    projectsByStage,
    activeBlockers,
    pendingApprovals,
    teamCount
  };
}
```

### Employee Dashboard Aggregator
```javascript
// src/services/dashboard/employeeDashboard.service.js
import { prisma } from '../../config/prisma.js';

export async function getEmployeeDashboardSummary(userId, companyId) {
  const [myTasks, myQueries, myProjects] = await Promise.all([
    prisma.task.findMany({
      where: {
        companyId,
        assignedToId: userId,
        status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] }
      },
      take: 10,
      orderBy: { dueDate: 'asc' }
    }),
    prisma.query.findMany({
      where: {
        companyId,
        assignedToId: userId,
        status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS'] }
      },
      take: 10
    }),
    prisma.projectMember.findMany({
      where: { userId, companyId, isActive: true },
      include: {
        project: {
          select: { id: true, name: true, code: true, stage: true, status: true }
        }
      }
    })
  ]);

  return {
    assignedTasksCount: myTasks.length,
    activeQueriesCount: myQueries.length,
    tasks: myTasks,
    queries: myQueries,
    projects: myProjects.map(m => m.project)
  };
}
```

---

## 4. Multi-Channel Notification Dispatch Service

```javascript
// src/services/notification/dispatch.service.js
import { prisma } from '../../config/prisma.js';

export async function dispatchNotification({
  companyId,
  recipientId,
  type,
  title,
  message,
  deepLink,
  channels = ['IN_APP', 'EMAIL']
}) {
  return await prisma.notification.create({
    data: {
      companyId,
      recipientId,
      type,
      title,
      message,
      deepLink,
      deliveries: {
        create: channels.map(channel => ({
          companyId,
          channel,
          status: channel === 'IN_APP' ? 'DELIVERED' : 'PENDING'
        }))
      }
    },
    include: { deliveries: true }
  });
}
```
