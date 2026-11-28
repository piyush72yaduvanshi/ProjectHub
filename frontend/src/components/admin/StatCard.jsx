/**
 * Stat Card Component
 * Display individual statistics on the dashboard
 */

import React from 'react';

export default function StatCard({ title, value, icon: Icon, loading = false }) {
  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6 hover:border-slate-700 transition">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm text-slate-400 mb-2">{title}</p>
          {loading ? (
            <div className="h-8 w-20 bg-slate-800 animate-pulse rounded" />
          ) : (
            <p className="text-3xl font-bold text-slate-100">{value}</p>
          )}
        </div>
        {Icon && (
          <div className="w-12 h-12 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center flex-shrink-0">
            <Icon className="w-6 h-6" />
          </div>
        )}
      </div>
    </div>
  );
}
