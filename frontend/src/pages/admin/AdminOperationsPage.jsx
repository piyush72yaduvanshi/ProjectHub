/**
 * Super Admin — Platform Operations & Background Job Monitoring (/admin/operations)
 */

import React, { useState, useEffect, useCallback } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminOperationsService } from '../../api/adminApi';
import { Activity, Play } from 'lucide-react';

export default function AdminOperationsPage() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminOperationsService.getOverview();
      setOverview(res.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load platform operations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRunJob = async () => {
    setError('');
    setNotice('');
    try {
      await adminOperationsService.runJob('BILLING_LIFECYCLE');
      setNotice('Executed BILLING_LIFECYCLE job.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to run job');
    }
  };

  const t = overview?.telemetry || {};
  const m = overview?.metrics || {};

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              <Activity className="w-6 h-6 text-indigo-400" />
              Platform Operations & Health
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Live infrastructure telemetry, operational alerts, and idempotent job monitoring.
            </p>
          </div>
          <button
            onClick={handleRunJob}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
          >
            <Play className="w-4 h-4" /> Run Billing Job
          </button>
        </div>

        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}
        {notice && <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{notice}</div>}

        {loading ? (
          <div className="p-8 text-center text-slate-400 text-sm">Checking infrastructure health...</div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
              {[
                ['PostgreSQL', t.database],
                ['Redis', t.redis],
                ['MinIO Storage', t.objectStorage],
                ['WS Sockets', t.websocketConnections ?? 0],
                ['Email', t.emailProvider],
                ['Payment', t.paymentGateway],
              ].map(([label, val]) => (
                <div key={label} className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                  <div className="text-xs text-slate-400">{label}</div>
                  <div className="text-sm font-bold text-emerald-300 mt-1">{String(val ?? 'UNKNOWN')}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                ['Companies', m.companiesCount],
                ['Active Subscriptions', m.activeSubscriptions],
                ['Failed Billing Events', m.failedBillingEvents],
                ['Open Support Tickets', m.openTickets],
              ].map(([label, val]) => (
                <div key={label} className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                  <div className="text-xs text-slate-400">{label}</div>
                  <div className="text-2xl font-bold text-slate-100 mt-1">{val ?? 0}</div>
                </div>
              ))}
            </div>

            <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 text-sm font-semibold text-slate-200">
                Background Job Execution History
              </div>
              {!overview?.recentJobs?.length ? (
                <div className="p-6 text-center text-slate-400 text-sm">No background job runs recorded yet.</div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-3 font-medium">Job Name</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Attempts</th>
                      <th className="px-4 py-3 font-medium">Started At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {overview.recentJobs.map((j) => (
                      <tr key={j.id}>
                        <td className="px-4 py-3 font-mono text-xs text-slate-200">{j.jobName}</td>
                        <td className="px-4 py-3 text-emerald-300 text-xs">{j.status}</td>
                        <td className="px-4 py-3 text-slate-300 text-xs">{j.attempts}</td>
                        <td className="px-4 py-3 text-slate-400 text-xs">{new Date(j.startedAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
