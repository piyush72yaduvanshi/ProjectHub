import React, { useState } from 'react';
import { 
  Lightbulb, 
  Layers, 
  Code2, 
  FileText, 
  Rocket, 
  ArrowRight, 
  CheckCircle2, 
  ChevronRight
} from 'lucide-react';

export default function Workflow() {
  const [activeStep, setActiveStep] = useState(2); // Development step active by default

  const steps = [
    {
      id: 0,
      step: '01',
      title: 'Idea',
      icon: Lightbulb,
      desc: 'Capture requirements, initial specs, and stakeholder alignment in lightweight briefs.',
      tag: 'Scoping Phase',
      iconGradient: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md shadow-amber-500/20',
      activeRing: 'border-amber-400 ring-2 ring-amber-400/20',
      badgeStyle: 'bg-amber-50 text-amber-800 border-amber-200/80',
      activeText: 'text-amber-700'
    },
    {
      id: 1,
      step: '02',
      title: 'Planning',
      icon: Layers,
      desc: 'Convert scope into sprints, assign capacities, and lock dependencies before writing code.',
      tag: 'Sprint Ready',
      iconGradient: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-blue-500/20',
      activeRing: 'border-sky-400 ring-2 ring-sky-400/20',
      badgeStyle: 'bg-sky-50 text-sky-800 border-sky-200/80',
      activeText: 'text-sky-700'
    },
    {
      id: 2,
      step: '03',
      title: 'Development',
      icon: Code2,
      desc: 'Engineers build against frozen, verifiable architecture blueprints with live CI status.',
      tag: 'Continuous Execution',
      iconGradient: 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md shadow-indigo-500/20',
      activeRing: 'border-indigo-500 ring-2 ring-indigo-500/20',
      badgeStyle: 'bg-indigo-50 text-indigo-800 border-indigo-200/80',
      activeText: 'text-indigo-700'
    },
    {
      id: 3,
      step: '04',
      title: 'Documentation',
      icon: FileText,
      desc: 'Living docs update automatically with git commits, keeping user guides always current.',
      tag: 'Zero Spec Drift',
      iconGradient: 'bg-gradient-to-br from-indigo-600 to-violet-700 text-white shadow-md shadow-violet-500/20',
      activeRing: 'border-violet-500 ring-2 ring-violet-500/20',
      badgeStyle: 'bg-violet-50 text-violet-800 border-violet-200/80',
      activeText: 'text-violet-700'
    },
    {
      id: 4,
      step: '05',
      title: 'Launch',
      icon: Rocket,
      desc: 'Automated release gating, verification sign-offs, and instant client progress reports.',
      tag: 'Production Safe',
      iconGradient: 'bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-md shadow-emerald-500/20',
      activeRing: 'border-emerald-500 ring-2 ring-emerald-500/20',
      badgeStyle: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
      activeText: 'text-emerald-700'
    }
  ];

  const currentTheme = steps[activeStep];

  return (
    <section id="workflow" className="py-24 sm:py-28 bg-white overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          
          {/* Left Column: Heading, Description & CTA */}
          <div className="lg:col-span-5 space-y-6">
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200/80 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
              <span>Continuous Delivery Pipeline</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-950 leading-[1.15]">
              From idea to production, <br className="hidden sm:inline" />
              <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent">
                all in one place.
              </span>
            </h2>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed font-normal">
              Say goodbye to fragmented tasks in Jira, outdated specs in Confluence, and chaotic Slack threads. Our integrated workflow connects every milestone into a single repeatable pipeline.
            </p>

            <div className="space-y-3 pt-2">
              {[
                'Strict milestone gating prevents premature execution',
                'Cryptographically verifiable spec freeze',
                'Zero context switching between planning and deployment'
              ].map((point, idx) => (
                <div key={idx} className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-sm font-semibold text-slate-700">{point}</span>
                </div>
              ))}
            </div>

            <div className="pt-4">
              <a
                href="#cta"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-md shadow-indigo-600/20 transition-all duration-150 active:scale-98"
              >
                <span>Explore the Workflow</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Right Column: Visual Connected Workflow */}
          <div className="lg:col-span-7">
            <div className="relative p-6 sm:p-8 rounded-2xl bg-slate-50 border border-slate-200/90 shadow-sm">
              {/* Stepper Header */}
              <div className="flex items-center justify-between pb-6 border-b border-slate-200/80 mb-6">
                <span className="text-xs font-mono uppercase tracking-wider text-slate-500 font-bold">
                  Interactive Pipeline Stage
                </span>
                <span className={`text-xs font-mono font-bold ${currentTheme.activeText}`}>
                  Step {steps[activeStep].step} / 05
                </span>
              </div>

              {/* Vertical Step Cards */}
              <div className="space-y-3 relative">
                {steps.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive = activeStep === idx;
                  const isPast = activeStep > idx;

                  return (
                    <div
                      key={item.id}
                      onClick={() => setActiveStep(idx)}
                      className={`cursor-pointer rounded-xl p-4 transition-all duration-200 border ${
                        isActive 
                          ? `bg-white ${item.activeRing} shadow-md` 
                          : isPast
                          ? 'bg-white/95 border-slate-200 hover:border-slate-300'
                          : 'bg-white/60 border-slate-200/70 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3.5">
                          {/* Classy Gradient Step Icon */}
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-mono text-xs font-bold transition-transform ${
                            isActive
                              ? `${item.iconGradient} scale-105`
                              : isPast
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-500'
                          }`}>
                            <Icon className="w-5 h-5" />
                          </div>

                          {/* Step Title & Details */}
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className={`text-sm font-extrabold ${isActive ? item.activeText : 'text-slate-900'}`}>
                                {item.title}
                              </h3>
                              <span className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border font-semibold ${item.badgeStyle}`}>
                                {item.tag}
                              </span>
                            </div>

                            <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-lg">
                              {item.desc}
                            </p>
                          </div>
                        </div>

                        {/* Right Indicator */}
                        <div className="shrink-0 mt-1">
                          <span className={`text-xs font-mono font-extrabold ${
                            isActive ? item.activeText : 'text-slate-400'
                          }`}>
                            {item.step}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Context Pill */}
              <div className="mt-6 pt-4 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500 font-mono">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Stage: <strong className="text-slate-800 font-sans">{steps[activeStep].title}</strong> is active</span>
                </span>
                <span className="text-indigo-600 font-semibold">Live Pipeline Sync</span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
