/**
 * Super Admin Platform Support Desk (/admin/support)
 */

import React, { useState, useEffect, useCallback } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminSupportService } from '../../api/adminApi';
import { LifeBuoy, Search, Building2, Send, Lock, AlertTriangle } from 'lucide-react';

const STATUS_OPTIONS = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'];
const PRIORITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export default function AdminSupportPage() {
  const [summary, setSummary] = useState({});
  const [tickets, setTickets] = useState([]);
  const [filters, setFilters] = useState({ search: '', status: '', priority: '' });
  const [replyText, setReplyText] = useState({});
  const [internalFlag, setInternalFlag] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.status) params.status = filters.status;
      if (filters.priority) params.priority = filters.priority;

      const [sRes, tRes] = await Promise.all([
        adminSupportService.getSummary(),
        adminSupportService.listTickets(params),
      ]);
      setSummary(sRes.data?.summary || {});
      setTickets(tRes.data?.tickets || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load platform support tickets');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleUpdate = async (id, patch) => {
    setError('');
    try {
      await adminSupportService.updateTicket(id, patch);
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update ticket');
    }
  };

  const handleReply = async (id) => {
    const body = (replyText[id] || '').trim();
    if (!body) return;
    setError('');
    try {
      await adminSupportService.addComment(id, {
        body,
        isInternal: Boolean(internalFlag[id]),
      });
      setReplyText((prev) => ({ ...prev, [id]: '' }));
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add reply');
    }
  };

  return (
    <AdminLayout>
      <div className="p-6 max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <LifeBuoy className="w-6 h-6 text-indigo-400" />
            Platform Support Desk
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Triage, respond to, and resolve support tickets across all tenant workspaces.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            ['Total Tickets', summary.total],
            ['Open', summary.open],
            ['High / Critical', summary.highPriority],
            ['Overdue SLA', summary.overdue],
            ['Resolved', summary.resolved],
          ].map(([label, val]) => (
            <div key={label} className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
              <div className="text-xs text-slate-400">{label}</div>
              <div className="text-xl font-bold text-slate-100 mt-1">{val || 0}</div>
            </div>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search ticket #, subject, or description..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 text-sm"
            />
          </div>
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-sm"
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={filters.priority}
            onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
            className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-sm"
          >
            <option value="">All Priorities</option>
            {PRIORITY_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading tickets...</div>
          ) : tickets.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm bg-slate-900/60 border border-slate-800 rounded-xl">
              No support tickets found.
            </div>
          ) : (
            tickets.map((t) => {
              const isOverdue =
                t.dueAt &&
                new Date(t.dueAt).getTime() < Date.now() &&
                !['RESOLVED', 'CLOSED'].includes(t.status);

              return (
                <div key={t.id} className="p-5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-indigo-400">{t.ticketNumber}</span>
                        {t.company?.name && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 text-[11px] font-medium">
                            <Building2 className="w-3 h-3" />
                            {t.company.name}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px]">
                          {t.category}
                        </span>
                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/20 text-red-300 text-[11px]">
                            <AlertTriangle className="w-3 h-3" /> Overdue SLA
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-slate-100">{t.subject}</h3>
                      <p className="text-xs text-slate-400">{t.description}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={t.priority}
                        onChange={(e) => handleUpdate(t.id, { priority: e.target.value })}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-xs"
                      >
                        {PRIORITY_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                      <select
                        value={t.status}
                        onChange={(e) => handleUpdate(t.id, { status: e.target.value })}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-xs"
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {(t.comments || []).length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-800">
                      {t.comments.map((c) => (
                        <div
                          key={c.id}
                          className={`p-2.5 rounded-lg text-xs border ${
                            c.isInternal
                              ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                              : 'bg-slate-950 border-slate-800 text-slate-300'
                          }`}
                        >
                          <span className="font-semibold">
                            {c.isInternal && <Lock className="w-3 h-3 inline mr-1 text-amber-400" />}
                            {c.authorName}:{' '}
                          </span>
                          {c.body}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 items-center pt-1">
                    <input
                      placeholder="Reply to workspace or add internal note..."
                      value={replyText[t.id] || ''}
                      onChange={(e) => setReplyText({ ...replyText, [t.id]: e.target.value })}
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-xs"
                    />
                    <label className="text-xs text-amber-300 flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(internalFlag[t.id])}
                        onChange={(e) =>
                          setInternalFlag({ ...internalFlag, [t.id]: e.target.checked })
                        }
                      />
                      Internal Only
                    </label>
                    <button
                      type="button"
                      onClick={() => handleReply(t.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      Send
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
