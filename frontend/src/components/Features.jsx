import React from 'react';
import { CalendarDays, BookOpen, Users2, ArrowUpRight, Check } from 'lucide-react';

export default function Features() {
  const featureList = [
    {
      icon: CalendarDays,
      iconGradient: 'bg-gradient-to-br from-blue-600 to-sky-500 shadow-blue-500/25',
      topLine: 'bg-gradient-to-r from-blue-500 to-sky-500',
      hoverBorder: 'group-hover:border-blue-300',
      checkColor: 'text-blue-600',
      tagColor: 'text-blue-700 bg-blue-50 border-blue-200/60',
      tag: 'Strategic Roadmap',
      title: 'Planning',
      desc: 'Plan projects, tasks, milestones, and workflows in one place with zero ambiguity.',
      highlights: [
        'Sprint and milestone roadmaps',
        'Automated task dependency graphs',
        'Workload capacity & risk alerts'
      ]
    },
    {
      icon: BookOpen,
      iconGradient: 'bg-gradient-to-br from-indigo-600 to-violet-600 shadow-indigo-500/25',
      topLine: 'bg-gradient-to-r from-indigo-500 to-violet-500',
      hoverBorder: 'group-hover:border-indigo-300',
      checkColor: 'text-indigo-600',
      tagColor: 'text-indigo-700 bg-indigo-50 border-indigo-200/60',
      tag: 'Living Specs',
      title: 'Documentation',
      desc: 'Create clear, searchable documentation for your team and users that never gets outdated.',
      highlights: [
        'Markdown-native spec editor',
        'Auto-updating API schema sync',
        'Cryptographic spec locking'
      ]
    },
    {
      icon: Users2,
      iconGradient: 'bg-gradient-to-br from-teal-600 to-emerald-500 shadow-teal-500/25',
      topLine: 'bg-gradient-to-r from-teal-500 to-emerald-500',
      hoverBorder: 'group-hover:border-teal-300',
      checkColor: 'text-teal-600',
      tagColor: 'text-teal-700 bg-teal-50 border-teal-200/60',
      tag: 'Role Isolation',
      title: 'Collaboration',
      desc: 'Keep your team aligned and move projects forward faster with role-based governance.',
      highlights: [
        'Role-isolated team workspaces',
        'Review gates & approval workflows',
        'Real-time conflict detection'
      ]
    }
  ];

  return (
    <section id="features" className="py-24 sm:py-28 bg-slate-50/70 border-y border-slate-200/80 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto">
          <span className="text-xs font-mono uppercase tracking-widest text-indigo-700 font-bold bg-indigo-50 px-3.5 py-1.5 rounded-full border border-indigo-200/80 shadow-2xs">
            Platform Capabilities
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-950 mt-4">
            Everything you need to build better products.
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed font-normal">
            Eliminate context switching between disconnected tools. A unified foundation built specifically for modern engineering teams.
          </p>
        </div>

        {/* 3 Feature Cards Grid with classy top accent stripes and gradient icons */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-16">
          {featureList.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className={`group relative rounded-2xl border border-slate-200/90 bg-white p-8 shadow-sm hover:shadow-xl hover:shadow-indigo-950/5 transition-all duration-300 hover:-translate-y-1.5 flex flex-col justify-between overflow-hidden ${item.hoverBorder}`}
              >
                {/* Top Accent Stripe */}
                <div className={`absolute top-0 inset-x-0 h-1.5 ${item.topLine}`} />

                <div>
                  {/* Top Bar: Icon + Category Tag */}
                  <div className="flex items-center justify-between">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-white shadow-md ${item.iconGradient} group-hover:scale-110 transition-transform`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className={`text-[11px] font-mono px-2.5 py-1 rounded-full border font-semibold ${item.tagColor}`}>
                      {item.tag}
                    </span>
                  </div>

                  {/* Title & Desc */}
                  <h3 className="text-xl font-extrabold text-slate-950 mt-6 group-hover:text-slate-900 transition-colors flex items-center justify-between">
                    <span>{item.title}</span>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5" />
                  </h3>
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                    {item.desc}
                  </p>

                  {/* Highlights List */}
                  <div className="mt-6 pt-6 border-t border-slate-100 space-y-2.5">
                    {item.highlights.map((h, hIdx) => (
                      <div key={hIdx} className="flex items-center gap-2.5 text-xs font-semibold text-slate-700">
                        <Check className={`w-4 h-4 ${item.checkColor} shrink-0`} />
                        <span>{h}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-8 pt-4">
                  <span className="text-xs font-bold text-slate-800 group-hover:text-indigo-600 flex items-center gap-1.5 transition-colors cursor-pointer">
                    <span>Explore {item.title} architecture</span>
                    <span className="font-mono">&rarr;</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
