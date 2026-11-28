/**
 * Tenant Shared Calendar & Scheduling (/workspace/calendar)
 */

import React, { useState, useEffect, useCallback } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantCalendarService } from '../../api/tenantApi';
import { Calendar as CalendarIcon, Plus, XCircle } from 'lucide-react';

export default function TenantCalendarPage() {
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState({ title: '', scope: 'TEAM', startAt: '', endAt: '', timezone: 'Asia/Kolkata' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantCalendarService.listEvents();
      setEvents(res.data?.events || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load events');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await tenantCalendarService.createEvent(form);
      setForm({ title: '', scope: 'TEAM', startAt: '', endAt: '', timezone: 'Asia/Kolkata' });
      setNotice(res.data?.hasConflict ? 'Event created (overlap conflict detected).' : 'Event scheduled.');
      await loadEvents();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create event');
    }
  };

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-5xl">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <CalendarIcon className="w-6 h-6 text-indigo-400" />
            Shared Calendar & Deadlines
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Personal, team, and project schedules synchronized with task deadlines.
          </p>
        </div>

        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}
        {notice && <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{notice}</div>}

        <form onSubmit={handleCreate} className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-slate-200">Schedule Event</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              required
              placeholder="Event Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <select
              value={form.scope}
              onChange={(e) => setForm({ ...form, scope: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            >
              <option value="PERSONAL">PERSONAL</option>
              <option value="TEAM">TEAM</option>
              <option value="PROJECT">PROJECT</option>
            </select>
            <input
              type="datetime-local"
              required
              value={form.startAt}
              onChange={(e) => setForm({ ...form, startAt: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <input
              type="datetime-local"
              required
              value={form.endAt}
              onChange={(e) => setForm({ ...form, endAt: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
          </div>
          <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium">
            <Plus className="w-3.5 h-3.5" /> Add Event
          </button>
        </form>

        <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading schedule...</div>
          ) : events.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">No upcoming events or deadlines.</div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {events.map((ev) => (
                <div key={ev.id} className="p-4 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-slate-100">{ev.title}</div>
                    <div className="text-xs text-slate-400">
                      {ev.scope} • {new Date(ev.startAt).toLocaleString()} ({ev.timezone})
                    </div>
                  </div>
                  {!ev.readOnlySource && (
                    <button
                      onClick={async () => {
                        await tenantCalendarService.cancelEvent(ev.id);
                        await loadEvents();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 text-slate-300 text-xs"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </TenantLayout>
  );
}
