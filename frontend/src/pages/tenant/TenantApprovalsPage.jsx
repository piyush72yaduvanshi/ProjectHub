/**
 * Tenant Approval Inbox (/workspace/approvals)
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantLifecycleService } from '../../api/tenantApi';
import { CheckSquare, CheckCircle2, XCircle } from 'lucide-react';

export default function TenantApprovalsPage() {
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantLifecycleService.listApprovals();
      setApprovals(res.data?.approvals || []);
    } catch (err) {
      setError(err.message || err.response?.data?.message || 'Failed to load approvals');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  const handleDecision = async (id, status) => {
    try {
      await tenantLifecycleService.decideReview(id, { status });
      await loadApprovals();
    } catch (err) {
      setError(err.message || err.response?.data?.message || 'Failed to record decision');
    }
  };

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-5xl">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <CheckSquare className="w-6 h-6 text-indigo-400" />
            Verification & Approval Inbox
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Review pending verification sign-offs across workspace projects.
          </p>
        </div>
        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading approvals...</div>
          ) : approvals.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">No verification requests yet.</div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-medium">Project</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {approvals.map((rev) => (
                  <tr key={rev.id}>
                    <td className="px-4 py-3">
                      <Link to={`/workspace/projects/${rev.project?.id}`} className="text-slate-100 font-medium hover:underline">
                        {rev.project?.code} — {rev.project?.name}
                      </Link>
                      <div className="text-xs text-slate-500">{rev.reason}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{rev.type}</td>
                    <td className="px-4 py-3 text-slate-200">{rev.status}</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {rev.canDecide && (
                        <>
                          <button onClick={() => handleDecision(rev.id, 'APPROVED')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/20 text-emerald-300 text-xs">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button onClick={() => handleDecision(rev.id, 'CHANGES_REQUESTED')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 text-xs">
                            <XCircle className="w-3.5 h-3.5" /> Request Changes
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </TenantLayout>
  );
}
