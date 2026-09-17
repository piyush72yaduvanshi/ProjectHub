# 🏗️ DIA-01: High-Level System Architecture & Topology

> **Multi-tier infrastructure topology showing Client, API Gateway, Services, Storage, Caching, Event Streaming, and Workers.**

---

```mermaid
flowchart TB
    subgraph Clients["Client Layer"]
        FE_Internal["Internal Web App (Next.js 14)<br/>Roles: Super-Admin, BDE, Dev Head, TL, Devs, QA"]
        FE_POC["Public Customer POC Portal (Next.js)<br/>Secured by Public Token Hash"]
        FE_Mobile["Future Mobile App / PWA"]
    end

    subgraph Ingress["Edge & Gateway Layer"]
        LB["NGINX / Cloudflare Reverse Proxy<br/>SSL Termination, Rate Limiting, CORS"]
    end

    subgraph AppCluster["Application Server Cluster (Node.js ESM)"]
        subgraph Fastify["Fastify Core Server"]
            Hook_Tenant["Tenant Context Hook<br/>(Extract companyId from JWT)"]
            Hook_Auth["JWT Auth & Session Verification"]
            Hook_RBAC["8-Factor Policy Evaluator Guard"]
            Hook_Quota["SaaS QuotaGuard Middleware"]
            
            subgraph Routers["Domain API Routers"]
                R_Auth["Auth & Multi-Tenancy"]
                R_CRM["CRM, Leads & Quotations"]
                R_Projects["Projects & Lifecycle State Machine"]
                R_Docs["Collaborative Documentation & AI"]
                R_Design["Design Assets & Screen Handoff"]
                R_Tasks["Task Execution & Junior Buffer"]
                R_QA["QA Testing & API Toolkit"]
                R_POC["Customer POC & Handbook"]
                R_Billing["Subscriptions & Invoices"]
            end

            WS_Server["Fastify WebSocket Server<br/>Realtime Notifications & Chat"]
        end
    end

    subgraph AsyncWorker["Background & Worker Engine"]
        Queue["BullMQ / Redis Task Queue"]
        Worker_SLA["SLA Monitoring & Auto-Escalation Worker"]
        Worker_AI["AI LLM Summarizer & Prompt Queue"]
        Worker_PDF["Handbook & PDF Document Compiler"]
        Worker_Refresh["POC 7-Day Auto-Refresh Job"]
    end

    subgraph DataStorage["Data & Storage Tier"]
        Postgres[(PostgreSQL 16 Database<br/>102 Prisma Models, Multi-Tenant companyId Partitioning)]
        RedisCache[(Redis Cluster<br/>Session Store, Cache, Rate Limits, Pub/Sub)]
        MinIO[(MinIO / S3 Object Storage<br/>Private: Internal Specs, Code, Evidence<br/>Public: Approved Handbooks, Client Snapshots)]
    end

    subgraph External["External Cloud Integrations"]
        LLM_API["OpenAI / Gemini API<br/>AI Documentation Assistant"]
        Payment_GW["Stripe / Razorpay<br/>Subscription Webhooks"]
        Email_SVC["Resend / SendGrid<br/>Transactional Alerts"]
    end

    %% Client Connections
    FE_Internal --> LB
    FE_POC --> LB
    FE_Mobile --> LB

    %% Edge to App
    LB --> Hook_Tenant
    Hook_Tenant --> Hook_Auth
    Hook_Auth --> Hook_RBAC
    Hook_RBAC --> Hook_Quota
    Hook_Quota --> Routers

    %% Routers to Storage
    Routers --> Postgres
    Routers --> RedisCache
    Routers --> MinIO
    Routers --> Queue

    %% Worker Connections
    Queue --> Worker_SLA
    Queue --> Worker_AI
    Queue --> Worker_PDF
    Queue --> Worker_Refresh

    Worker_SLA --> Postgres
    Worker_AI --> LLM_API
    Worker_AI --> Postgres
    Worker_PDF --> MinIO
    Worker_PDF --> Postgres
    Worker_Refresh --> Postgres

    %% Realtime
    Routers --> WS_Server
    WS_Server --> RedisCache
    WS_Server -.-> FE_Internal

    %% Billing Webhooks
    Payment_GW --> LB
