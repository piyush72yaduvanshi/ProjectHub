# 🤖 AI Assistant & Intelligence Architecture

> Technical guide to LLM Integrations, AI-Assisted Section Writing, Token Accounting, Estimated Cost Tracking, and Tenant Rate Limiting in ProjectHub.

---

## 📋 Table of Contents

1. [Architecture & LLM Integration](#architecture--llm-integration)
2. [Domain Models & Schema](#domain-models--schema)
   - [AIRequest](#1-airequest-model)
   - [AIRateLimit](#2-airatelimit-model)
3. [AI Request Lifecycle](#ai-request-lifecycle)
4. [Backend Implementation Examples](#backend-implementation-examples)
   - [Example 1: AI-Assisted Document Section Generation](#example-1-ai-assisted-document-section-generation)
   - [Example 2: Token Metering & Tenant Hourly Rate Limiter](#example-2-token-metering--tenant-hourly-rate-limiter)
   - [Example 3: AI Request Cost & Usage Aggregation](#example-3-ai-request-cost--usage-aggregation)
5. [Frontend Integration Contract](#frontend-integration-contract)

---

## 🏗️ Architecture & LLM Integration

ProjectHub embeds an intelligent **AI Assistant** directly into the collaborative documentation workflow:
- **Assisted Authoring (Step 4)**: Engineers write bullet-point notes, and LLMs draft formal architecture specifications, API contracts, or test cases.
- **Provider Agnostic**: Supports OpenAI, Anthropic, and Google Gemini via a unified schema.
- **Token Governance**: Every prompt and completion records `inputTokens`, `outputTokens`, `totalTokens`, and `estimatedCost`.
- **Sliding-Window Rate Limiting**: Enforces strict token and request ceilings per company using `AIRateLimit`.

```mermaid
flowchart LR
    Dev[Developer in Editor] -->|Clicks 'Draft with AI'| Server[Fastify Backend]
    Server -->|Checks Quota| Limit[AIRateLimit Check]
    Limit -->|Allowed| LLM[LLM Provider: Gemini / OpenAI]
    LLM -->|Streams / Responds| Server
    Server -->|Records Audit & Tokens| AIReq[AIRequest Model]
    AIReq -->|Updates| Usage[UsageCounter: AI_TOKENS]
    Server -->|Returns Content| Dev
```

---

## 🏛️ Domain Models & Schema

### 1. AIRequest Model

**Purpose:** Detailed audit record of every artificial intelligence prompt, response, tokens consumed, and costs.

```prisma
model AIRequest {
  id            String          @id @default(uuid()) @db.Uuid
  companyId     String          @db.Uuid
  userId        String          @db.Uuid
  projectId     String?         @db.Uuid
  sectionId     String?         @db.Uuid
  provider      String          // "OPENAI", "GEMINI", "ANTHROPIC"
  model         String          // "gemini-1.5-pro", "gpt-4o"
  action        String          // "DRAFT_SECTION", "REVIEW_CODE", "GENERATE_TESTS"
  status        AIRequestStatus @default(PENDING)
  inputTokens   Int?
  outputTokens  Int?
  totalTokens   Int?
  estimatedCost Decimal?        @db.Decimal(12, 6)
  inputData     Json?           // Sanitized prompt payload
  outputData    Json?           // Completion response
  errorMessage  String?
  startedAt     DateTime?
  completedAt   DateTime?
  createdAt     DateTime        @default(now())

  company       Company         @relation(fields: [companyId], references: [id], onDelete: Cascade)
  user          User            @relation("AIRequestUser", fields: [userId], references: [id])
  project       Project?        @relation(fields: [projectId], references: [id], onDelete: SetNull)
  section       DocumentSection? @relation(fields: [sectionId], references: [id], onDelete: SetNull)

  @@index([companyId, createdAt])
  @@index([userId])
  @@index([projectId])
  @@index([status])
  @@map("ai_requests")
}

enum AIRequestStatus {
  PENDING
  PROCESSING
  COMPLETED
  FAILED
  CANCELLED
}
```

---

### 2. AIRateLimit Model

**Purpose:** Dynamic rate limit windows protecting companies from quota exhaustion and sudden overages.

```prisma
model AIRateLimit {
  id           String   @id @default(uuid()) @db.Uuid
  companyId    String   @db.Uuid
  metric       String   // "TOKENS_PER_HOUR", "REQUESTS_PER_MINUTE"
  limitValue   BigInt
  windowStart  DateTime
  windowEnd    DateTime
  currentValue BigInt   @default(0)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  company      Company  @relation(fields: [companyId], references: [id], onDelete: Cascade)

  @@unique([companyId, metric, windowStart])
  @@index([companyId])
  @@index([windowEnd])
  @@map("ai_rate_limits")
}
```

---

## 💻 Backend Implementation Examples

### Example 1: AI-Assisted Document Section Generation

```javascript
// src/services/ai/sectionGenerator.service.js
import { prisma } from '../../config/prisma.js';

export async function generateDocumentSectionContent({
  companyId,
  userId,
  projectId,
  sectionId,
  prompt,
  sectionType
}) {
  // 1. Create Pending AIRequest
  const aiRequest = await prisma.aiRequest.create({
    data: {
      companyId,
      userId,
      projectId,
      sectionId,
      provider: 'GEMINI',
      model: 'gemini-1.5-pro',
      action: 'DRAFT_SECTION',
      status: 'PROCESSING',
      inputData: { prompt, sectionType },
      startedAt: new Date()
    }
  });

  try {
    // 2. Mock / Call LLM API
    const simulatedCompletion = {
      text: `# ${sectionType} Specification\n\nGenerated specification text based on user prompt.`,
      inputTokens: 250,
      outputTokens: 780
    };

    const totalTokens = simulatedCompletion.inputTokens + simulatedCompletion.outputTokens;
    const estimatedCost = totalTokens * 0.000002; // $0.002 per 1k tokens

    // 3. Mark completed and store metrics
    await prisma.$transaction(async (tx) => {
      await tx.aiRequest.update({
        where: { id: aiRequest.id },
        data: {
          status: 'COMPLETED',
          inputTokens: simulatedCompletion.inputTokens,
          outputTokens: simulatedCompletion.outputTokens,
          totalTokens,
          estimatedCost,
          outputData: { text: simulatedCompletion.text },
          completedAt: new Date()
        }
      });

      // Update tenant-wide token usage counter
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      await tx.usageCounter.upsert({
        where: {
          companyId_metric_periodStart: {
            companyId,
            metric: 'AI_TOKENS',
            periodStart: monthStart
          }
        },
        update: { currentValue: { increment: BigInt(totalTokens) } },
        create: {
          companyId,
          metric: 'AI_TOKENS',
          currentValue: BigInt(totalTokens),
          periodStart: monthStart
        }
      });
    });

    return simulatedCompletion.text;
  } catch (err) {
    await prisma.aiRequest.update({
      where: { id: aiRequest.id },
      data: {
        status: 'FAILED',
        errorMessage: err.message,
        completedAt: new Date()
      }
    });
    throw err;
  }
}
```

---

### Example 2: Token Metering & Tenant Hourly Rate Limiter

```javascript
// src/services/ai/rateLimiter.service.js
import { prisma } from '../../config/prisma.js';

export async function checkAiHourlyRateLimit(companyId, requiredTokens = 1000) {
  const now = new Date();
  const windowStart = new Date(now);
  windowStart.setMinutes(0, 0, 0); // Beginning of current hour

  const windowEnd = new Date(windowStart);
  windowEnd.setHours(windowEnd.getHours() + 1);

  const hourlyLimit = await prisma.aIRateLimit.findFirst({
    where: {
      companyId,
      metric: 'TOKENS_PER_HOUR',
      windowStart
    }
  });

  if (hourlyLimit && hourlyLimit.currentValue + BigInt(requiredTokens) > hourlyLimit.limitValue) {
    throw new Error('AI hourly token limit reached. Please wait for the next hourly window.');
  }

  return true;
}
```

---

## 📡 Frontend Integration Contract

### POST `/api/v1/ai/sections/generate`
**Request:**
```json
{
  "projectId": "p-101",
  "sectionId": "sec-002",
  "sectionType": "BACKEND",
  "prompt": "Generate REST endpoints for JWT authentication and password reset."
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "generatedContent": "# Backend Specification...",
    "tokensUsed": 1030,
    "estimatedCostUSD": 0.00206
  }
}
```
