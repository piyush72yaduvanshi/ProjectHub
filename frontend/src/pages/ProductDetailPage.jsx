import React, { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { publicSiteService } from '../api/tenantApi';
import {
  Cpu,
  Layers,
  Sparkles,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Activity,
  Copy,
  Check,
  Download,
  Box,
} from 'lucide-react';

const LIFECYCLE_STAGES = [
  'INTAKE',
  'QUOTATION',
  'STUDY',
  'DOCUMENTATION',
  'DESIGN',
  'VERIFICATION',
  'PUBLICATION',
  'EXECUTION',
  'QA',
  'DELIVERED',
];

export default function ProductDetailPage() {
  const { slug = 'core-engine' } = useParams();
  const [stats, setStats] = useState(null);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [specForm, setSpecForm] = useState({
    projectName: 'ProjectHub Core API',
    version: 'v2.4.0',
    baseUrl: 'https://api.projecthub.local/api/v1',
    owner: 'Engineering Team',
  });
  const [copiedMd, setCopiedMd] = useState(false);

  const loadLive = useCallback(async () => {
    setLoading(true);
    try {
      const apiBase = (import.meta.env.VITE_API_URL||import.meta.env.VITE_API_BASE_URL||(import.meta.env.PROD?'/api/v1':'http://localhost:5000/api/v1'));
      const [statsRes, healthRes] = await Promise.all([
        publicSiteService.getPlatformStats().catch(() => null),
        fetch(`${apiBase.replace(/\/+$/, '')}/health`)
          .then((r) => r.json())
          .catch(() => null),
      ]);
      if (statsRes?.success) setStats(statsRes.data?.stats || null);
      if (healthRes) setHealth(healthRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLive();
  }, [loadLive]);

  const generatedMarkdown = `# ${specForm.projectName} (${specForm.version})

> Maintained by **${specForm.owner}** | Base URL: \`${specForm.baseUrl}\`

## Live Platform Snapshot
- Active Workspaces: ${stats?.activeCompanies ?? 0}
- Managed Projects: ${stats?.totalProjects ?? 0}
- Living Documents: ${stats?.totalDocuments ?? 0}

## Core Endpoints
- \`GET ${specForm.baseUrl}/health/ready\` — Database, Redis & MinIO readiness
- \`GET ${specForm.baseUrl}/tenant/projects\` — Tenant-isolated project list
- \`POST ${specForm.baseUrl}/webhooks/razorpay\` — HMAC-SHA256 verified billing events
`;

  const downloadMarkdown = () => {
    const blob = new Blob([generatedMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${specForm.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const meta = {
    'core-engine': {
      title: 'Core Engine',
      subtitle: 'High-throughput Fastify 5 + PostgreSQL + Redis + MinIO runtime with live telemetry.',
      icon: Cpu,
      ctaTo: '/workspace/dashboard',
      ctaLabel: 'Open Workspace Dashboard',
    },
    'planning-hub': {
      title: 'Planning Hub',
      subtitle: '10-stage project lifecycle, milestones, task dependencies, and QA gates backed by PostgreSQL.',
      icon: Layers,
      ctaTo: '/workspace/projects',
      ctaLabel: 'Open Projects & Tasks',
    },
    'docs-generator': {
      title: 'Docs Generator',
      subtitle: 'Living Markdown specifications & auto-synced OpenAPI contracts.',
      icon: Sparkles,
      ctaTo: '/docs',
      ctaLabel: 'Open Full Docs Portal',
    },
  }[slug] || {
    title: 'Core Engine',
    subtitle: 'High-throughput Fastify 5 + PostgreSQL + Redis + MinIO runtime.',
    icon: Cpu,
    ctaTo: '/workspace/dashboard',
    ctaLabel: 'Open Workspace Dashboard',
  };

  const Icon = meta.icon;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex flex-col">
      <header className="h-16 border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2 text-slate-100 font-semibold">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center">
              <Box className="w-4 h-4" />
            </div>
            <span>ProjectHub</span>
          </Link>
          <span className="text-slate-600">/</span>
          <span className="text-sm text-indigo-300 font-medium">{meta.title}</span>
        </div>
        <div className="flex items-center gap-2.5">
          {[
            ['core-engine', 'Core Engine'],
            ['planning-hub', 'Planning Hub'],
            ['docs-generator', 'Docs Generator'],
          ].map(([key, label]) => (
            <Link
              key={key}
              to={`/products/${key}`}
              className={`hidden sm:inline-flex px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                slug === key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {label}
            </Link>
          ))}
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </Link>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-4 bg-slate-900/70 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center">
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-100">{meta.title}</h1>
              <p className="text-sm text-slate-400 mt-1">{meta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadLive}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Live Data
            </button>
            <Link
              to={meta.ctaTo}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
            >
              <span>{meta.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* CORE ENGINE VIEW */}
        {slug === 'core-engine' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                ['PostgreSQL', health?.services?.database || 'checking'],
                ['Redis Cache', health?.services?.redis || 'checking'],
                ['MinIO S3', health?.services?.storage || 'checking'],
                ['API Requests', stats?.apiMetrics?.totalRequests ?? 0],
                ['Avg Latency (ms)', stats?.apiMetrics?.avgResponseTimeMs ?? 0],
                ['5xx Errors', stats?.apiMetrics?.error5xxCount ?? 0],
                ['WebSocket Conns', stats?.websocketConnections ?? 0],
                ['Uptime (sec)', stats?.uptimeSeconds ?? 0],
              ].map(([label, val]) => (
                <div key={label} className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
                  <div className="text-xs text-slate-400 flex items-center justify-between">
                    <span>{label}</span>
                    {val === 'healthy' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  </div>
                  <div className="text-xl font-bold text-slate-100 mt-1 capitalize">{String(val)}</div>
                </div>
              ))}
            </div>

            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Activity className="w-4 h-4 text-emerald-400" />
                Live Database Footprint
              </div>
              <div className="grid sm:grid-cols-3 gap-4 text-sm">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-xs text-slate-400">Active Workspaces</span>
                  <div className="text-2xl font-bold text-indigo-400 mt-1">
                    {stats?.activeCompanies ?? 0}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-xs text-slate-400">Managed Projects</span>
                  <div className="text-2xl font-bold text-emerald-400 mt-1">
                    {stats?.totalProjects ?? 0}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-xs text-slate-400">Tracked Tasks</span>
                  <div className="text-2xl font-bold text-sky-400 mt-1">
                    {stats?.totalTasks ?? 0}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PLANNING HUB VIEW */}
        {slug === 'planning-hub' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                ['Total Projects', stats?.totalProjects ?? 0],
                ['Total Tasks', stats?.totalTasks ?? 0],
                ['Completed Tasks', stats?.completedTasks ?? 0],
                ['QA Test Cases', stats?.totalTestCases ?? 0],
              ].map(([label, val]) => (
                <div key={label} className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
                  <div className="text-xs text-slate-400">{label}</div>
                  <div className="text-2xl font-bold text-slate-100 mt-1">{val}</div>
                </div>
              ))}
            </div>

            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-100">
                10-Stage Lifecycle Pipeline (Live PostgreSQL Counts)
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {LIFECYCLE_STAGES.map((stage, i) => (
                  <div
                    key={stage}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between"
                  >
                    <span className="text-[11px] font-mono text-indigo-400">Stage {i + 1}</span>
                    <span className="text-sm font-semibold text-slate-100 mt-1">{stage}</span>
                    <span className="text-xs text-slate-400 mt-2">
                      {stats?.stages?.[stage] ?? 0} active project(s)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* DOCS GENERATOR VIEW */}
        {slug === 'docs-generator' && (
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-100">
                  Living Markdown Spec Builder
                </h2>
                <span className="text-xs px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300">
                  {stats?.totalDocuments ?? 0} DB Docs Tracked
                </span>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Project Name</label>
                  <input
                    value={specForm.projectName}
                    onChange={(e) => setSpecForm({ ...specForm, projectName: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Version</label>
                    <input
                      value={specForm.version}
                      onChange={(e) => setSpecForm({ ...specForm, version: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Owner Team</label>
                    <input
                      value={specForm.owner}
                      onChange={(e) => setSpecForm({ ...specForm, owner: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">API Base URL</label>
                  <input
                    value={specForm.baseUrl}
                    onChange={(e) => setSpecForm({ ...specForm, baseUrl: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-mono text-slate-300">Generated Spec (.md)</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(generatedMarkdown);
                      setCopiedMd(true);
                      setTimeout(() => setCopiedMd(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    {copiedMd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedMd ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={downloadMarkdown}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .md
                  </button>
                </div>
              </div>
              <pre className="p-4 text-xs text-indigo-200 font-mono overflow-x-auto leading-relaxed flex-1">
                <code>{generatedMarkdown}</code>
              </pre>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
