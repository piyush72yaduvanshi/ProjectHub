/**
 * Tenant Quotations Management (/workspace/quotations)
 */

import React, { useState, useEffect, useCallback } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantQuotationsService, tenantIntakeService, tenantProjectsService } from '../../api/tenantApi';
import { FileSpreadsheet, Plus, Download, CheckCircle2, RotateCcw } from 'lucide-react';

export default function TenantQuotationsPage() {
  const [quotations, setQuotations] = useState([]);
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    clientId: '',
    projectId: '',
    title: '',
    description: '',
    unitPrice: '50000',
    quantity: '1',
    taxRate: '18',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [qRes, cRes, pRes] = await Promise.all([
        tenantQuotationsService.list(),
        tenantIntakeService.listClients(),
        tenantProjectsService.list({ limit: 50 }),
      ]);
      setQuotations(qRes.data?.quotations || []);
      setClients(cRes.data?.clients || []);
      setProjects(pRes.data?.projects || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load quotations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await tenantQuotationsService.create({
        clientId: form.clientId,
        projectId: form.projectId || null,
        title: form.title.trim(),
        description: form.description.trim(),
        taxRate: Number(form.taxRate),
        items: [
          {
            description: form.title.trim() || 'Project Scope Implementation',
            quantity: Number(form.quantity),
            unitPrice: Number(form.unitPrice),
          },
        ],
      });
      setForm({ clientId: '', projectId: '', title: '', description: '', unitPrice: '50000', quantity: '1', taxRate: '18' });
      setNotice('Quotation created.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create quotation');
    }
  };

  const handleApprove = async (id) => {
    try {
      await tenantQuotationsService.approve(id);
      setNotice('Quotation approved.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Approval failed');
    }
  };

  const handleRevise = async (id) => {
    try {
      await tenantQuotationsService.revise(id);
      setNotice('Revision draft created.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Revision failed');
    }
  };

  const handleDownload = async (q) => {
    try {
      const html = await tenantQuotationsService.downloadHtml(q.id);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${q.quotationNo}.html`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Failed to download quotation');
    }
  };

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-6xl">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-indigo-400" />
            Quotations
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Server-calculated pricing, tax configuration, approvals, and immutable revisions.
          </p>
        </div>

        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}
        {notice && <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{notice}</div>}

        <form onSubmit={handleCreate} className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-slate-200">Create Quotation</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              required
              value={form.clientId}
              onChange={(e) => setForm({ ...form, clientId: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            >
              <option value="">Select Client *</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={form.projectId}
              onChange={(e) => setForm({ ...form, projectId: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            >
              <option value="">Link Project (Optional)</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code} - {p.name}</option>)}
            </select>
            <input
              required
              placeholder="Quotation Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <input
              type="number"
              min="0"
              step="0.01"
              required
              placeholder="Unit Price (INR)"
              value={form.unitPrice}
              onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
          </div>
          <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium">
            <Plus className="w-3.5 h-3.5" /> Create Quotation
          </button>
        </form>

        <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading quotations...</div>
          ) : quotations.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">No quotations created yet.</div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-medium">Quote #</th>
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Total</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {quotations.map((q) => (
                  <tr key={q.id}>
                    <td className="px-4 py-3 font-mono text-xs text-indigo-300">{q.quotationNo}</td>
                    <td className="px-4 py-3 text-slate-200">{q.client?.name}</td>
                    <td className="px-4 py-3 text-slate-100">{q.currency} {Number(q.total).toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-xs bg-slate-800 text-slate-200">{q.status}</span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button onClick={() => handleDownload(q)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 text-slate-200 text-xs">
                        <Download className="w-3.5 h-3.5" /> Export
                      </button>
                      {['DRAFT', 'SUBMITTED'].includes(q.status) && (
                        <button onClick={() => handleApprove(q.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/20 text-emerald-300 text-xs">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                      )}
                      {['APPROVED', 'REJECTED'].includes(q.status) && (
                        <button onClick={() => handleRevise(q.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 text-xs">
                          <RotateCcw className="w-3.5 h-3.5" /> Revise
                        </button>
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
