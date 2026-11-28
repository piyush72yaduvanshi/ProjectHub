/**
 * Tenant Workspace Analytics & CSV Reporting (/workspace/analytics)
 */

import React, { useState, useEffect, useCallback } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantAnalyticsService } from '../../api/tenantApi';
import { BarChart3, Download } from 'lucide-react';

export default function TenantAnalyticsPage() {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await tenantAnalyticsService.getOverview(range);
      setData(res.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load workspace analytics');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExport = async () => {
    try {
      const csv = await tenantAnalyticsService.exportCsv(range);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `workspace-analytics-${range}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Failed to export CSV');
    }
  };

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-indigo-400" />
              Workspace Analytics & Reports
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Project delivery, task completion, QA pass rates, and plan quota utilization.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-sm"
            >
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="month">Current Month</option>
              <option value="prev_month">Previous Month</option>
              <option value="year">Current Year</option>
            </select>
            <button
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </div>
        </div>

        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}

        {loading || !data ? (
          <div className="p-8 text-center text-slate-400 text-sm">Loading analytics...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="text-xs text-slate-400">Projects (Completed / Total)</div>
              <div className="text-2xl font-bold text-slate-100 mt-1">
                {data.projects.completed} / {data.projects.total}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="text-xs text-slate-400">Task Completion Rate</div>
              <div className="text-2xl font-bold text-indigo-400 mt-1">
                {data.execution.completionRatePercent}%
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="text-xs text-slate-400">QA Pass Rate</div>
              <div className="text-2xl font-bold text-emerald-400 mt-1">
                {data.qa.passRatePercent}%
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="text-xs text-slate-400">Open Defects</div>
              <div className="text-2xl font-bold text-amber-400 mt-1">
                {data.qa.openDefects}
              </div>
            </div>
          </div>
        )}
      </div>
    </TenantLayout>
  );
}
