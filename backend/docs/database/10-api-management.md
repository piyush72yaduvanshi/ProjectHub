# 🌐 API Management & Postman Integration Architecture

> Technical guide to API Collections, Endpoints, Request/Response Schemas, Automated Testing, and Postman Collection Sync in ProjectHub.

---

## 📋 Table of Contents

1. [Architecture & System Overview](#architecture--system-overview)
2. [Domain Models & Schema](#domain-models--schema)
   - [ApiCollection](#1-apicollection-model)
   - [ApiEndpoint & ApiParameter](#2-apiendpoint--apiparameter-models)
   - [ApiTestRun](#3-apitestrun-model)
   - [PostmanCollection](#4-postmancollection-model)
3. [API Verification Lifecycle](#api-verification-lifecycle)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: Define API Collection with Endpoints & Parameters](#example-1-define-api-collection-with-endpoints--parameters)
   - [Example 2: Execute Live API Test Run & Record Latency/Status](#example-2-execute-live-api-test-run--record-latencystatus)
   - [Example 3: Auto-Generate Postman Collection v2.1 JSON](#example-3-auto-generate-postman-collection-v21-json)
   - [Example 4: Import Endpoints from OpenAPI / Swagger Specification](#example-4-import-endpoints-from-openapi--swagger-specification)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🏗️ Architecture & System Overview

ProjectHub maintains an **authoritative API Catalog** directly embedded inside the project workspace:
- **API Catalog**: Groups endpoints under collections (e.g., `v1 Public API`, `Internal Admin API`).
- **Strict Contracts**: Endpoints document HTTP method, path, required headers, query params, request body JSON Schema, and response payload JSON Schema.
- **Automated Sandbox Testing**: Developers and QA trigger `ApiTestRun` to probe live environments (`STAGING`, `PROD`), capturing HTTP status codes, latency in ms, and response bodies.
- **Postman Synchronization**: ProjectHub dynamically serializes registered endpoints into standardized Postman v2.1 JSON collections (`PostmanCollection`), enabling instant one-click team export.

```mermaid
flowchart LR
    Dev[Backend Developer] -->|Registers| Endp[ApiEndpoint & Schemas]
    Endp -->|Belongs to| Coll[ApiCollection]
    Coll -->|Exports| Postman[PostmanCollection v2.1 JSON]
    QA[QA / Developer] -->|Executes| Run[ApiTestRun: HTTP probe]
    Run -->|Records| Metric[Status Code & Latency ms]
```

---

## 🏛️ Domain Models & Schema

### 1. ApiCollection Model

**Purpose:** Grouping container representing a microservice or API version suite for a project.

```prisma
model ApiCollection {
  id          String        @id @default(uuid()) @db.Uuid
  companyId   String        @db.Uuid
  projectId   String        @db.Uuid
  name        String        // e.g. "Core E-Commerce REST API"
  description String?
  baseUrl     String?       // "https://api-staging.example.com"
  version     String?       // "v1.0"
  createdById String        @db.Uuid
  createdAt   DateTime      @default(now())
  updatedAt   DateTime      @updatedAt

  company     Company       @relation(fields: [companyId], references: [id])
  project     Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  createdBy   User          @relation("ApiCollectionCreator", fields: [createdById], references: [id])
  endpoints   ApiEndpoint[]
  testRuns    ApiTestRun[]

  @@index([companyId])
  @@index([projectId])
  @@map("api_collections")
}
```

---

### 2. ApiEndpoint & ApiParameter Models

**Purpose:** Detailed REST endpoint contract including HTTP method, path, headers, query, body, and schemas.

```prisma
model ApiEndpoint {
  id             String          @id @default(uuid()) @db.Uuid
  companyId      String          @db.Uuid
  collectionId   String          @db.Uuid
  name           String          // "Create Order"
  method         ApiHttpMethod
  path           String          // "/api/v1/orders"
  authType       String?         // "BEARER_JWT", "API_KEY", "NONE"
  tags           String[]        // ["Orders", "Checkout"]
  requestSchema  Json?           // JSON Schema definition
  responseSchema Json?           // JSON Schema definition
  createdById    String          @db.Uuid
  createdAt      DateTime        @default(now())
  updatedAt      DateTime        @updatedAt

  company        Company         @relation(fields: [companyId], references: [id])
  collection     ApiCollection   @relation(fields: [collectionId], references: [id], onDelete: Cascade)
  createdBy      User            @relation("ApiEndpointCreator", fields: [createdById], references: [id])
  parameters     ApiParameter[]
  testRuns       ApiTestRun[]

  @@index([collectionId])
  @@index([method])
  @@map("api_endpoints")
}

model ApiParameter {
  id           String               @id @default(uuid()) @db.Uuid
  companyId    String               @db.Uuid
  endpointId   String               @db.Uuid
  name         String
  location     ApiParameterLocation // QUERY, PATH, HEADER, BODY, COOKIE
  dataType     String               // "string", "integer", "boolean", "uuid"
  description  String?
  required     Boolean              @default(false)
  defaultValue String?

  company      Company              @relation(fields: [companyId], references: [id])
  endpoint     ApiEndpoint          @relation(fields: [endpointId], references: [id], onDelete: Cascade)

  @@index([endpointId])
  @@map("api_parameters")
}

enum ApiHttpMethod {
  GET
  POST
  PUT
  PATCH
  DELETE
  HEAD
  OPTIONS
}

enum ApiParameterLocation {
  QUERY
  PATH
  HEADER
  COOKIE
  BODY
}
```

---

### 3. ApiTestRun Model

**Purpose:** Live execution trace testing an endpoint against an active environment.

```prisma
model ApiTestRun {
  id             String         @id @default(uuid()) @db.Uuid
  companyId      String         @db.Uuid
  collectionId   String?        @db.Uuid
  endpointId     String?        @db.Uuid
  executedById   String         @db.Uuid
  status         ApiTestStatus  @default(RUNNING)
  requestData    Json?
  responseData   Json?
  statusCode     Int?           // 200, 201, 400, 500
  responseTimeMs Int?           // Latency in milliseconds
  errorMessage   String?
  environment    String?        // "STAGING", "PRODUCTION"
  executedAt     DateTime       @default(now())

  company        Company        @relation(fields: [companyId], references: [id])
  collection     ApiCollection? @relation(fields: [collectionId], references: [id], onDelete: SetNull)
  endpoint       ApiEndpoint?   @relation(fields: [endpointId], references: [id], onDelete: SetNull)
  executedBy     User           @relation("ApiTestExecutor", fields: [executedById], references: [id])

  @@index([collectionId])
  @@index([endpointId])
  @@index([executedAt])
  @@map("api_test_runs")
}

enum ApiTestStatus {
  RUNNING
  PASSED
  FAILED
  ERROR
  CANCELLED
}
```

---

### 4. PostmanCollection Model

**Purpose:** Standard Postman v2.1 export definitions synchronized with the database catalog.

```prisma
model PostmanCollection {
  id            String   @id @default(uuid()) @db.Uuid
  companyId     String   @db.Uuid
  projectId     String   @db.Uuid
  name          String
  collectionUid String?  // Optional Postman Workspace Cloud ID
  version       Int      @default(1)
  definition    Json     // Postman v2.1 Schema JSON
  generatedById String   @db.Uuid
  createdAt     DateTime @default(now())

  company       Company  @relation(fields: [companyId], references: [id])
  project       Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  generatedBy   User     @relation("PostmanCollectionGenerator", fields: [generatedById], references: [id])

  @@index([projectId])
  @@map("postman_collections")
}
```

---

## 💻 Backend Implementation Examples

### Example 1: Define API Collection with Endpoints & Parameters

```javascript
// src/services/api/apiCatalog.service.js
import { prisma } from '../../config/prisma.js';

export async function createApiCollectionWithEndpoint({
  companyId,
  projectId,
  creatorUserId,
  collectionName,
  baseUrl,
  endpointData
}) {
  return await prisma.$transaction(async (tx) => {
    // 1. Create Collection
    const collection = await tx.apiCollection.create({
      data: {
        companyId,
        projectId,
        name: collectionName,
        baseUrl,
        version: 'v1.0',
        createdById: creatorUserId
      }
    });

    // 2. Create Endpoint
    const endpoint = await tx.apiEndpoint.create({
      data: {
        companyId,
        collectionId: collection.id,
        name: endpointData.name,
        method: endpointData.method, // "POST"
        path: endpointData.path,     // "/api/v1/checkout"
        authType: 'BEARER_JWT',
        tags: endpointData.tags || ['Checkout'],
        requestSchema: endpointData.requestSchema,
        responseSchema: endpointData.responseSchema,
        createdById: creatorUserId,
        parameters: {
          create: endpointData.parameters.map(p => ({
            companyId,
            name: p.name,
            location: p.location, // "HEADER", "QUERY", "BODY"
            dataType: p.dataType,
            required: p.required || false,
            defaultValue: p.defaultValue || null
          }))
        }
      },
      include: { parameters: true }
    });

    return { collection, endpoint };
  });
}
```

---

### Example 2: Execute Live API Test Run & Record Latency/Status

```javascript
// src/services/api/apiTester.service.js
import { prisma } from '../../config/prisma.js';

export async function executeLiveApiTest({
  companyId,
  endpointId,
  executorUserId,
  environment = 'STAGING',
  authToken
}) {
  const endpoint = await prisma.apiEndpoint.findUniqueOrThrow({
    where: { id: endpointId },
    include: { collection: true, parameters: true }
  });

  const url = `${endpoint.collection.baseUrl}${endpoint.path}`;
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

  const startTime = Date.now();
  let statusCode = 500;
  let responseData = null;
  let status = 'RUNNING';
  let errorMessage = null;

  try {
    const response = await fetch(url, {
      method: endpoint.method,
      headers
    });

    statusCode = response.status;
    responseData = await response.json().catch(() => null);
    status = statusCode >= 200 && statusCode < 300 ? 'PASSED' : 'FAILED';
  } catch (err) {
    status = 'ERROR';
    errorMessage = err.message;
  }

  const responseTimeMs = Date.now() - startTime;

  // Record Test Run in Database
  return await prisma.apiTestRun.create({
    data: {
      companyId,
      collectionId: endpoint.collectionId,
      endpointId: endpoint.id,
      executedById: executorUserId,
      status,
      statusCode,
      responseTimeMs,
      responseData,
      errorMessage,
      environment
    }
  });
}
```

---

### Example 3: Auto-Generate Postman Collection v2.1 JSON

```javascript
// src/services/api/postmanGenerator.service.js
import { prisma } from '../../config/prisma.js';

export async function generateProjectPostmanCollection({ companyId, projectId, actorUserId }) {
  return await prisma.$transaction(async (tx) => {
    const project = await tx.project.findUniqueOrThrow({
      where: { id: projectId },
      include: {
        apiCollections: {
          include: {
            endpoints: {
              include: { parameters: true }
            }
          }
        }
      }
    });

    // Construct Postman v2.1 schema
    const postmanDefinition = {
      info: {
        name: `${project.name} - API Suite`,
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
      },
      item: project.apiCollections.flatMap(col => ({
        name: col.name,
        item: col.endpoints.map(ep => ({
          name: ep.name,
          request: {
            method: ep.method,
            header: ep.parameters
              .filter(p => p.location === 'HEADER')
              .map(p => ({ key: p.name, value: p.defaultValue || '', type: 'text' })),
            url: {
              raw: `{{baseUrl}}${ep.path}`,
              host: ['{{baseUrl}}'],
              path: ep.path.split('/').filter(Boolean),
              query: ep.parameters
                .filter(p => p.location === 'QUERY')
                .map(p => ({ key: p.name, value: p.defaultValue || '' }))
            },
            body: ep.requestSchema ? {
              mode: 'raw',
              raw: JSON.stringify(ep.requestSchema, null, 2),
              options: { raw: { language: 'json' } }
            } : undefined
          }
        }))
      })),
      variable: [
        {
          key: 'baseUrl',
          value: project.apiCollections[0]?.baseUrl || 'http://localhost:5000'
        }
      ]
    };

    // Save in postman_collections
    const collection = await tx.postmanCollection.create({
      data: {
        companyId,
        projectId,
        name: `${project.name} Postman v2.1`,
        definition: postmanDefinition,
        generatedById: actorUserId
      }
    });

    return collection;
  });
}
```

---

## 📡 Frontend Integration Contract

### GET `/api/v1/projects/:projectId/api-catalog`
**Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "collectionId": "col-001",
      "name": "Core E-Commerce REST API",
      "baseUrl": "https://api-staging.example.com",
      "endpoints": [
        {
          "id": "ep-001",
          "name": "Create Order",
          "method": "POST",
          "path": "/api/v1/orders",
          "authType": "BEARER_JWT",
          "lastTestRun": {
            "status": "PASSED",
            "statusCode": 201,
            "responseTimeMs": 142
          }
        }
      ]
    }
  ]
}
```
