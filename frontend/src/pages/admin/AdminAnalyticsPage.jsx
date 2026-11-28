/**
 * Super Admin — Platform Analytics & CSV Reporting (/admin/analytics)
 */

import React, { useState, useEffect, useCallback } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminAnalyticsService } from '../../api/adminApi';
import { BarChart3, Download } from 'lucide-react';

export default function AdminAnalyticsPage() {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminAnalyticsService.getOverview(range);
      setData(res.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExport = async () => {
    try {
      const csv = await adminAnalyticsService.exportCsv(range);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `projecthub-platform-analytics-${range}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Failed to export CSV');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-indigo-400" />
              Platform Analytics & Reporting
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Live database-backed company, subscription, MRR/ARR, and usage telemetry.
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
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                <div className="text-xs text-slate-400">Companies (Active / Total)</div>
                <div className="text-2xl font-bold text-slate-100 mt-1">
                  {data.companies.active} / {data.companies.total}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                <div className="text-xs text-slate-400">Collected Payments</div>
                <div className="text-2xl font-bold text-emerald-400 mt-1">
                  INR {Number(data.financials.collectedPayments).toFixed(2)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                <div className="text-xs text-slate-400">Estimated MRR / ARR</div>
                <div className="text-xl font-bold text-indigo-400 mt-1">
                  INR {Number(data.financials.estimatedMRR).toFixed(0)} / {Number(data.financials.estimatedARR).toFixed(0)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                <div className="text-xs text-slate-400">Subscription Churn</div>
                <div className="text-2xl font-bold text-amber-400 mt-1">
                  {data.subscriptions.churnRatePercent}%
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 text-sm space-y-1.5">
                <div className="font-semibold text-slate-200 mb-2">Tenant Users</div>
                <div className="text-slate-400">Total: <strong className="text-slate-100">{data.users.total}</strong></div>
                <div className="text-slate-400">Active: <strong className="text-slate-100">{data.users.active}</strong></div>
                <div className="text-slate-400">New in period: <strong className="text-slate-100">{data.users.newInPeriod}</strong></div>
              </div>
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 text-sm space-y-1.5">
                <div className="font-semibold text-slate-200 mb-2">Subscriptions</div>
                <div className="text-slate-400">Active: <strong className="text-slate-100">{data.subscriptions.active}</strong></div>
                <div className="text-slate-400">Trialing: <strong className="text-slate-100">{data.subscriptions.trialing}</strong></div>
                <div className="text-slate-400">Expired: <strong className="text-slate-100">{data.subscriptions.expired}</strong></div>
              </div>
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 text-sm space-y-1.5">
                <div className="font-semibold text-slate-200 mb-2">Platform Usage</div>
                <div className="text-slate-400">Projects: <strong className="text-slate-100">{data.platformUsage.totalProjects}</strong></div>
                <div className="text-slate-400">Support Tickets: <strong className="text-slate-100">{data.platformUsage.totalSupportTickets}</strong></div>
                <div className="text-slate-400">Storage: <strong className="text-slate-100">{(data.platformUsage.storageBytes / 1024).toFixed(1)} KB</strong></div>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
