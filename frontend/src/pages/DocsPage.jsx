import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  Search,
  BookOpen,
  Layers,
  ShieldCheck,
  Workflow,
  CreditCard,
  MessageSquare,
  BarChart3,
  Server,
  Copy,
  Check,
  ArrowLeft,
  ChevronRight,
  Menu,
  X,
} from 'lucide-react';

const DOC_SECTIONS = [
  {
    id: 'overview',
    category: 'Getting Started',
    title: 'Platform Overview & Architecture',
    icon: Layers,
    summary:
      'ProjectHub is a multi-tenant SaaS Project Lifecycle, Collaborative Documentation, QA, Billing, and Operations platform.',
    toc: ['Core Stack', 'Multi-Tenant Isolation', 'Portal Surfaces'],
    blocks: [
      {
        heading: 'Core Stack',
        paragraphs: [
          'ProjectHub separates concerns cleanly between a high-throughput Fastify 5 REST + WebSocket API and a code-split React 19 + Vite + Tailwind CSS frontend.',
        ],
        table: {
          headers: ['Layer', 'Technology', 'Purpose'],
          rows: [
            ['API Server', 'Fastify 5 (Node.js 22+)', 'REST APIs, JWT/Session auth, WebSocket Hub, Swagger'],
            ['ORM & Database', 'Prisma 6 + PostgreSQL 16', 'Multi-tenant relational store (120 tables, partial unique indexes)'],
            ['Cache / PubSub', 'Redis 7 (ioredis)', 'Session state, rate limiting, and low-latency caching'],
            ['Object Storage', 'MinIO (S3-compatible)', 'Versioned project documents, design assets, and exports'],
            ['Email Delivery', 'Nodemailer + SMTP / Mailpit', 'Invitations, password resets, security alerts, billing receipts'],
            ['Payments', 'Razorpay Orders + Webhooks', 'Server-verified HMAC-SHA256 checkout & idempotent webhooks'],
          ],
        },
      },
      {
        heading: 'Multi-Tenant Isolation',
        paragraphs: [
          'Every tenant-owned table stores a mandatory companyId foreign key. All tenant queries are scoped by request.user.companyId extracted from the verified JWT and active PostgreSQL Session record—never from client-supplied body or query company IDs.',
          'Cross-tenant access attempts (IDOR) on projects, files, chat threads, support tickets, or invoices return 404 Not Found or 403 Forbidden without leaking resource existence.',
        ],
      },
      {
        heading: 'Portal Surfaces',
        list: [
          'Public & Auth Portal (/, /docs, /login, /signup, /forgot-password, /reset-password, /accept-invitation)',
          'Tenant Workspace (/workspace/dashboard, /projects, /intake, /quotations, /approvals, /files, /chat, /support, /calendar, /notifications, /integrations, /users, /roles, /teams, /billing, /analytics)',
          'Customer Portal (/customer) — quarantined external view for client approvals, POCs, and support',
          'Platform Super Admin (/admin/login, /admin/dashboard, /admin/companies, /admin/plans, /admin/subscriptions, /admin/billing, /admin/operations, /admin/analytics)',
        ],
      },
    ],
  },
  {
    id: 'quickstart',
    category: 'Getting Started',
    title: 'Quickstart & Docker Setup',
    icon: BookOpen,
    summary: 'Run PostgreSQL, Redis, MinIO, Mailpit, the Fastify API, and the React frontend locally in minutes.',
    toc: ['Docker Infrastructure', 'Backend & Migrations', 'Frontend Dev Server'],
    blocks: [
      {
        heading: 'Docker Infrastructure',
        paragraphs: [
          'Start PostgreSQL (5433), Redis (6381), MinIO (9100/9101), and Mailpit (SMTP 1026, Web UI 8026) from backend/docker-compose.yml:',
        ],
        code: `cd backend
docker compose up -d
docker compose ps`,
      },
      {
        heading: 'Backend & Migrations',
        paragraphs: [
          'Copy .env.example to .env, apply all Prisma migrations, seed the Super Admin and default SaaS plans (Starter, Pro, Enterprise), and boot Fastify on port 5000:',
        ],
        code: `cd backend
cp .env.example .env
npm install
npx prisma migrate deploy
npx prisma generate
npm run seed
node src/server.js`,
      },
      {
        heading: 'Frontend Dev Server',
        paragraphs: ['Start Vite on port 5174 (included in default CORS_ORIGIN):'],
        code: `cd frontend
npm install
npx vite --port 5174`,
      },
    ],
  },
  {
    id: 'security',
    category: 'Core Architecture',
    title: 'Authentication, RBAC & Security',
    icon: ShieldCheck,
    summary:
      'Defense-in-depth authentication combining short-lived JWTs, revocable PostgreSQL sessions, 8-factor RBAC, and strict HTTP hardening.',
    toc: ['Session-Bound JWTs', 'RBAC & Permissions', 'HTTP & Rate-Limit Hardening'],
    blocks: [
      {
        heading: 'Session-Bound JWTs',
        paragraphs: [
          'Tenant access tokens carry userId, companyId, and sessionId. Every protected request verifies both the JWT signature and that the PostgreSQL Session row is unrevoked (revokedAt IS NULL) and unexpired.',
          'When a Super Admin or Workspace Admin suspends a user or revokes a session, existing access tokens are immediately rejected—even before JWT expiration.',
          'Platform Admin tokens (scope: PLATFORM) are strictly isolated from tenant endpoints and rejected with 401/403 if presented on /api/v1/tenant/*.',
        ],
      },
      {
        heading: 'RBAC & Permissions',
        paragraphs: [
          'Roles are company-scoped (Role -> RolePermission -> Permission). Permissions follow resource.action naming (e.g., users.read, roles.read, teams.read, billing.manage, projects.write).',
        ],
      },
      {
        heading: 'HTTP & Rate-Limit Hardening',
        list: [
          'Explicit CORS_ORIGIN allowlist (rejects wildcard * in production)',
          'Helmet CSP and HSTS enabled in NODE_ENV=production',
          'Sliding-window per-IP rate limiting (RATE_LIMIT_MAX=300, stricter RATE_LIMIT_AUTH_MAX=30 on auth endpoints)',
          'Production startup guard rejects weak/default JWT_SECRET (<32 chars) and default MINIO_ROOT_PASSWORD',
        ],
      },
    ],
  },
  {
    id: 'lifecycle',
    category: 'Core Architecture',
    title: '10-Stage Project Lifecycle',
    icon: Workflow,
    summary:
      'Structured end-to-end delivery pipeline with mandatory stage gates, audit history, and controlled backward revisions.',
    toc: ['Stage Order', 'Gate Rules', 'Workspace Modules'],
    blocks: [
      {
        heading: 'Stage Order',
        paragraphs: ['Every project progresses through 10 deterministic lifecycle stages:'],
        code: `1. INTAKE        -> 2. QUOTATION     -> 3. STUDY
4. DOCUMENTATION -> 5. DESIGN        -> 6. VERIFICATION
7. PUBLICATION   -> 8. EXECUTION     -> 9. QA
10. DELIVERED`,
      },
      {
        heading: 'Gate Rules',
        list: [
          'Mandatory stages cannot be skipped forward (validateStageGate enforces sequential progression).',
          'Same-stage transitions are rejected with 409 Conflict.',
          'Controlled backward revisions (e.g. QA -> EXECUTION) are allowed with audit logging.',
          'Invalid backward jumps (e.g. DELIVERED -> INTAKE) are rejected.',
        ],
      },
      {
        heading: 'Workspace Modules',
        paragraphs: [
          'Each stage integrates with Intake & Clients (/workspace/intake), Quotations (/workspace/quotations), Approvals (/workspace/approvals), Versioned MinIO File Library (/workspace/files), Execution Tasks, QA Test Runs/Defects, and Delivery.',
        ],
      },
    ],
  },
  {
    id: 'billing',
    category: 'Billing & Payments',
    title: 'SaaS Plans, GST & Razorpay',
    icon: CreditCard,
    summary:
      'Admin-configurable plans and limits, Indian GST tax calculation, Razorpay Checkout SDK, and idempotent webhook verification.',
    toc: ['Admin Configurable Plans', 'Indian GST Math', 'Razorpay Checkout & Webhooks'],
    blocks: [
      {
        heading: 'Admin Configurable Plans',
        paragraphs: [
          'Super Admins manage plans at /admin/plans: create plans, edit monthly/yearly pricing, trial days, and public visibility, activate/archive plans, and attach usage limits (MAX_USERS, MAX_PROJECTS, MAX_STORAGE_MB).',
          'Active public plans automatically appear in /workspace/billing for tenant subscription and upgrades.',
        ],
      },
      {
        heading: 'Indian GST Math',
        paragraphs: [
          'All monetary calculations use integer minor units (paise) to avoid floating-point drift. Intra-state billing (buyer state == PLATFORM_STATE_CODE) splits GST evenly into CGST + SGST; inter-state billing applies IGST.',
        ],
      },
      {
        heading: 'Razorpay Checkout & Webhooks',
        paragraphs: [
          'When RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are configured, /api/v1/tenant/billing/subscribe or /change-plan creates a real Razorpay Order and opens Razorpay Checkout in the browser. Payment completion is verified server-side via timing-safe HMAC-SHA256.',
          'Webhooks at POST /api/v1/webhooks/razorpay validate x-razorpay-signature and enforce idempotency using the BillingEvent unique (provider, providerEventId) constraint.',
        ],
        code: `# Required Razorpay Environment Variables
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...`,
      },
    ],
  },
  {
    id: 'collaboration',
    category: 'Platform Operations',
    title: 'Real-Time Chat, Portal & API Keys',
    icon: MessageSquare,
    summary:
      'WebSocket-powered team chat and notifications, quarantined customer portal, support desk, calendar, and developer integrations.',
    toc: ['WebSocket Hub', 'API Keys & Outbound Webhooks', 'Email & Mailpit'],
    blocks: [
      {
        heading: 'WebSocket Hub',
        paragraphs: [
          'Authenticated tenant clients connect to /api/v1/ws and authenticate via the first WebSocket frame (or a Bearer header for non-browser clients). The read-only hub emits generic refresh signals; authenticated REST endpoints enforce current permissions and return message or notification content.',
        ],
      },
      {
        heading: 'API Keys & Outbound Webhooks',
        paragraphs: [
          'Tenants can generate SHA-256 hashed API keys (plaintext shown once at creation) and configure outbound webhooks signed with HMAC-SHA256 headers at /workspace/integrations.',
        ],
      },
      {
        heading: 'Email & Mailpit',
        paragraphs: [
          'Nodemailer sends HTML-templated emails with 3-attempt retry and 10-minute idempotency deduplication. In local Docker mode, SMTP_HOST=localhost and SMTP_PORT=1026 route all emails to Mailpit (http://localhost:8026).',
        ],
      },
    ],
  },
  {
    id: 'analytics',
    category: 'Operations & Go-Live',
    title: 'Analytics, Health Probes & Backups',
    icon: BarChart3,
    summary:
      'Date-filtered platform & tenant analytics with formula-safe CSV exports, Kubernetes health probes, and encrypted PostgreSQL backup/restore scripts.',
    toc: ['Analytics & CSV Security', 'Health & Readiness Probes', 'Backup & Restore Scripts'],
    blocks: [
      {
        heading: 'Analytics & CSV Security',
        paragraphs: [
          'Both /admin/analytics and /workspace/analytics support preset and custom date ranges (today, 7d, 30d, 90d, month, prev_month, year, custom). CSV exports neutralize formula-injection prefixes (=, +, -, @).',
        ],
      },
      {
        heading: 'Health & Readiness Probes',
        list: [
          'GET /api/v1/health/live — lightweight liveness probe (200 OK)',
          'GET /api/v1/health/ready — verifies PostgreSQL, Redis, and MinIO connectivity',
          'GET /api/v1/health — full status, WebSocket connection count, and API request/latency/error metrics',
        ],
      },
      {
        heading: 'Backup & Restore Scripts',
        code: `# Create checksummed (and optional AES-256 encrypted) backup
DATABASE_URL="postgresql://..." BACKUP_ENCRYPTION_KEY="..." ./scripts/backup-db.sh ./backups

# Restore safely into an isolated target database (refuses overwriting DATABASE_URL)
TARGET_DATABASE_URL="postgresql://..." BACKUP_ENCRYPTION_KEY="..." ./scripts/restore-db.sh ./backups/projecthub_xxx.dump.enc`,
      },
    ],
  },
  {
    id: 'api-ref',
    category: 'Operations & Go-Live',
    title: 'API Endpoints Reference',
    icon: Server,
    summary: 'Quick reference of primary REST & WebSocket endpoints under /api/v1.',
    toc: ['Auth & Health', 'Tenant Endpoints', 'Admin & Webhooks'],
    blocks: [
      {
        heading: 'Auth & Health',
        table: {
          headers: ['Method', 'Endpoint', 'Description'],
          rows: [
            ['GET', '/api/v1/health/live | /ready | /', 'Liveness, readiness, and metrics'],
            ['POST', '/api/v1/auth/login | /signup | /refresh | /logout', 'Tenant session authentication'],
            ['POST', '/api/v1/auth/forgot-password | /reset-password', 'Single-use password reset flow'],
            ['POST', '/api/v1/admin/auth/login | /refresh | /logout', 'Platform Super Admin auth'],
            ['WS', '/api/v1/ws', 'Authenticated real-time events'],
          ],
        },
      },
      {
        heading: 'Tenant Endpoints',
        table: {
          headers: ['Module', 'Base Prefix', 'Capabilities'],
          rows: [
            ['Projects & Lifecycle', '/api/v1/tenant/projects', 'CRUD, 10-stage transitions, tasks, QA'],
            ['Billing', '/api/v1/tenant/billing', 'Plans, subscribe, Razorpay verify, GST invoices'],
            ['Analytics', '/api/v1/tenant/analytics', 'Overview, project metrics, CSV export'],
            ['Collaboration', '/api/v1/tenant/chat | /support | /calendar', 'Chat, tickets, calendar events'],
            ['Users & RBAC', '/api/v1/tenant/users | /roles | /teams', 'Invitations, RBAC, departments'],
          ],
        },
      },
      {
        heading: 'Admin & Webhooks',
        table: {
          headers: ['Module', 'Base Prefix', 'Capabilities'],
          rows: [
            ['Companies & Users', '/api/v1/admin/companies', 'Create, status, archive/restore, user roles'],
            ['Plans & Limits', '/api/v1/admin/plans', 'Create, update, status, features, limits'],
            ['Billing & Subs', '/api/v1/admin/subscriptions | /billing', 'Subscriptions, invoices, lifecycle jobs'],
            ['Analytics', '/api/v1/admin/analytics', 'Platform revenue/usage overview & CSV'],
            ['Razorpay Webhook', '/api/v1/webhooks/razorpay', 'HMAC-SHA256 verified idempotent events'],
          ],
        },
      },
    ],
  },
];

export default function DocsPage() {
  const [activeId, setActiveId] = useState(DOC_SECTIONS[0].id);
  const [search, setSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return DOC_SECTIONS;
    return DOC_SECTIONS.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.blocks.some((b) => b.heading.toLowerCase().includes(q))
    );
  }, [search]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const s of filteredSections) {
      if (!map.has(s.category)) map.set(s.category, []);
      map.get(s.category).push(s);
    }
    return Array.from(map.entries());
  }, [filteredSections]);

  const activeSection =
    DOC_SECTIONS.find((s) => s.id === activeId) || filteredSections[0] || DOC_SECTIONS[0];

  const activeIndex = DOC_SECTIONS.findIndex((s) => s.id === activeSection.id);
  const prevSection = activeIndex > 0 ? DOC_SECTIONS[activeIndex - 1] : null;
  const nextSection =
    activeIndex >= 0 && activeIndex < DOC_SECTIONS.length - 1 ? DOC_SECTIONS[activeIndex + 1] : null;

  const copyCode = (text, key) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const renderSidebarContent = (onSelect) => (
    <div className="space-y-6">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search docs..."
          className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
        />
      </div>

      {grouped.length === 0 ? (
        <p className="text-xs text-slate-500 px-2">No matching sections.</p>
      ) : (
        grouped.map(([category, items]) => (
          <div key={category}>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-2 mb-2">
              {category}
            </p>
            <div className="space-y-1">
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === activeSection.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveId(item.id);
                      onSelect?.();
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-sm transition ${
                      isActive
                        ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-medium'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span className="truncate">{item.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-16 border-b border-slate-800 bg-slate-950/90 backdrop-blur px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-900"
            aria-label="Open docs navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center">
              <Box className="w-4 h-4" />
            </div>
            <span className="font-semibold text-slate-100">ProjectHub</span>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
              Docs
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </Link>
          <Link
            to="/login"
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
          >
            Tenant Login
          </Link>
          <Link
            to="/admin/login"
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
          >
            Admin Panel
          </Link>
        </div>
      </header>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-slate-950 border-r border-slate-800 p-5 overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-semibold text-slate-100">Documentation</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200"
                aria-label="Close docs navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Grid */}
      <div className="max-w-7xl w-full mx-auto flex-1 flex gap-8 px-4 sm:px-6 py-8">
        <aside className="hidden lg:block w-72 flex-shrink-0">
          <div className="sticky top-24">{renderSidebarContent()}</div>
        </aside>

        <main className="flex-1 min-w-0 max-w-3xl space-y-8">
          <div className="border-b border-slate-800 pb-6">
            <div className="flex items-center gap-2 text-xs font-medium text-indigo-400 mb-2">
              <span>{activeSection.category}</span>
              <ChevronRight className="w-3.5 h-3.5" />
              <span>{activeSection.title}</span>
            </div>
            <h1 className="text-3xl font-bold text-slate-100">{activeSection.title}</h1>
            <p className="text-slate-400 mt-2 leading-relaxed">{activeSection.summary}</p>
          </div>

          {activeSection.blocks.map((block, bIdx) => (
            <section key={block.heading} id={`blk-${bIdx}`} className="space-y-4">
              <h2 className="text-xl font-semibold text-slate-100">{block.heading}</h2>

              {block.paragraphs?.map((p, pIdx) => (
                <p key={pIdx} className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  {p}
                </p>
              ))}

              {block.list && (
                <ul className="space-y-2 list-disc list-inside text-sm text-slate-300 bg-slate-900/50 border border-slate-800 rounded-xl p-4">
                  {block.list.map((li, lIdx) => (
                    <li key={lIdx}>{li}</li>
                  ))}
                </ul>
              )}

              {block.table && (
                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/40">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-900 text-slate-400 text-xs uppercase">
                      <tr>
                        {block.table.headers.map((h) => (
                          <th key={h} className="px-4 py-3 font-medium">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300">
                      {block.table.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-4 py-3 ${cIdx === 0 ? 'font-medium text-slate-100' : ''}`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {block.code && (
                <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2 bg-slate-900/90 border-b border-slate-800 text-xs text-slate-400">
                    <span>Snippet</span>
                    <button
                      type="button"
                      onClick={() => copyCode(block.code, `${activeSection.id}-${bIdx}`)}
                      className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white"
                    >
                      {copiedKey === `${activeSection.id}-${bIdx}` ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-4 text-xs sm:text-sm text-indigo-200 overflow-x-auto font-mono leading-relaxed">
                    <code>{block.code}</code>
                  </pre>
                </div>
              )}
            </section>
          ))}

          {/* Prev / Next Navigation */}
          <div className="pt-8 border-t border-slate-800 flex items-center justify-between gap-4">
            {prevSection ? (
              <button
                type="button"
                onClick={() => setActiveId(prevSection.id)}
                className="px-4 py-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-left"
              >
                <span className="block text-[11px] text-slate-500">Previous</span>
                <span className="text-sm font-medium text-slate-200">{prevSection.title}</span>
              </button>
            ) : (
              <div />
            )}
            {nextSection && (
              <button
                type="button"
                onClick={() => setActiveId(nextSection.id)}
                className="px-4 py-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-indigo-500/40 text-right"
              >
                <span className="block text-[11px] text-slate-500">Next</span>
                <span className="text-sm font-medium text-indigo-300">{nextSection.title}</span>
              </button>
            )}
          </div>
        </main>

        {/* Right TOC */}
        <aside className="hidden xl:block w-56 flex-shrink-0">
          <div className="sticky top-24 border-l border-slate-800 pl-4 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              On This Page
            </p>
            {activeSection.toc.map((t, i) => (
              <a
                key={t}
                href={`#blk-${i}`}
                className="block text-xs text-slate-400 hover:text-indigo-300 py-1"
              >
                {t}
              </a>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
