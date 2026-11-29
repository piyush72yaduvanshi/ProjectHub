/**
 * Tenant Support Ticket Management (/workspace/support)
 */

import React, { useState, useEffect, useCallback } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantSupportService, tenantUsersService } from '../../api/tenantApi';
import { LifeBuoy, Plus, Search, Clock, History, Send, Lock, AlertTriangle } from 'lucide-react';

const STATUS_OPTIONS = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'];
const PRIORITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const CATEGORY_OPTIONS = ['GENERAL', 'TECHNICAL', 'BILLING', 'BUG', 'FEATURE_REQUEST'];

const PRIORITY_BADGE = {
  CRITICAL: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  HIGH: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  MEDIUM: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  LOW: 'bg-slate-800 text-slate-300 border-slate-700',
};

export default function TenantSupportPage() {
  const [summary, setSummary] = useState({});
  const [tickets, setTickets] = useState([]);
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState({ search: '', status: '', priority: '' });
  const [form, setForm] = useState({
    subject: '',
    description: '',
    category: 'GENERAL',
    priority: 'MEDIUM',
    assigneeId: '',
  });
  const [replyText, setReplyText] = useState({});
  const [internalFlag, setInternalFlag] = useState({});
  const [showHistory, setShowHistory] = useState({});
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

      const [dRes, tRes, uRes] = await Promise.all([
        tenantSupportService.dashboard(),
        tenantSupportService.listTickets(params),
        tenantUsersService.list({ limit: 50 }).catch(() => null),
      ]);
      setSummary(dRes.data?.summary || {});
      setTickets(tRes.data?.tickets || []);
      if (uRes?.data?.users) setUsers(uRes.data.users);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load support desk');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await tenantSupportService.createTicket({
        ...form,
        assigneeId: form.assigneeId || null,
      });
      setForm({ subject: '', description: '', category: 'GENERAL', priority: 'MEDIUM', assigneeId: '' });
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create ticket');
    }
  };

  const handleUpdate = async (ticketId, patch) => {
    setError('');
    try {
      await tenantSupportService.updateTicket(ticketId, patch);
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update ticket');
    }
  };

  const handleReply = async (ticketId) => {
    const body = (replyText[ticketId] || '').trim();
    if (!body) return;
    setError('');
    try {
      await tenantSupportService.addComment(ticketId, {
        body,
        isInternal: Boolean(internalFlag[ticketId]),
      });
      setReplyText((prev) => ({ ...prev, [ticketId]: '' }));
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to post reply');
    }
  };

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-6xl">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <LifeBuoy className="w-6 h-6 text-indigo-400" />
            Support Desk
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage customer &amp; internal issues with SLA tracking, assignment, public replies, and private notes.
          </p>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            ['Total', summary.total],
            ['Open', summary.open],
            ['High / Critical', summary.highPriority],
            ['Overdue SLA', summary.overdue],
            ['Resolved', summary.resolved],
          ].map(([label, val]) => (
            <div key={label} className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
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

        {/* Create Ticket */}
        <form onSubmit={handleCreate} className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-slate-200">Create Support Ticket</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <input
              required
              placeholder="Subject"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="lg:col-span-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            >
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              value={form.assigneeId}
              onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            >
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            required
            rows={2}
            placeholder="Describe the issue or request in detail..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Create Ticket
          </button>
        </form>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search by ticket #, subject, or description..."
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

        {/* Tickets List */}
        <div className="space-y-3">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading tickets...</div>
          ) : tickets.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm bg-slate-900/60 border border-slate-800 rounded-xl">
              No support tickets match the current filters.
            </div>
          ) : (
            tickets.map((t) => {
              const isOverdue =
                t.dueAt &&
                new Date(t.dueAt).getTime() < Date.now() &&
                !['RESOLVED', 'CLOSED'].includes(t.status);

              return (
                <div key={t.id} className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-indigo-400">{t.ticketNumber}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px]">
                          {t.category}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                            PRIORITY_BADGE[t.priority] || PRIORITY_BADGE.MEDIUM
                          }`}
                        >
                          {t.priority}
                        </span>
                        {t.dueAt && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] ${
                              isOverdue
                                ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {isOverdue ? <AlertTriangle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                            SLA: {new Date(t.dueAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-slate-100">{t.subject}</h3>
                      <p className="text-xs text-slate-400">{t.description}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={t.assigneeId || ''}
                        onChange={(e) => handleUpdate(t.id, { assigneeId: e.target.value || null })}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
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
                      <button
                        type="button"
                        onClick={() =>
                          setShowHistory((prev) => ({ ...prev, [t.id]: !prev[t.id] }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        History
                      </button>
                    </div>
                  </div>

                  {/* Comments */}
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
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-semibold flex items-center gap-1">
                              {c.isInternal && <Lock className="w-3 h-3 text-amber-400" />}
                              {c.authorName}
                              {c.isInternal && (
                                <span className="text-[10px] uppercase tracking-wider text-amber-400">
                                  (Internal Note)
                                </span>
                              )}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {new Date(c.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <div>{c.body}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* History Timeline */}
                  {showHistory[t.id] && (t.history || []).length > 0 && (
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1 text-[11px] text-slate-400">
                      <p className="font-semibold text-slate-300 mb-1">Audit History</p>
                      {t.history.map((h) => (
                        <div key={h.id}>
                          <span className="text-slate-200">{h.actorName}</span> changed{' '}
                          <code>{h.field}</code> from <code>{h.oldValue || 'none'}</code> to{' '}
                          <code className="text-indigo-300">{h.newValue}</code> (
                          {new Date(h.createdAt).toLocaleString()})
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Reply Composer */}
                  <div className="flex flex-wrap gap-2 items-center pt-1">
                    <input
                      placeholder="Write a public reply or internal note..."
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
    </TenantLayout>
  );
}
