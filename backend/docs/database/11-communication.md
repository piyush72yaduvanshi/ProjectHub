# 💬 Communication & Notification Architecture

> Technical guide to Real-time Project Chat, Threads, File Attachments, In-App Notifications, and Multi-channel Delivery (Email/Slack) in ProjectHub.

---

## 📋 Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Domain Models & Schema](#domain-models--schema)
   - [ProjectChat](#1-projectchat-model)
   - [ChatMessage & ChatMessageAttachment](#2-chatmessage--chatmessageattachment-models)
   - [Notification](#3-notification-model)
   - [NotificationDelivery](#4-notificationdelivery-model)
3. [Notification & Chat Lifecycle](#notification--chat-lifecycle)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Send Message with Thread Reply & File Attachment](#example-1-send-message-with-thread-reply--file-attachment)
   - [Example 2: Fan-out Project Notifications to Team Members](#example-2-fan-out-project-notifications-to-team-members)
   - [Example 3: Multi-Channel Delivery Worker (In-App + Email Dispatch)](#example-3-multi-channel-delivery-worker-in-app--email-dispatch)
   - [Example 4: Mark Notifications as Read & Real-time Badge Counts](#example-4-mark-notifications-as-read--real-time-badge-counts)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🏗️ Architecture Overview

Communication in ProjectHub is unified across two distinct channels:
1. **Real-time Project Chat**: Dedicated communication rooms (`ProjectChat`) per project supporting threaded conversations (`replyToId`), system event alerts, code snippets, and attachments (`ChatMessageAttachment`).
2. **Event-driven Notifications**: User-specific alerts (`Notification`) fanned out via delivery records (`NotificationDelivery`) across multiple channels (`IN_APP`, `EMAIL`, `SLACK`, `WEBHOOK`).

```mermaid
flowchart TD
    Actor[User Action: Document Approved] -->|Triggers| Event[Project Event]
    Event -->|Posts to| Chat[ChatMessage in ProjectChat]
    Event -->|Dispatches| Notif[Notification Queue]
    Notif -->|Generates| InApp[In-App Delivery]
    Notif -->|Generates| Email[Email Delivery via SMTP]
```

---

## 🏛️ Domain Models & Schema

### 1. ProjectChat Model

**Purpose:** Dedicated chat channel created automatically for each project.

```prisma
model ProjectChat {
  id        String   @id @default(uuid()) @db.Uuid
  companyId String   @db.Uuid
  projectId String   @unique @db.Uuid
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  company   Company       @relation(fields: [companyId], references: [id])
  project   Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  messages  ChatMessage[]

  @@index([companyId])
  @@map("project_chats")
}
```

---

### 2. ChatMessage & ChatMessageAttachment Models

**Purpose:** Chronological conversation stream supporting parent-child reply threads and media assets.

```prisma
model ChatMessage {
  id          String                  @id @default(uuid()) @db.Uuid
  companyId   String                  @db.Uuid
  chatId      String                  @db.Uuid
  senderId    String                  @db.Uuid
  type        ChatMessageType         @default(TEXT)
  message     String?
  replyToId   String?                 @db.Uuid
  editedAt    DateTime?
  deletedAt   DateTime?
  createdAt   DateTime                @default(now())
  updatedAt   DateTime                @updatedAt

  company     Company                 @relation(fields: [companyId], references: [id])
  chat        ProjectChat             @relation(fields: [chatId], references: [id], onDelete: Cascade)
  sender      User                    @relation("ChatMessageSender", fields: [senderId], references: [id])
  replyTo     ChatMessage?            @relation("ChatReplies", fields: [replyToId], references: [id], onDelete: SetNull)
  replies     ChatMessage[]           @relation("ChatReplies")
  attachments ChatMessageAttachment[]

  @@index([chatId, createdAt])
  @@index([senderId])
  @@map("chat_messages")
}

model ChatMessageAttachment {
  id        String      @id @default(uuid()) @db.Uuid
  companyId String      @db.Uuid
  messageId String      @db.Uuid
  fileId    String      @db.Uuid
  createdAt DateTime    @default(now())

  company   Company     @relation(fields: [companyId], references: [id])
  message   ChatMessage @relation(fields: [messageId], references: [id], onDelete: Cascade)
  file      FileAsset   @relation(fields: [fileId], references: [id], onDelete: Cascade)

  @@unique([messageId, fileId])
  @@map("chat_message_attachments")
}

enum ChatMessageType {
  TEXT
  FILE
  IMAGE
  CODE
  SYSTEM
}
```

---

### 3. Notification Model

**Purpose:** User-specific alert entity with deep links to affected modules.

```prisma
model Notification {
  id          String                 @id @default(uuid()) @db.Uuid
  companyId   String                 @db.Uuid
  recipientId String                 @db.Uuid
  type        String                 // "DOCUMENT_PUBLISHED", "TASK_ASSIGNED", "SLA_BREACH"
  priority    NotificationPriority   @default(NORMAL)
  title       String
  message     String
  entityType  String?                // "Project", "DocumentSection", "Defect"
  entityId    String?
  deepLink    String?                // "/projects/123/sections/456"
  readAt      DateTime?
  createdAt   DateTime               @default(now())

  company     Company                @relation(fields: [companyId], references: [id])
  recipient   User                   @relation("UserNotifications", fields: [recipientId], references: [id], onDelete: Cascade)
  deliveries  NotificationDelivery[]

  @@index([recipientId, readAt])
  @@index([recipientId, createdAt])
  @@map("notifications")
}

enum NotificationPriority {
  LOW
  NORMAL
  HIGH
  URGENT
}
```

---

### 4. NotificationDelivery Model

**Purpose:** Individual delivery tracking across various communication mediums.

```prisma
model NotificationDelivery {
  id             String              @id @default(uuid()) @db.Uuid
  companyId      String              @db.Uuid
  notificationId String              @db.Uuid
  channel        NotificationChannel
  status         DeliveryStatus      @default(PENDING)
  attemptCount   Int                 @default(0)
  lastAttemptAt  DateTime?
  sentAt         DateTime?
  errorMessage   String?
  createdAt      DateTime            @default(now())
  updatedAt      DateTime            @updatedAt

  company        Company             @relation(fields: [companyId], references: [id])
  notification   Notification        @relation(fields: [notificationId], references: [id], onDelete: Cascade)

  @@index([notificationId])
  @@index([status])
  @@map("notification_deliveries")
}

enum NotificationChannel {
  IN_APP
  EMAIL
  SLACK
  WEBHOOK
}

enum DeliveryStatus {
  PENDING
  SENT
  FAILED
  DELIVERED
}
```

---

## 💻 Backend Implementation Examples

### Example 1: Send Message with Thread Reply & File Attachment

```javascript
// src/services/chat/chat.service.js
import { prisma } from '../../config/prisma.js';

export async function sendChatMessage({
  companyId,
  chatId,
  senderUserId,
  message,
  type = 'TEXT',
  replyToId = null,
  attachmentFileId = null
}) {
  return await prisma.$transaction(async (tx) => {
    const chatMsg = await tx.chatMessage.create({
      data: {
        companyId,
        chatId,
        senderId: senderUserId,
        type,
        message,
        replyToId,
        attachments: attachmentFileId ? {
          create: {
            companyId,
            fileId: attachmentFileId
          }
        } : undefined
      },
      include: {
        sender: { select: { id: true, name: true, avatarUrl: true } },
        attachments: { include: { file: true } }
      }
    });

    return chatMsg;
  });
}
```

---

### Example 2: Fan-out Project Notifications to Team Members

```javascript
// src/services/notification/fanout.service.js
import { prisma } from '../../config/prisma.js';

export async function broadcastProjectNotification({
  companyId,
  projectId,
  type,
  priority = 'NORMAL',
  title,
  message,
  entityType,
  entityId,
  deepLink,
  excludeUserId = null
}) {
  // 1. Get all active project members
  const members = await prisma.projectMember.findMany({
    where: {
      projectId,
      isActive: true,
      userId: excludeUserId ? { not: excludeUserId } : undefined
    },
    select: { userId: true }
  });

  if (members.length === 0) return;

  // 2. Batch create notifications with IN_APP and EMAIL delivery channels
  for (const m of members) {
    await prisma.notification.create({
      data: {
        companyId,
        recipientId: m.userId,
        type,
        priority,
        title,
        message,
        entityType,
        entityId,
        deepLink,
        deliveries: {
          create: [
            { companyId, channel: 'IN_APP', status: 'DELIVERED', sentAt: new Date() },
            { companyId, channel: 'EMAIL', status: 'PENDING' }
          ]
        }
      }
    });
  }
}
```

---

### Example 3: Multi-Channel Delivery Worker (In-App + Email Dispatch)

```javascript
// src/workers/emailDelivery.worker.js
import { prisma } from '../config/prisma.js';

export async function processPendingEmailDeliveries() {
  const pending = await prisma.notificationDelivery.findMany({
    where: {
      channel: 'EMAIL',
      status: 'PENDING',
      attemptCount: { lt: 3 }
    },
    include: {
      notification: {
        include: { recipient: true }
      }
    },
    take: 50
  });

  for (const delivery of pending) {
    try {
      // Simulate sending email via SES or Nodemailer
      // await sendMail(delivery.notification.recipient.email, delivery.notification.title, ...)

      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: 'SENT',
          sentAt: new Date(),
          attemptCount: { increment: 1 }
        }
      });
    } catch (err) {
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: 'FAILED',
          errorMessage: err.message,
          lastAttemptAt: new Date(),
          attemptCount: { increment: 1 }
        }
      });
    }
  }
}
```

---

### Example 4: Mark Notifications as Read & Real-time Badge Counts

```javascript
// src/services/notification/badge.service.js
import { prisma } from '../../config/prisma.js';

export async function getUserUnreadNotificationsCount(userId) {
  return await prisma.notification.count({
    where: {
      recipientId: userId,
      readAt: null
    }
  });
}

export async function markNotificationRead(notificationId, userId) {
  return await prisma.notification.updateMany({
    where: { id: notificationId, recipientId: userId },
    data: { readAt: new Date() }
  });
}
```

---

## 📡 Frontend Integration Contract

### GET `/api/v1/notifications`
**Response (200 OK):**
```json
{
  "success": true,
  "unreadCount": 3,
  "data": [
    {
      "id": "notif-001",
      "type": "DOCUMENT_PUBLISHED",
      "title": "Document Published",
      "message": "Technical Specification v2 has been approved and locked.",
      "deepLink": "/projects/prj-001/document",
      "read": false,
      "createdAt": "2026-09-17T00:15:00.000Z"
    }
  ]
}
```
