# 📁 File Management & MinIO Object Storage Architecture

> Technical guide to FileAssets, FileVersion revisions, MinIO S3 object storage integration, pre-signed URLs, and storage quotas in ProjectHub.

---

## 📋 Table of Contents

1. [Architecture Overview & Storage Strategy](#architecture-overview--storage-strategy)
2. [Domain Models & Schema](#domain-models--schema)
   - [FileAsset](#1-fileasset-model)
   - [FileVersion](#2-fileversion-model)
3. [Pre-Signed Upload & Verification Flow](#pre-signed-upload--verification-flow)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Generate MinIO Pre-Signed PUT Upload URL](#example-1-generate-minio-pre-signed-put-upload-url)
   - [Example 2: Finalize File Upload & Register FileAsset in Database](#example-2-finalize-file-upload--register-fileasset-in-database)
   - [Example 3: Create File Revision (FileVersion)](#example-3-create-file-revision-fileversion)
   - [Example 4: Generate Secure Expiring Pre-Signed GET URL](#example-4-generate-secure-expiring-pre-signed-get-url)
   - [Example 5: Storage Quota Enforcer & Usage Event Metering](#example-5-storage-quota-enforcer--usage-event-metering)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🏗️ Architecture Overview & Storage Strategy

ProjectHub integrates with high-performance **MinIO S3-compatible Object Storage**:
- **Dual Bucket Strategy**:
  - `docs-bucket`: Private storage for handbooks, export PDFs, and customer contracts.
  - `assets-bucket`: Screen mockups, user avatars, task attachments, and QA screenshots.
- **Direct-to-S3 Uploads**: The frontend receives a time-limited pre-signed PUT URL to upload binary files directly to MinIO, preventing heavy payload bottlenecks on the Fastify API.
- **Integrity Checksums**: SHA-256 hashes are recorded to verify upload integrity.
- **Tenant Storage Metering**: File byte sizes are counted towards company subscription quotas (`UsageCounter`).

```mermaid
flowchart LR
    Client[Frontend App] -->|1. Request Upload URL| API[Fastify API]
    API -->|2. Returns Presigned PUT URL & storageKey| Client
    Client -->|3. PUT binary stream directly| MinIO[MinIO Storage Server]
    Client -->|4. Finalize file record with size & checksum| API
    API -->|5. Creates FileAsset & Updates Quota| DB[("PostgreSQL")]
```

---

## 🏛️ Domain Models & Schema

### 1. FileAsset Model

**Purpose:** Master metadata record for every file uploaded into the ProjectHub ecosystem.

```prisma
model FileAsset {
  id           String    @id @default(uuid()) @db.Uuid
  companyId    String    @db.Uuid
  uploadedById String    @db.Uuid
  originalName String
  storageKey   String    @unique // e.g. "tenant-uuid/projects/prj-01/uuid.png"
  mimeType     String    // "application/pdf", "image/png"
  kind         FileKind
  sizeBytes    BigInt
  checksum     String?   // SHA-256 hash
  metadata     Json?
  isPublic     Boolean   @default(false)
  createdAt    DateTime  @default(now())
  deletedAt    DateTime?

  company      Company   @relation(fields: [companyId], references: [id], onDelete: Cascade)
  uploadedBy   User      @relation("FileUploader", fields: [uploadedById], references: [id])

  versions        FileVersion[]
  taskAttachments TaskAttachment[]
  chatAttachments ChatMessageAttachment[]
  testEvidence    TestEvidence[]
  handbookExports HandbookExport[]
  designVersions  DesignVersion[]
  stagingItems    StagingItem[]

  @@index([companyId])
  @@index([uploadedById])
  @@index([companyId, createdAt])
  @@map("file_assets")
}

enum FileKind {
  DOCUMENT
  IMAGE
  VIDEO
  AUDIO
  ARCHIVE
  OTHER
}
```

---

### 2. FileVersion Model

**Purpose:** Tracks historical binary updates to a single file entity (e.g. document drafts, design revisions).

```prisma
model FileVersion {
  id            String    @id @default(uuid()) @db.Uuid
  companyId     String    @db.Uuid
  fileId        String    @db.Uuid
  versionNumber Int
  storageKey    String    // New object key in MinIO
  fileSize      BigInt
  checksum      String?
  uploadedById  String    @db.Uuid
  createdAt     DateTime  @default(now())

  company       Company   @relation(fields: [companyId], references: [id])
  file          FileAsset @relation(fields: [fileId], references: [id], onDelete: Cascade)
  uploadedBy    User      @relation("FileVersionUploader", fields: [uploadedById], references: [id])

  @@unique([fileId, versionNumber])
  @@index([fileId])
  @@map("file_versions")
}
```

---

## 💻 Backend Implementation Examples

### Example 1: Generate MinIO Pre-Signed PUT Upload URL

```javascript
// src/services/file/presignedUpload.service.js
import crypto from 'crypto';
import { minioClient } from '../../config/minio.js';
import { env } from '../../config/env.js';

export async function generateUploadUrl({ companyId, fileName, mimeType, isDoc = false }) {
  const bucket = isDoc ? env.MINIO_BUCKET_DOCS : env.MINIO_BUCKET_ASSETS;
  const fileExtension = fileName.split('.').pop();
  const storageKey = `${companyId}/${crypto.randomUUID()}.${fileExtension}`;

  // Presigned PUT valid for 15 minutes (900 seconds)
  const uploadUrl = await minioClient.presignedPutObject(bucket, storageKey, 900);

  return {
    uploadUrl,
    storageKey,
    bucket
  };
}
```

---

### Example 2: Finalize File Upload & Register FileAsset in Database

```javascript
// src/services/file/fileRegistration.service.js
import { prisma } from '../../config/prisma.js';

export async function registerUploadedFile({
  companyId,
  uploadedById,
  originalName,
  storageKey,
  mimeType,
  sizeBytes,
  checksum = null,
  kind = 'DOCUMENT'
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Create FileAsset
    const fileAsset = await tx.fileAsset.create({
      data: {
        companyId,
        uploadedById,
        originalName,
        storageKey,
        mimeType,
        kind,
        sizeBytes: BigInt(sizeBytes),
        checksum
      }
    });

    // 2. Initialize FileVersion 1
    await tx.fileVersion.create({
      data: {
        companyId,
        fileId: fileAsset.id,
        versionNumber: 1,
        storageKey,
        fileSize: BigInt(sizeBytes),
        checksum,
        uploadedById
      }
    });

    // 3. Increment Storage Quota Counter
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    await tx.usageCounter.upsert({
      where: {
        companyId_metric_periodStart: {
          companyId,
          metric: 'STORAGE_BYTES',
          periodStart: monthStart
        }
      },
      update: { currentValue: { increment: BigInt(sizeBytes) } },
      create: {
        companyId,
        metric: 'STORAGE_BYTES',
        currentValue: BigInt(sizeBytes),
        periodStart: monthStart
      }
    });

    return fileAsset;
  });
}
```

---

### Example 3: Create File Revision (FileVersion)

```javascript
// src/services/file/fileRevision.service.js
import { prisma } from '../../config/prisma.js';

export async function addFileVersion({ fileId, companyId, uploadedById, newStorageKey, newSizeBytes, checksum }) {
  return await prisma.$transaction(async (tx) => {
    const file = await tx.fileAsset.findUniqueOrThrow({ where: { id: fileId } });

    const currentVersions = await tx.fileVersion.count({ where: { fileId } });
    const newVersionNum = currentVersions + 1;

    // 1. Create new FileVersion
    const version = await tx.fileVersion.create({
      data: {
        companyId,
        fileId,
        versionNumber: newVersionNum,
        storageKey: newStorageKey,
        fileSize: BigInt(newSizeBytes),
        checksum,
        uploadedById
      }
    });

    // 2. Update master FileAsset with latest key and size
    await tx.fileAsset.update({
      where: { id: fileId },
      data: {
        storageKey: newStorageKey,
        sizeBytes: BigInt(newSizeBytes),
        checksum
      }
    });

    return version;
  });
}
```

---

### Example 4: Generate Secure Expiring Pre-Signed GET URL

```javascript
// src/services/file/download.service.js
import { minioClient } from '../../config/minio.js';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';

export async function getSecureDownloadUrl(fileId) {
  const file = await prisma.fileAsset.findUniqueOrThrow({ where: { id: fileId } });

  const bucket = file.kind === 'DOCUMENT' ? env.MINIO_BUCKET_DOCS : env.MINIO_BUCKET_ASSETS;

  // Generate GET URL valid for 30 minutes
  const downloadUrl = await minioClient.presignedGetObject(bucket, file.storageKey, 1800);

  return {
    fileName: file.originalName,
    mimeType: file.mimeType,
    downloadUrl
  };
}
```

---

## 📡 Frontend Integration Contract

### POST `/api/v1/files/upload-url`
**Request:**
```json
{
  "fileName": "Architecture-Diagram.png",
  "mimeType": "image/png"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "uploadUrl": "http://minio:9000/assets-bucket/tenant-001/a1b2c3d4.png?X-Amz-Algorithm=...",
    "storageKey": "tenant-001/a1b2c3d4.png"
  }
}
```
