import React, { useState } from 'react';
import { 
  Terminal, 
  Layers, 
  CheckCircle2, 
  Clock, 
  FileText, 
  ShieldCheck, 
  Cpu, 
  ExternalLink,
  GitBranch,
  ChevronRight,
  Plus,
  Zap,
  Activity,
  ArrowUpRight
} from 'lucide-react';

export default function ProductPreview() {
  const [activeTab, setActiveTab] = useState('overview');

  const tasks = [
    { title: 'Migrate auth service to edge workers', status: 'In Review', priority: 'High', branch: 'feat/auth-edge', color: 'bg-amber-500/10 text-amber-800 border-amber-500/20' },
    { title: 'Update OpenAPI documentation schema v3.2', status: 'Completed', priority: 'Medium', branch: 'docs/openapi-v3', color: 'bg-emerald-500/10 text-emerald-800 border-emerald-500/20' },
    { title: 'Setup automated regression test suite', status: 'In Progress', priority: 'High', branch: 'test/regression-ci', color: 'bg-indigo-500/10 text-indigo-800 border-indigo-500/20' },
  ];

  return (
    <section className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto pb-24">
      {/* Outer Floating Card with classy double border and ambient shadow */}
      <div className="relative rounded-2xl border border-slate-200/90 bg-white shadow-2xl shadow-indigo-950/10 p-2 sm:p-3 transition-all duration-300 hover:shadow-3xl hover:shadow-indigo-950/15">
        
        {/* Subtle Ambient Backlight */}
        <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-500/20 via-indigo-500/20 to-violet-500/20 rounded-2xl blur-lg opacity-40 -z-10 group-hover:opacity-75 transition duration-500" />

        {/* Browser / Shell Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-slate-200 rounded-t-xl text-xs font-mono">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-rose-500 inline-block" />
            <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
            <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
            <span className="ml-3 text-slate-400 hidden sm:inline">console.yourdomain.dev / workspace /</span>
            <span className="text-white font-semibold font-sans">core-engine-v2</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Healthy • Production v2.4
            </span>
          </div>
        </div>

        {/* Dashboard Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[540px] bg-slate-50/50 rounded-b-xl overflow-hidden">
          {/* Inner Sidebar */}
          <aside className="hidden md:flex flex-col lg:col-span-3 border-r border-slate-200/80 bg-white p-4 justify-between">
            <div className="space-y-4">
              {/* Workspace Switcher */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center font-bold text-xs shadow-sm">
                    Y
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 leading-none">YourDomain HQ</div>
                    <div className="text-[10px] text-indigo-600 font-mono mt-0.5 font-semibold">Enterprise Tier</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              {/* Navigation Items */}
              <div className="space-y-1 text-xs font-medium text-slate-600">
                <div className="text-[10px] uppercase font-mono tracking-wider text-slate-400 px-2 py-1 font-semibold">
                  Workspace
                </div>
                {[
                  { id: 'overview', label: 'Project Overview', icon: Layers },
                  { id: 'tasks', label: 'Tasks & Sprints', icon: CheckCircle2, badge: '8', badgeColor: 'bg-indigo-100 text-indigo-800' },
                  { id: 'docs', label: 'Living Docs', icon: FileText, badge: 'Synced', badgeColor: 'bg-emerald-100 text-emerald-800' },
                  { id: 'runtime', label: 'Runtime Health', icon: Cpu },
                ].map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-all text-left cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-indigo-50 to-blue-50 text-indigo-900 font-bold border border-indigo-200/80 shadow-2xs'
                          : 'hover:bg-slate-100/70 hover:text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                        <span>{item.label}</span>
                      </div>
                      {item.badge && (
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono font-bold ${item.badgeColor || 'bg-slate-100 text-slate-600'}`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* User Profile Bar */}
            <div className="pt-4 border-t border-slate-200/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold">
                  SC
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Sarah Chen</div>
                  <div className="text-[10px] text-slate-500 font-medium">Tech Lead</div>
                </div>
              </div>
              <Activity className="w-3.5 h-3.5 text-slate-400" />
            </div>
          </aside>

          {/* Main Dashboard Workspace */}
          <main className="lg:col-span-9 p-4 sm:p-6 space-y-6 flex flex-col justify-between">
            {/* Top Bar inside Canvas */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
              <div>
                <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2.5">
                  <span>Core Engine Service</span>
                  <span className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2.5 py-0.5 rounded-md shadow-2xs">
                    v2.4.0
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">Microservice infrastructure, automated builds, and documentation</p>
              </div>
              <div className="flex items-center gap-2">
                <button className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg shadow-2xs flex items-center gap-1.5 transition-colors">
                  <GitBranch className="w-3.5 h-3.5 text-indigo-600" />
                  <span>main (2 ahead)</span>
                </button>
                <button className="px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-lg shadow-sm shadow-indigo-600/20 flex items-center gap-1.5 transition-all">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Deploy Build</span>
                </button>
              </div>
            </div>

            {/* 3 Metric Cards with classy colored top accent stripes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Metric 1 */}
              <div className="relative p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm overflow-hidden group hover:border-blue-300 transition-all">
                <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-blue-500 to-cyan-500" />
                <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wider flex items-center justify-between font-semibold">
                  <span>Pipeline Velocity</span>
                  <Zap className="w-3.5 h-3.5 text-blue-600" />
                </div>
                <div className="text-2xl font-extrabold text-slate-900 mt-2 font-mono">99.98%</div>
                <div className="text-xs text-emerald-700 font-medium mt-1.5 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>+4.2% faster than target</span>
                </div>
              </div>

              {/* Metric 2 */}
              <div className="relative p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm overflow-hidden group hover:border-indigo-300 transition-all">
                <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-indigo-500 to-violet-500" />
                <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wider flex items-center justify-between font-semibold">
                  <span>Verified Specs</span>
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                </div>
                <div className="text-2xl font-extrabold text-slate-900 mt-2 font-mono">42 / 42</div>
                <div className="text-xs text-indigo-700 font-medium mt-1.5 flex items-center gap-1">
                  <span>100% contracts frozen</span>
                </div>
              </div>

              {/* Metric 3 */}
              <div className="relative p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm overflow-hidden group hover:border-amber-300 transition-all">
                <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-amber-500 to-orange-500" />
                <div className="text-[11px] font-mono text-slate-500 uppercase tracking-wider flex items-center justify-between font-semibold">
                  <span>Build Duration</span>
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                </div>
                <div className="text-2xl font-extrabold text-slate-900 mt-2 font-mono">1.4s</div>
                <div className="text-xs text-slate-500 mt-1.5 font-mono">Parallel edge cache</div>
              </div>
            </div>

            {/* Split Content: Tasks on Left, Docs & Live Terminal on Right */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Task Section */}
              <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-xs space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-900 pb-2 border-b border-slate-100">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                    Active Sprint Milestones
                  </span>
                  <span className="text-[11px] font-mono text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded font-semibold border border-indigo-100">
                    Sprint 14
                  </span>
                </div>

                <div className="space-y-2">
                  {tasks.map((t, idx) => (
                    <div key={idx} className="p-2.5 rounded-lg border border-slate-100 bg-slate-50/60 hover:bg-white hover:border-slate-200 transition-all">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                        <span className="truncate max-w-[190px]">{t.title}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${t.color}`}>
                          {t.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 text-[10px] font-mono text-slate-400">
                        <GitBranch className="w-3 h-3 text-slate-400" />
                        <span>{t.branch}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Spec & Documentation Code Block with classy syntax styling */}
              <div className="p-4 rounded-xl bg-[#090D16] text-slate-200 border border-slate-800 shadow-sm space-y-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs font-mono text-slate-400 pb-2 border-b border-slate-800">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <Terminal className="w-3.5 h-3.5 text-sky-400" />
                    spec/runtime-deploy.yaml
                  </span>
                  <span className="text-[10px] text-emerald-400 bg-emerald-950/60 border border-emerald-700/60 px-2 py-0.5 rounded font-semibold">
                    Synced &bull; v2.4
                  </span>
                </div>

                <pre className="font-mono text-[11px] leading-relaxed overflow-x-auto py-1 text-slate-300">
                  <code>
                    <span className="text-violet-400 font-bold">version</span>: <span className="text-emerald-300">'2.4'</span>{'\n'}
                    <span className="text-violet-400 font-bold">services</span>:{'\n'}
                    {'  '}<span className="text-sky-300 font-semibold">core-engine</span>:{'\n'}
                    {'    '}<span className="text-slate-400">image</span>: <span className="text-emerald-300">yourdomain/engine:v2.4</span>{'\n'}
                    {'    '}<span className="text-slate-400">replicas</span>: <span className="text-amber-300">4</span>{'\n'}
                    {'    '}<span className="text-slate-400">deploy</span>:{'\n'}
                    {'      '}<span className="text-slate-400">strategy</span>: <span className="text-sky-200">rolling-update</span>{'\n'}
                    {'      '}<span className="text-slate-400">healthcheck</span>: <span className="text-emerald-300">/healthz</span>
                  </code>
                </pre>

                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="text-slate-400">Architecture verification passed</span>
                  <span className="text-indigo-400 hover:text-indigo-300 cursor-pointer flex items-center gap-1 font-sans font-medium">
                    View docs <ExternalLink className="w-3 h-3" />
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Activity Bar */}
            <div className="p-3 rounded-lg bg-white border border-slate-200/80 flex flex-wrap items-center justify-between text-xs text-slate-600 gap-2 shadow-2xs">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                <span className="font-bold text-slate-900">Recent Activity:</span>
                <span className="text-slate-500 truncate max-w-xs sm:max-w-md">
                  Sarah Chen merged PR #142 into <span className="font-mono text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded font-semibold border border-indigo-100">main</span> (8m ago)
                </span>
              </div>
              <span className="text-[11px] font-mono text-indigo-600 hover:text-indigo-700 hover:underline cursor-pointer font-bold flex items-center gap-1">
                Full Audit Trail <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </main>
        </div>
      </div>
    </section>
  );
}
