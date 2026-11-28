/**
 * Tenant Support Ticket Management (/workspace/support)
 */

import React, { useState, useEffect, useCallback } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantSupportService } from '../../api/tenantApi';
import { LifeBuoy, Plus } from 'lucide-react';

export default function TenantSupportPage() {
  const [summary, setSummary] = useState({});
  const [tickets, setTickets] = useState([]);
  const [form, setForm] = useState({ subject: '', description: '', priority: 'MEDIUM' });
  const [replyText, setReplyText] = useState({});
  const [internalFlag, setInternalFlag] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, tRes] = await Promise.all([
        tenantSupportService.dashboard(),
        tenantSupportService.listTickets(),
      ]);
      setSummary(dRes.data?.summary || {});
      setTickets(tRes.data?.tickets || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load support desk');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await tenantSupportService.createTicket(form);
      setForm({ subject: '', description: '', priority: 'MEDIUM' });
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create ticket');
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
            Manage customer & internal issues with public replies and private internal notes.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[['Total', summary.total], ['Open', summary.open], ['High Priority', summary.highPriority], ['Overdue', summary.overdue], ['Resolved', summary.resolved]].map(([label, val]) => (
            <div key={label} className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="text-xs text-slate-400">{label}</div>
              <div className="text-xl font-bold text-slate-100 mt-1">{val || 0}</div>
            </div>
          ))}
        </div>

        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}

        <form onSubmit={handleCreate} className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-slate-200">Create Support Ticket</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              required
              placeholder="Subject"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <input
              required
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            >
              {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium">
            <Plus className="w-3.5 h-3.5" /> Create Ticket
          </button>
        </form>

        <div className="space-y-3">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading tickets...</div>
          ) : tickets.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm bg-slate-900/60 border border-slate-800 rounded-xl">No support tickets yet.</div>
          ) : (
            tickets.map((t) => (
              <div key={t.id} className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-indigo-400 mr-2">{t.ticketNumber}</span>
                    <strong className="text-slate-100">{t.subject}</strong>
                    <div className="text-xs text-slate-400 mt-0.5">{t.description}</div>
                  </div>
                  <select
                    value={t.status}
                    onChange={async (e) => {
                      await tenantSupportService.updateTicket(t.id, { status: e.target.value });
                      await loadAll();
                    }}
                    className="px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-xs"
                  >
                    {['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'WAITING_FOR_INTERNAL_TEAM', 'RESOLVED', 'CLOSED', 'REOPENED'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                {t.comments?.length > 0 && (
                  <div className="space-y-1.5 pl-3 border-l-2 border-slate-800">
                    {t.comments.map((c) => (
                      <div key={c.id} className="text-xs text-slate-300">
                        <strong>{c.authorName}</strong>{' '}
                        {c.isInternal && <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">INTERNAL NOTE</span>}:{' '}
                        {c.body}
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 items-center">
                  <input
                    value={replyText[t.id] || ''}
                    onChange={(e) => setReplyText({ ...replyText, [t.id]: e.target.value })}
                    placeholder="Add reply or internal note..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-xs"
                  />
                  <label className="text-xs text-slate-400 flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={Boolean(internalFlag[t.id])}
                      onChange={(e) => setInternalFlag({ ...internalFlag, [t.id]: e.target.checked })}
                    />
                    Internal Note
                  </label>
                  <button
                    onClick={async () => {
                      if (!replyText[t.id]?.trim()) return;
                      await tenantSupportService.addComment(t.id, {
                        body: replyText[t.id],
                        isInternal: Boolean(internalFlag[t.id]),
                      });
                      setReplyText({ ...replyText, [t.id]: '' });
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                  >
                    Post
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </TenantLayout>
  );
}
