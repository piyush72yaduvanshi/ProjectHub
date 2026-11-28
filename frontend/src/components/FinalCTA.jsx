import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Sparkles, Terminal, ShieldCheck } from 'lucide-react';

export default function FinalCTA() {
  return (
    <section id="cta" className="py-24 sm:py-32 bg-white relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Luxurious Midnight Canvas Container */}
        <div className="relative rounded-3xl bg-gradient-to-b from-[#080C14] via-[#0C1322] to-[#080C14] text-white p-8 sm:p-20 overflow-hidden shadow-2xl shadow-indigo-950/20 border border-slate-800">
          {/* Subtle Ambient Radial Lighting */}
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-600/15 rounded-full blur-[120px] pointer-events-none -mr-24 -mt-24" />
          <div className="absolute bottom-0 left-0 w-[450px] h-[450px] bg-indigo-600/15 rounded-full blur-[120px] pointer-events-none -ml-24 -mb-24" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-20" />

          <div className="relative max-w-3xl mx-auto text-center space-y-7">
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full text-xs font-mono font-medium bg-slate-900/90 border border-slate-700/80 text-sky-400 shadow-inner">
              <Terminal className="w-3.5 h-3.5 text-blue-400" />
              <span>npm install @yourdomain/cli</span>
            </div>

            <h2 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.12]">
              Ready to build <br className="hidden sm:inline" />
              <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent">
                something great?
              </span>
            </h2>

            <p className="text-base sm:text-lg text-slate-400 leading-relaxed font-normal max-w-xl mx-auto">
              Start building today and bring your ideas to life with our modern, developer-first platform.
            </p>

            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/signup"
                className="w-full sm:w-auto px-9 py-4 text-sm font-bold text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-500 hover:via-indigo-500 hover:to-indigo-600 rounded-xl shadow-lg shadow-indigo-600/30 hover:shadow-indigo-600/40 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 flex items-center justify-center gap-2 group"
              >
                <span>Get Started Now</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>

              <a
                href="#documentation"
                className="w-full sm:w-auto px-8 py-4 text-sm font-semibold text-slate-200 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 hover:border-slate-600 rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
              >
                <BookOpen className="w-4 h-4 text-slate-400" />
                <span>Read Documentation</span>
              </a>
            </div>

            <div className="pt-6 text-xs text-slate-500 flex items-center justify-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>SOC2 Type II Certified &bull; 99.99% Enterprise Uptime SLA</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
