/**
 * Separate Customer Portal (/customer)
 */

import React, { useState, useEffect, useCallback } from 'react';
import { customerPortalApi } from '../../api/tenantApi';
import { Box, FolderKanban, FileSpreadsheet, LifeBuoy, LogOut } from 'lucide-react';

export default function CustomerPortalPage() {
  const [token, setToken] = useState(() => localStorage.getItem('customerToken') || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [profile, setProfile] = useState(null);
  const [projects, setProjects] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [ticketForm, setTicketForm] = useState({ subject: '', description: '' });
  const [error, setError] = useState('');

  const loadPortal = useCallback(async (custToken) => {
    if (!custToken) return;
    try {
      const [me, pr, qt, tk] = await Promise.all([
        customerPortalApi.getMe(custToken),
        customerPortalApi.listProjects(custToken),
        customerPortalApi.listQuotations(custToken),
        customerPortalApi.listTickets(custToken),
      ]);
      setProfile(me.data?.customer || null);
      setProjects(pr.data?.projects || []);
      setQuotations(qt.data?.quotations || []);
      setTickets(tk.data?.tickets || []);
    } catch {
      localStorage.removeItem('customerToken');
      setToken('');
    }
  }, []);

  useEffect(() => {
    if (token) loadPortal(token);
  }, [token, loadPortal]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await customerPortalApi.login(email, password);
      const t = res.data?.accessToken;
      if (t) {
        localStorage.setItem('customerToken', t);
        setToken(t);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <form onSubmit={handleLogin} className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-100 font-bold text-lg">
            <Box className="w-5 h-5 text-indigo-400" />
            Customer Portal
          </div>
          {error && <div className="p-2.5 rounded bg-red-500/10 border border-red-500/30 text-red-300 text-xs">{error}</div>}
          <input
            type="email"
            required
            placeholder="Customer Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
          />
          <input
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
          />
          <button type="submit" className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium">
            Sign In to Customer Portal
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-100">ProjectHub Customer Portal</h1>
            <p className="text-xs text-slate-400">Signed in as {profile?.name} ({profile?.email})</p>
          </div>
          <button
            onClick={() => {
              localStorage.removeItem('customerToken');
              setToken('');
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-indigo-400" /> Your Projects ({projects.length})
            </h2>
            {projects.length === 0 ? (
              <p className="text-xs text-slate-500">No active projects assigned yet.</p>
            ) : (
              projects.map((p) => (
                <div key={p.id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                  <div className="font-medium text-slate-100">{p.code} — {p.name}</div>
                  <div className="text-slate-400 mt-0.5">Stage: {p.stage} • Status: {p.status}</div>
                </div>
              ))
            )}
          </div>

          <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-indigo-400" /> Quotations ({quotations.length})
            </h2>
            {quotations.length === 0 ? (
              <p className="text-xs text-slate-500">No quotations awaiting response.</p>
            ) : (
              quotations.map((q) => (
                <div key={q.id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-100">{q.quotationNo} — {q.currency} {Number(q.total).toFixed(2)}</div>
                    <div className="text-slate-400">{q.status}</div>
                  </div>
                  {q.status === 'SUBMITTED' && (
                    <div className="space-x-2">
                      <button
                        onClick={async () => {
                          await customerPortalApi.respondQuotation(token, q.id, 'APPROVED');
                          await loadPortal(token);
                        }}
                        className="px-2 py-1 rounded bg-emerald-600/20 text-emerald-300"
                      >
                        Accept
                      </button>
                      <button
                        onClick={async () => {
                          await customerPortalApi.respondQuotation(token, q.id, 'REJECTED');
                          await loadPortal(token);
                        }}
                        className="px-2 py-1 rounded bg-red-600/20 text-red-300"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-indigo-400" /> Support Requests ({tickets.length})
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await customerPortalApi.createTicket(token, ticketForm);
              setTicketForm({ subject: '', description: '' });
              await loadPortal(token);
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2"
          >
            <input
              required
              placeholder="Issue Subject"
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <input
              required
              placeholder="Description"
              value={ticketForm.description}
              onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium">
              Submit Support Ticket
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
