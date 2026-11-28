/**
 * Super Admin — Subscriptions Management
 */

import React, { useState, useEffect, useCallback } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminSubscriptionService, adminBillingService } from '../../api/adminApi';
import { Repeat, RefreshCw, Play } from 'lucide-react';

export default function AdminSubscriptionsPage() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSubscriptions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 50 };
      if (statusFilter) params.status = statusFilter;
      const res = await adminSubscriptionService.list(params);
      if (res?.success) {
        setSubscriptions(res.data?.subscriptions || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load subscriptions');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadSubscriptions();
  }, [loadSubscriptions]);

  const handleRenew = async (id) => {
    setError('');
    setNotice('');
    try {
      await adminSubscriptionService.renew(id);
      setNotice('Subscription renewed.');
      await loadSubscriptions();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to renew subscription');
    }
  };

  const handleStatus = async (id, status) => {
    setError('');
    setNotice('');
    try {
      await adminSubscriptionService.changeStatus(id, status);
      setNotice(`Subscription status changed to ${status}.`);
      await loadSubscriptions();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update subscription status');
    }
  };

  const handleRunJobs = async () => {
    setError('');
    setNotice('');
    try {
      const res = await adminBillingService.runJobs();
      const s = res.data?.summary || {};
      setNotice(
        `Lifecycle jobs ran: ${s.trialsExpired || 0} trials expired, ${s.trialRemindersSent || 0} reminders, ${s.subscriptionsMarkedPastDue || 0} past-due.`
      );
      await loadSubscriptions();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to run billing jobs');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              <Repeat className="w-6 h-6 text-indigo-400" />
              Tenant Subscriptions
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Monitor active, trialing, past-due, and cancelled workspace subscriptions.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="TRIALING">TRIALING</option>
              <option value="PAST_DUE">PAST_DUE</option>
              <option value="PAUSED">PAUSED</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="EXPIRED">EXPIRED</option>
            </select>
            <button
              onClick={handleRunJobs}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm"
            >
              <Play className="w-4 h-4 text-emerald-400" />
              Run Lifecycle Jobs
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
            {notice}
          </div>
        )}

        <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading subscriptions...</div>
          ) : subscriptions.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">No subscriptions found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Company</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Interval</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Period End</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {subscriptions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3 text-slate-100 font-medium">
                        {sub.company?.name || sub.companyId}
                      </td>
                      <td className="px-4 py-3 text-slate-300">{sub.plan?.name || sub.planId}</td>
                      <td className="px-4 py-3 text-slate-300">{sub.billingInterval}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-500/15 text-indigo-300">
                          {sub.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400">
                        {sub.currentPeriodEnd
                          ? new Date(sub.currentPeriodEnd).toLocaleDateString()
                          : '-'}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {sub.status === 'ACTIVE' && (
                          <>
                            <button
                              onClick={() => handleRenew(sub.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Renew
                            </button>
                            <button
                              onClick={() => handleStatus(sub.id, 'PAUSED')}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                            >
                              Pause
                            </button>
                          </>
                        )}
                        {sub.status === 'PAUSED' && (
                          <button
                            onClick={() => handleStatus(sub.id, 'ACTIVE')}
                            className="px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs"
                          >
                            Resume
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
