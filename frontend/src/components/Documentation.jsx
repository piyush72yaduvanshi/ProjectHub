import React, { useState } from 'react';
import { 
  Search, 
  Copy, 
  Check, 
  ChevronRight, 
  Terminal, 
  BookOpen, 
  Hash,
  Sparkles
} from 'lucide-react';

export default function Documentation() {
  const [copied, setCopied] = useState(false);
  const [activeCategory, setActiveCategory] = useState('Service Provisioning');

  const codeSnippet = `// yourdomain.config.ts
import { defineConfig } from '@yourdomain/core';

export default defineConfig({
  project: 'apex-engine',
  version: '2.4.0',
  runtime: {
    replicas: 3,
    autoScale: true,
    region: 'us-east-1',
  },
  docs: {
    livingSpecs: true,
    enforceContracts: true,
  },
});`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(codeSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const categories = [
    { title: 'Getting Started', items: ['Introduction', 'Installation', 'Quickstart Guide'] },
    { title: 'Core Concepts', items: ['Architecture Overview', 'Service Provisioning', 'Stateful Storage'] },
    { title: 'API & Schemas', items: ['REST Reference', 'GraphQL Schema', 'Webhooks'] },
  ];

  return (
    <section id="documentation" className="py-24 sm:py-28 bg-slate-50/70 border-t border-slate-200/80 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <span className="text-xs font-mono uppercase tracking-widest text-indigo-700 font-bold bg-indigo-50 px-3.5 py-1.5 rounded-full border border-indigo-200/80 shadow-2xs">
            Developer Experience
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-950 mt-4">
            Documentation that stays useful.
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed font-normal">
            Create, organize, and maintain documentation effortlessly. Keep specifications, API references, and architecture blueprints permanently synchronized with your actual code.
          </p>
        </div>

        {/* Premium Documentation UI Preview with Classy Shadows */}
        <div className="rounded-2xl border border-slate-200/90 bg-white shadow-2xl shadow-indigo-950/5 overflow-hidden">
          {/* Docs Header Bar */}
          <div className="px-5 py-3.5 bg-slate-900 text-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-rose-500" />
                <span className="w-3 h-3 rounded-full bg-amber-500" />
                <span className="w-3 h-3 rounded-full bg-emerald-500" />
              </div>
              <div className="text-xs font-mono text-slate-400 hidden sm:inline">
                docs.yourdomain.dev / <span className="text-white font-semibold font-sans">v2.4 (Latest)</span>
              </div>
            </div>

            {/* Docs Search Bar */}
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                readOnly
                placeholder="Search documentation..."
                className="w-full pl-9 pr-12 py-1.5 rounded-lg border border-slate-700 bg-slate-800/90 text-xs text-slate-100 placeholder-slate-400 focus:outline-hidden focus:border-indigo-500"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-700 text-slate-300 border border-slate-600">
                ⌘K
              </span>
            </div>
          </div>

          {/* Docs Layout Grid: Left Sidebar + Center Article + Right TOC */}
          <div className="grid grid-cols-1 md:grid-cols-12 min-h-[480px]">
            {/* Left Categories Sidebar */}
            <aside className="hidden md:block md:col-span-3 border-r border-slate-200/80 bg-slate-50/60 p-5 space-y-6">
              {categories.map((cat, idx) => (
                <div key={idx} className="space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-bold px-2">
                    {cat.title}
                  </div>
                  <div className="space-y-1">
                    {cat.items.map((item, iIdx) => {
                      const isActive = activeCategory === item;
                      return (
                        <button
                          key={iIdx}
                          onClick={() => setActiveCategory(item)}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                            isActive
                              ? 'bg-indigo-50 text-indigo-900 font-bold border border-indigo-200/70 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </aside>

            {/* Center Article Content */}
            <main className="col-span-1 md:col-span-6 lg:col-span-6 p-6 sm:p-8 space-y-6 bg-white">
              {/* Breadcrumbs */}
              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                <span>Docs</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                <span>Core Concepts</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                <span className="text-indigo-700 font-bold bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200/60">
                  {activeCategory}
                </span>
              </div>

              <div>
                <h3 className="text-2xl font-extrabold text-slate-950 tracking-tight">
                  Configuring {activeCategory}
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed font-normal">
                  Learn how to declare services, lock architecture parameters, and ensure that every deployment satisfies your project specification rules.
                </p>
              </div>

              {/* Notice / Tip Box with classy styling */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-50/90 to-blue-50/70 border border-indigo-200/80 text-xs text-indigo-950 leading-relaxed flex items-start gap-3 shadow-2xs">
                <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-indigo-900 font-semibold">Pro Tip:</strong> Enabling{' '}
                  <code className="px-1.5 py-0.5 rounded bg-indigo-100/80 text-indigo-950 font-mono text-[11px] font-bold">
                    enforceContracts
                  </code>{' '}
                  automatically validates database migrations against living schemas on pull requests.
                </div>
              </div>

              {/* Code Snippet with Copy Button and Obsidian syntax highlight */}
              <div className="rounded-xl border border-slate-800 bg-[#090D16] text-slate-200 overflow-hidden shadow-sm">
                <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 text-xs font-mono text-slate-400">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-3.5 h-3.5 text-sky-400" />
                    <span className="text-slate-200 font-semibold">yourdomain.config.ts</span>
                  </div>
                  <button
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors text-[11px] font-medium cursor-pointer"
                    aria-label="Copy code to clipboard"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-400 font-semibold">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-slate-400" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>

                <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto text-slate-300">
                  <code>
                    <span className="text-slate-500">// yourdomain.config.ts</span>{'\n'}
                    <span className="text-violet-400 font-bold">import</span> {'{ defineConfig }'} <span className="text-violet-400 font-bold">from</span> <span className="text-emerald-300">'@yourdomain/core'</span>;{'\n\n'}
                    <span className="text-violet-400 font-bold">export default</span> <span className="text-sky-300 font-semibold">defineConfig</span>({'{'}{'\n'}
                    {'  '}<span className="text-slate-300">project</span>: <span className="text-emerald-300">'apex-engine'</span>,{'\n'}
                    {'  '}<span className="text-slate-300">version</span>: <span className="text-emerald-300">'2.4.0'</span>,{'\n'}
                    {'  '}<span className="text-slate-300">runtime</span>: {'{'}{'\n'}
                    {'    '}<span className="text-slate-300">replicas</span>: <span className="text-amber-300 font-bold">3</span>,{'\n'}
                    {'    '}<span className="text-slate-300">autoScale</span>: <span className="text-indigo-400 font-bold">true</span>,{'\n'}
                    {'    '}<span className="text-slate-300">region</span>: <span className="text-emerald-300">'us-east-1'</span>,{'\n'}
                    {'  '}{'}'},{'\n'}
                    {'  '}<span className="text-slate-300">docs</span>: {'{'}{'\n'}
                    {'    '}<span className="text-slate-300">livingSpecs</span>: <span className="text-indigo-400 font-bold">true</span>,{'\n'}
                    {'    '}<span className="text-slate-300">enforceContracts</span>: <span className="text-indigo-400 font-bold">true</span>,{'\n'}
                    {'  '}{'}'},{'\n'}
                    {'}'});
                  </code>
                </pre>
              </div>
            </main>

            {/* Right Table of Contents Sidebar */}
            <aside className="hidden lg:block lg:col-span-3 border-l border-slate-200/80 bg-slate-50/40 p-6 space-y-4">
              <div className="text-xs font-mono uppercase tracking-wider text-slate-500 font-bold flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-slate-400" />
                <span>On this page</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-600">
                <li className="text-indigo-700 font-bold pl-2.5 border-l-2 border-indigo-600 cursor-pointer">
                  Overview &amp; Purpose
                </li>
                <li className="hover:text-slate-950 pl-2.5 cursor-pointer transition-colors">
                  Prerequisites
                </li>
                <li className="hover:text-slate-950 pl-2.5 cursor-pointer transition-colors">
                  Runtime Configuration
                </li>
                <li className="hover:text-slate-950 pl-2.5 cursor-pointer transition-colors">
                  Contract Enforcement
                </li>
                <li className="hover:text-slate-950 pl-2.5 cursor-pointer transition-colors">
                  Verification Checklist
                </li>
              </ul>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
}
