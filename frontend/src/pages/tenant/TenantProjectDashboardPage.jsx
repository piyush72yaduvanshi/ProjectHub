/**
 * Tenant Project Dashboard (/workspace/dashboard)
 */

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantProjectsService } from '../../api/tenantApi';
import { LayoutDashboard, FolderKanban, Clock, CheckCircle2, AlertTriangle } from 'lucide-react';

export default function TenantProjectDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await tenantProjectsService.dashboard();
        if (res?.success) setData(res.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load dashboard');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const summary = data?.summary || {};
  const byStage = data?.byStage || {};

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-6xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              <LayoutDashboard className="w-6 h-6 text-indigo-400" />
              Project Lifecycle Dashboard
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Live portfolio metrics, stage distribution, deadlines, and recent activity.
            </p>
          </div>
          <Link
            to="/workspace/projects"
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
          >
            View All Projects
          </Link>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-slate-400 text-sm">Loading dashboard...</div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                <div className="text-xs text-slate-400">Total Projects</div>
                <div className="text-2xl font-bold text-slate-100 mt-1">{summary.total || 0}</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                <div className="text-xs text-slate-400">Active</div>
                <div className="text-2xl font-bold text-indigo-400 mt-1">{summary.active || 0}</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                <div className="text-xs text-slate-400">Completed</div>
                <div className="text-2xl font-bold text-emerald-400 mt-1">{summary.completed || 0}</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                <div className="text-xs text-slate-400">Overdue</div>
                <div className="text-2xl font-bold text-amber-400 mt-1">{summary.overdue || 0}</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
                <div className="text-xs text-slate-400">Task Progress</div>
                <div className="text-2xl font-bold text-slate-100 mt-1">
                  {summary.overallProgress || 0}%
                </div>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
              <h2 className="text-sm font-semibold text-slate-200">Projects by Lifecycle Stage</h2>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {Object.entries(byStage).map(([stage, count]) => (
                  <div key={stage} className="p-3 rounded-lg bg-slate-950 border border-slate-800">
                    <div className="text-[11px] text-slate-400">{stage}</div>
                    <div className="text-lg font-bold text-slate-100 mt-0.5">{count}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-indigo-400" />
                  Assigned Projects
                </h2>
                {!data?.assignedProjects?.length ? (
                  <p className="text-xs text-slate-400">No assigned projects yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.assignedProjects.map((p) => (
                      <Link
                        key={p.id}
                        to={`/workspace/projects/${p.id}`}
                        className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 hover:border-indigo-500/40"
                      >
                        <div>
                          <div className="text-sm font-medium text-slate-100">{p.name}</div>
                          <div className="text-xs text-slate-500">{p.code}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-xs bg-indigo-500/15 text-indigo-300">
                          {p.stage}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-400" />
                  Recent Activity
                </h2>
                {!data?.recentActivity?.length ? (
                  <p className="text-xs text-slate-400">No recent activity.</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {data.recentActivity.map((ev) => (
                      <div key={ev.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                        <div className="text-slate-200 font-medium">
                          {ev.eventType} {ev.project ? `• ${ev.project.code}` : ''}
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          {ev.actor?.name || 'System'} • {new Date(ev.createdAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </TenantLayout>
  );
}
