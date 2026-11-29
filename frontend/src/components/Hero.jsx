import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, ShieldCheck, Zap } from 'lucide-react';

export default function Hero({ heroConfig }) {
  const badge = heroConfig?.badge || 'Build faster. Ship smarter.';
  const titleLine1 = heroConfig?.titleLine1 || 'Build, Ship, and Scale';
  const titleLine2 = heroConfig?.titleLine2 || 'Without the Complexity.';
  const subtitle =
    heroConfig?.subtitle ||
    'Everything you need to plan, build, document, and launch modern products from one powerful, unified platform.';
  const primaryCtaText = heroConfig?.primaryCtaText || 'Get Started Free';
  const secondaryCtaText = heroConfig?.secondaryCtaText || 'Documentation';
  return (
    <section className="relative pt-18 sm:pt-28 pb-14 sm:pb-20 overflow-hidden">
      {/* Classy Multi-layer Ambient Mesh (Rich sapphire, electric indigo, and royal violet) */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[560px] pointer-events-none -z-10 overflow-hidden">
        <div className="absolute top-[-5%] left-[15%] w-[500px] h-[380px] rounded-full bg-blue-400/15 blur-[110px]" />
        <div className="absolute top-[8%] right-[12%] w-[480px] h-[360px] rounded-full bg-indigo-500/15 blur-[120px]" />
        <div className="absolute top-[28%] left-[38%] w-[420px] h-[300px] rounded-full bg-purple-500/10 blur-[130px]" />
        {/* Subtle grid pattern overlay */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-30" />
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        {/* Classy Luminous Badge */}
        <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full text-xs font-semibold bg-white/90 backdrop-blur-md text-indigo-900 border border-indigo-200/80 shadow-sm shadow-indigo-500/5 mb-8 hover:border-indigo-300 transition-all cursor-default group">
          <div className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
          <span className="bg-gradient-to-r from-indigo-950 to-indigo-700 bg-clip-text text-transparent">
            {badge}
          </span>
          <span className="text-slate-300">•</span>
          <span className="text-indigo-600 font-mono text-[11px] group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
            v2.4 Platform &rarr;
          </span>
        </div>

        {/* Main Heading with Classy Dual-Tone Typography */}
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-slate-950 leading-[1.1]">
          {titleLine1} <br className="hidden sm:inline" />
          <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent drop-shadow-xs">
            {titleLine2}
          </span>
        </h1>

        {/* Description */}
        <p className="mt-6 text-lg sm:text-xl text-slate-600 max-w-2xl mx-auto font-normal leading-relaxed">
          {subtitle}
        </p>

        {/* Hero CTA Buttons */}
        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            to="/signup"
            className="w-full sm:w-auto px-8 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:via-indigo-700 hover:to-indigo-800 rounded-xl shadow-lg shadow-indigo-600/25 hover:shadow-indigo-600/35 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 flex items-center justify-center gap-2 group"
          >
            <span>{primaryCtaText}</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </Link>

          <Link
            to="/docs"
            className="w-full sm:w-auto px-8 py-3.5 text-sm font-semibold text-slate-800 hover:text-indigo-600 bg-white/90 hover:bg-white border border-slate-200 hover:border-indigo-300 rounded-xl shadow-xs hover:shadow-md transition-all duration-200 flex items-center justify-center gap-2"
          >
            <BookOpen className="w-4 h-4 text-slate-500 group-hover:text-indigo-600" />
            <span>{secondaryCtaText}</span>
          </Link>
        </div>

        {/* Classy Trust Indicators */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
          <span className="flex items-center gap-1.5 text-slate-600">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> No credit card required
          </span>
          <span className="text-slate-300 hidden sm:inline">•</span>
          <span className="flex items-center gap-1.5 text-slate-600">
            <Zap className="w-4 h-4 text-amber-500" /> Instant workspace setup
          </span>
          <span className="text-slate-300 hidden sm:inline">•</span>
          <span className="flex items-center gap-1.5 text-slate-600">
            <ShieldCheck className="w-4 h-4 text-indigo-600" /> Free 14-day team trial
          </span>
        </div>
      </div>
    </section>
  );
}
