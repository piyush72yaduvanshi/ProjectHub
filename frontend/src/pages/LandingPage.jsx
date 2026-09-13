import React, { useState } from 'react';
import { 
  Layers, 
  ShieldCheck, 
  FileText, 
  Sparkles, 
  Users, 
  Lock, 
  CheckCircle2, 
  ArrowRight, 
  Workflow, 
  Activity, 
  Eye, 
  ChevronRight, 
  Code2, 
  Server, 
  Terminal, 
  Briefcase, 
  DollarSign, 
  FolderCheck,
  AlertTriangle,
  GitPullRequest,
  BookOpen,
  Zap,
  Globe,
  Star
} from 'lucide-react';

export default function LandingPage() {
  const [activeStage, setActiveStage] = useState(3); // Default to Docs (Stage 4)
  const [activeRole, setActiveRole] = useState('dev_head');

  const STAGES = [
    { id: 0, num: '01', title: 'Lead Intake', role: 'BDE', desc: 'Capture client requirements, budget scope, and initial goals.', color: 'blue', gate: 'Client sign-off on initial RFP' },
    { id: 1, num: '02', title: 'Quotation', role: 'Accounts', desc: 'Line-item costing, currency selection, and margin approval.', color: 'amber', gate: 'Formal financial sign-off before engineering begins' },
    { id: 2, num: '03', title: 'Tech Study', role: 'Dev Head', desc: 'Architecture specs, tech stack feasibility, workload allocation.', color: 'purple', gate: 'Dev Head & Architect blueprint approval' },
    { id: 3, num: '04', title: 'Documentation', role: 'Developers + AI', desc: 'Notion-like collaborative specs for FE, BE, DB and QA.', color: 'cyan', gate: 'Cross-functional spec agreement' },
    { id: 4, num: '05', title: 'Design System', role: 'Design Head', desc: 'Figma prototypes, UI screens, component assets.', color: 'pink', gate: 'Design verification against tech specs' },
    { id: 5, num: '06', title: 'Verification', role: 'Team Leads', desc: 'Pre-flight check across all teams to ensure zero contradictions.', color: 'indigo', gate: '100% resolution of all conflict flags' },
    { id: 6, num: '07', title: 'Published & Locked', role: 'System Gate', desc: 'Specs freeze. Post-publish changes require formal Edit Requests.', color: 'emerald', gate: 'Immutable cryptographic spec freeze' },
    { id: 7, num: '08', title: 'Execution', role: 'Sprint Teams', desc: 'Developers build against frozen, unambiguous specifications.', color: 'orange', gate: 'Sprint milestone completion' },
    { id: 8, num: '09', title: 'QA Testing', role: 'QA Team', desc: 'Rigorous test cases, defect logging, and sign-off checklists.', color: 'rose', gate: 'Zero critical/high severity defects' },
    { id: 9, num: '10', title: 'Delivered (POC)', role: 'Customer', desc: 'Client inspects tokenized read-only progress and final milestone.', color: 'green', gate: 'Client acceptance & sign-off' },
  ];

  const ROLES_PREVIEW = {
    owner: {
      title: 'Owner / Executive Admin',
      badge: 'Company-Wide Visibility',
      desc: 'Real-time birds-eye view of all company projects, SLA health, revenue bottlenecks, and team workloads.',
      metrics: [
        { label: 'Active Projects', val: '24' },
        { label: 'On-Track SLA', val: '98.4%' },
        { label: 'Open Conflicts', val: '2' },
        { label: 'POCs Live', val: '14' },
      ],
      previewSnippet: 'Executive Dashboard: Cross-team performance, stage funnel bottlenecks, and financial quotation health.',
    },
    dev_head: {
      title: 'Dev Head / Principal Architect',
      badge: 'Technical Authority',
      desc: 'Orchestrate tech studies, assign frontend/backend/QA teams based on live capacity, and lock architecture specs.',
      metrics: [
        { label: 'Tech Studies', val: '5 Active' },
        { label: 'Team Capacity', val: '84%' },
        { label: 'API Endpoints', val: '142' },
        { label: 'Unresolved Flags', val: '0' },
      ],
      previewSnippet: 'Technical Study Workspace: Microservice blueprints, DB schema validation, and engineer capacity matrix.',
    },
    developer: {
      title: 'Frontend / Backend Developer',
      badge: 'Laser-Focused Workspace',
      desc: 'Work strictly against frozen documentation. Raise conflict flags if frontend and backend specs contradict.',
      metrics: [
        { label: 'My Specs', val: '12 Pages' },
        { label: 'Tasks in Sprint', val: '6' },
        { label: 'Active Queries', val: '1' },
        { label: 'Locked Status', val: 'Frozen' },
      ],
      previewSnippet: 'Living Docs Editor: Rich markdown, auto-generated REST schemas, and junior dev contradiction flagging.',
    },
    qa: {
      title: 'QA / Lead Tester',
      badge: 'Quality Gatekeeper',
      desc: 'Trace test cases directly back to verified spec sections. Block stage progression until sign-offs pass.',
      metrics: [
        { label: 'Test Suites', val: '18' },
        { label: 'Pass Rate', val: '99.1%' },
        { label: 'Open Defects', val: '3' },
        { label: 'Sign-off Gates', val: 'Ready' },
      ],
      previewSnippet: 'QA Execution Suite: Step-by-step test runs, screenshot attachments, and stage sign-off gates.',
    },
    customer: {
      title: 'External Customer (POC Portal)',
      badge: 'Zero-Leakage Read Only',
      desc: 'Secure, tokenized client portal showing live milestone progress without exposing internal chats or conflicts.',
      metrics: [
        { label: 'Project Phase', val: 'Stage 07' },
        { label: 'Milestone Progress', val: '76%' },
        { label: 'Last Refresh', val: 'Today' },
        { label: 'Internal Chatter', val: 'Hidden' },
      ],
      previewSnippet: 'Customer POC Portal: Token-authenticated progress bar, verified deliverables, and manager-approved releases.',
    },
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-indigo-500 selection:text-white">
      {/* 1. TOP ANNOUNCEMENT BANNER */}
      <div className="bg-gradient-to-r from-indigo-900/60 via-purple-900/40 to-slate-950 border-b border-indigo-500/20 px-4 py-2 text-center text-xs font-medium text-indigo-300 flex items-center justify-center gap-2">
        <Sparkles className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
        <span>Introducing ProjectHub 2.0 — Enterprise documentation meets strict 10-stage lifecycle governance</span>
        <span className="hidden md:inline text-indigo-400 font-semibold underline cursor-pointer hover:text-indigo-200 ml-2">
          Read architecture spec &rarr;
        </span>
      </div>

      {/* 2. NAVIGATION BAR */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-slate-950/80 border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/25 border border-indigo-400/30">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                ProjectHub
              </span>
              <span className="text-[10px] text-indigo-400 tracking-wider font-semibold uppercase -mt-1">
                Lifecycle OS
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm text-slate-400 font-medium">
            <a href="#lifecycle" className="hover:text-slate-100 transition-colors">10-Stage Lifecycle</a>
            <a href="#roles" className="hover:text-slate-100 transition-colors">Role Workspaces</a>
            <a href="#features" className="hover:text-slate-100 transition-colors">Documentation & AI</a>
            <a href="#poc" className="hover:text-slate-100 transition-colors">Customer POC</a>
            <a href="#security" className="hover:text-slate-100 transition-colors">RBAC Security</a>
          </nav>

          <div className="flex items-center gap-3">
            <button 
              onClick={() => alert('Demo login modal: Select any of the 12 roles to test.')}
              className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white transition"
            >
              Sign In
            </button>
            <a 
              href="#lifecycle"
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-md shadow-indigo-600/30 transition flex items-center gap-1.5"
            >
              <span>Explore Platform</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* 3. HERO SECTION */}
      <section className="relative pt-20 pb-24 overflow-hidden border-b border-slate-900">
        {/* Background glow effects */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[800px] h-[350px] bg-gradient-to-tr from-indigo-600/20 via-purple-600/15 to-transparent blur-[120px] pointer-events-none -z-10" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs font-medium text-slate-300 mb-8 shadow-inner">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-slate-400">One Source of Truth</span>
            <span className="text-slate-600">|</span>
            <span className="text-indigo-400 font-semibold">Lead Intake &rarr; Final Delivery</span>
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight max-w-5xl mx-auto leading-[1.1]">
            The Unified Project Lifecycle &amp;{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400 bg-clip-text text-transparent">
              Collaborative Documentation
            </span>{' '}
            Engine
          </h1>

          <p className="mt-6 text-lg sm:text-xl text-slate-400 max-w-3xl mx-auto font-normal leading-relaxed">
            Eliminate fragmented tools. ProjectHub replaces disjointed Notion docs, Jira tickets, and Slack chaos with a strict 
            <strong className="text-slate-200 font-medium"> 10-stage gated pipeline</strong>, role-isolated workspaces for 12 distinct personas, and zero-leakage customer POCs.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <a 
              href="#lifecycle"
              className="px-6 py-3.5 rounded-xl font-semibold text-sm text-white bg-indigo-600 hover:bg-indigo-500 shadow-xl shadow-indigo-600/25 transition-all flex items-center gap-2"
            >
              <span>Explore Interactive Funnel</span>
              <ChevronRight className="w-4 h-4" />
            </a>
            <a 
              href="#roles"
              className="px-6 py-3.5 rounded-xl font-semibold text-sm text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-800 transition-all flex items-center gap-2"
            >
              <Users className="w-4 h-4 text-slate-400" />
              <span>Preview 12 Roles</span>
            </a>
          </div>

          {/* HERO LIVE DASHBOARD PREVIEW WINDOW */}
          <div className="mt-16 relative max-w-5xl mx-auto rounded-2xl border border-slate-800/90 bg-slate-900/60 p-2 shadow-2xl backdrop-blur-xl">
            <div className="rounded-xl border border-slate-800 bg-slate-950/95 overflow-hidden text-left shadow-2xl">
              {/* Window Header */}
              <div className="px-4 py-3 bg-slate-900/70 border-b border-slate-800/80 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-rose-500/80" />
                  <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                  <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
                  <span className="ml-3 font-mono text-xs text-slate-400">
                    projecthub.enterprise / workspace / <span className="text-slate-200">alpha-banking-v2</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> STAGE 07: PUBLISHED (LOCKED)
                  </span>
                </div>
              </div>

              {/* Window Body */}
              <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left col: Project Info & Stepper */}
                <div className="lg:col-span-2 space-y-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-mono text-indigo-400 uppercase tracking-wider">Active Enterprise Project</div>
                      <h3 className="text-xl font-bold text-slate-100 mt-1">Apex FinTech Core Banking API &amp; Web Portal</h3>
                      <p className="text-xs text-slate-400 mt-0.5">Assigned to: Team Lead Vikram &bull; 8 Engineers &bull; 2 QA &bull; Client: Apex Capital</p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-bold text-slate-100">78%</span>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider">Overall Velocity</div>
                    </div>
                  </div>

                  {/* Stage Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono text-slate-400">
                      <span>Pipeline Progress</span>
                      <span className="text-indigo-400">Stage 7 of 10</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-400 rounded-full w-[78%]" />
                    </div>
                  </div>

                  {/* Spec Content Preview */}
                  <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-4 font-mono text-xs space-y-2">
                    <div className="flex items-center justify-between text-slate-400 pb-2 border-b border-slate-800">
                      <span className="flex items-center gap-1.5 text-slate-300">
                        <FileText className="w-3.5 h-3.5 text-indigo-400" />
                        spec/backend_auth_tokens.md
                      </span>
                      <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">Verified &amp; Frozen</span>
                    </div>
                    <p className="text-slate-400 text-[11px] leading-relaxed">
                      <span className="text-indigo-400">POST</span> /api/v1/auth/exchange-session<br />
                      <span className="text-slate-500">// Returns signed JWT + Ed25519 token rotation with 15m expiration.</span>
                    </p>
                  </div>
                </div>

                {/* Right col: AI Spec Assistant Drawer */}
                <div className="rounded-xl bg-indigo-950/20 border border-indigo-500/20 p-4 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-indigo-400 font-semibold text-xs">
                      <Sparkles className="w-4 h-4 text-indigo-300" />
                      <span>AI Spec Integrity Guard</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      "Validated 48 endpoints between Frontend contract and PostgreSQL Prisma Schema. Zero type contradictions found."
                    </p>
                    <div className="space-y-1.5 text-[11px] font-mono text-slate-400">
                      <div className="flex items-center gap-1.5 text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Schema relations aligned
                      </div>
                      <div className="flex items-center gap-1.5 text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Quotation margins locked
                      </div>
                      <div className="flex items-center gap-1.5 text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Customer POC token live
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-indigo-500/20 text-[11px] text-indigo-300 flex items-center justify-between">
                    <span>Audit Trail: Immutable</span>
                    <span className="font-mono text-slate-400">ID #88219</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. THE 10-STAGE LIFECYCLE FUNNEL (INTERACTIVE) */}
      <section id="lifecycle" className="py-24 bg-slate-950 border-b border-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-semibold">Strict Governance</span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-100 mt-2">
              The 10-Stage Project Lifecycle Pipeline
            </h2>
            <p className="text-slate-400 mt-4 text-sm sm:text-base">
              No project advances without formal verification. Technical studies cannot begin without approved quotations, and code execution cannot commence without locked specs.
            </p>
          </div>

          {/* Stepper Buttons */}
          <div className="mt-12 grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
            {STAGES.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => setActiveStage(idx)}
                className={`p-3 rounded-xl text-left border transition-all flex flex-col justify-between ${
                  activeStage === idx 
                    ? 'bg-indigo-900/30 border-indigo-500 text-white shadow-lg shadow-indigo-500/10' 
                    : 'bg-slate-900/40 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <div className="text-[10px] font-mono text-indigo-400 font-bold">{s.num}</div>
                <div className="font-semibold text-xs mt-1 truncate">{s.title}</div>
                <div className="text-[9px] text-slate-500 font-mono mt-1">{s.role}</div>
              </button>
            ))}
          </div>

          {/* Active Stage Detailed Card */}
          <div className="mt-8 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900/80 to-indigo-950/30 border border-slate-800 p-8 shadow-xl">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
              <div className="space-y-4 md:col-span-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <span>STAGE {STAGES[activeStage].num} OF 10</span>
                  <span>&bull;</span>
                  <span>OWNER: {STAGES[activeStage].role}</span>
                </div>
                <h3 className="text-2xl font-bold text-slate-100">{STAGES[activeStage].title}</h3>
                <p className="text-slate-300 text-sm leading-relaxed">{STAGES[activeStage].desc}</p>
                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Mandatory Progression Gate
                  </div>
                  <p className="text-xs text-slate-400">{STAGES[activeStage].gate}</p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/90 border border-slate-800/80 p-5 space-y-3 font-mono text-xs">
                <div className="text-slate-400 text-[11px] border-b border-slate-800 pb-2 flex justify-between">
                  <span>SYSTEM ACTION</span>
                  <span className="text-emerald-400 font-bold">READY</span>
                </div>
                <div className="text-slate-300 text-xs">
                  Role: <span className="text-indigo-400 font-semibold">{STAGES[activeStage].role}</span>
                </div>
                <div className="text-slate-400 text-[11px]">
                  Approval Hook: <span className="text-slate-200">Automatic Audit Log</span>
                </div>
                <div className="text-slate-400 text-[11px]">
                  Post-Stage Lock: <span className="text-emerald-400">Cryptographic Freeze</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. INTERACTIVE 12 ROLE WORKSPACES */}
      <section id="roles" className="py-24 bg-slate-900/30 border-b border-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-semibold">Zero Clutter</span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-100 mt-2">
              12 Dedicated Workspaces Tailored to Every Role
            </h2>
            <p className="text-slate-400 mt-4 text-sm sm:text-base">
              Frontend developers shouldn't wade through billing contracts. Customers shouldn't see junior dev bug queries. ProjectHub automatically shifts navigation, views, and actions based on user identity.
            </p>
          </div>

          {/* Role Tabs */}
          <div className="mt-12 flex flex-wrap justify-center gap-2">
            {[
              { key: 'owner', name: 'Owner / Admin' },
              { key: 'dev_head', name: 'Dev Head / Architect' },
              { key: 'developer', name: 'Developer (FE / BE)' },
              { key: 'qa', name: 'QA / Tester' },
              { key: 'customer', name: 'Customer (POC Portal)' },
            ].map(r => (
              <button
                key={r.key}
                onClick={() => setActiveRole(r.key)}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  activeRole === r.key
                    ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {r.name}
              </button>
            ))}
          </div>

          {/* Role Preview Panel */}
          <div className="mt-8 rounded-2xl bg-slate-950 border border-slate-800 p-8 shadow-2xl">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="space-y-4">
                <span className="px-3 py-1 rounded-full text-xs font-mono bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-semibold">
                  {ROLES_PREVIEW[activeRole].badge}
                </span>
                <h3 className="text-2xl font-bold text-slate-100">{ROLES_PREVIEW[activeRole].title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{ROLES_PREVIEW[activeRole].desc}</p>
                <div className="pt-2 text-xs font-mono text-slate-500">
                  {ROLES_PREVIEW[activeRole].previewSnippet}
                </div>
              </div>

              <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
                {ROLES_PREVIEW[activeRole].metrics.map((m, i) => (
                  <div key={i} className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between">
                    <span className="text-xs text-slate-400 font-medium">{m.label}</span>
                    <span className="text-2xl font-bold text-slate-100 mt-3 font-mono">{m.val}</span>
                  </div>
                ))}

                <div className="col-span-2 sm:col-span-4 p-5 rounded-xl bg-slate-900/40 border border-slate-800/80">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-3">
                    <span className="font-semibold text-slate-300">Authorized Actions for this Role</span>
                    <span className="text-emerald-400 font-mono">RBAC Guard Active</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300 font-mono">
                    <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-indigo-400" /> Granular Section Editing</div>
                    <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-indigo-400" /> Stage Approval &amp; Rejection</div>
                    <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-indigo-400" /> Conflict &amp; Query Flagging</div>
                    <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-indigo-400" /> Isolated Chat Channel</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. BENTO GRID FEATURES (SUPERPOWERS) */}
      <section id="features" className="py-24 bg-slate-950 border-b border-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-semibold">Engineered for Accuracy</span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-100 mt-2">
              Features That Keep Engineering Teams Aligned
            </h2>
            <p className="text-slate-400 mt-4 text-sm sm:text-base">
              Eliminate contradiction bugs before writing a single line of application code.
            </p>
          </div>

          <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Bento Card 1: AI Doc Assistant */}
            <div className="rounded-2xl bg-slate-900/50 border border-slate-800 p-6 flex flex-col justify-between hover:border-slate-700 transition">
              <div>
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center mb-4">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-100">AI Documentation Assistant</h3>
                <p className="text-slate-400 text-xs mt-2 leading-relaxed">
                  Draft technical specifications, generate Swagger API contracts, summarize scope changes, and auto-detect contradictions between frontend wireframes and backend data models.
                </p>
              </div>
              <div className="mt-6 font-mono text-[11px] text-indigo-400 bg-indigo-950/30 p-3 rounded-lg border border-indigo-500/20">
                &gt; AI Check: 0 Spec Mismatches Found
              </div>
            </div>

            {/* Bento Card 2: Post-Publish Freeze & Conflict Flags */}
            <div className="rounded-2xl bg-slate-900/50 border border-slate-800 p-6 flex flex-col justify-between hover:border-slate-700 transition">
              <div>
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mb-4">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-100">Immutable Spec Freeze</h3>
                <p className="text-slate-400 text-xs mt-2 leading-relaxed">
                  Once published at Stage 07, documents are cryptographically locked. Developers build with peace of mind. Scope adjustments require formal Manager edit requests and audit logging.
                </p>
              </div>
              <div className="mt-6 font-mono text-[11px] text-emerald-400 bg-emerald-950/30 p-3 rounded-lg border border-emerald-500/20">
                &gt; Spec Version 2.4 (Locked &amp; Verified)
              </div>
            </div>

            {/* Bento Card 3: Zero-Leakage Customer POC */}
            <div id="poc" className="rounded-2xl bg-slate-900/50 border border-slate-800 p-6 flex flex-col justify-between hover:border-slate-700 transition">
              <div>
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center mb-4">
                  <Eye className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-100">Tokenized Customer POC</h3>
                <p className="text-slate-400 text-xs mt-2 leading-relaxed">
                  Provide clients with a clean, branded progress tracker via secret expiration tokens. Internal task debates, junior dev conflicts, and financial margins remain completely invisible.
                </p>
              </div>
              <div className="mt-6 font-mono text-[11px] text-purple-400 bg-purple-950/30 p-3 rounded-lg border border-purple-500/20">
                &gt; Token: /poc/live-token-exp-24h
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. CTA & ENTERPRISE FOOTER */}
      <section className="py-20 bg-gradient-to-b from-slate-950 to-indigo-950/30 text-center border-b border-slate-900">
        <div className="max-w-4xl mx-auto px-4">
          <h2 className="text-3xl sm:text-5xl font-extrabold text-slate-100 tracking-tight">
            Ready to bring strict lifecycle governance to your projects?
          </h2>
          <p className="text-slate-400 mt-4 text-base max-w-2xl mx-auto">
            Experience how modern software houses achieve 0% spec contradiction and 100% on-time delivery with ProjectHub.
          </p>
          <div className="mt-8 flex justify-center gap-4">
            <button 
              onClick={() => alert('Welcome to ProjectHub! You can now log in and explore role-based dashboards.')}
              className="px-6 py-3 rounded-xl font-semibold text-sm text-white bg-indigo-600 hover:bg-indigo-500 shadow-xl shadow-indigo-600/30 transition"
            >
              Get Started with ProjectHub
            </button>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-slate-950 py-12 text-xs text-slate-500 border-t border-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
              <Layers className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-slate-300">ProjectHub Lifecycle OS</span>
          </div>
          <div className="flex gap-6">
            <a href="#lifecycle" className="hover:text-slate-400 transition">10 Stages</a>
            <a href="#roles" className="hover:text-slate-400 transition">12 Roles</a>
            <a href="#features" className="hover:text-slate-400 transition">AI Docs</a>
            <a href="#poc" className="hover:text-slate-400 transition">Customer POC</a>
          </div>
          <div>&copy; 2026 ProjectHub Technologies. Enterprise Edition.</div>
        </div>
      </footer>
    </div>
  );
}
