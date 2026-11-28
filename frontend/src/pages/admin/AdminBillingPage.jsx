/**
 * Super Admin — Billing, Invoices, Payments & Revenue Analytics
 */

import React, { useState, useEffect, useCallback } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminBillingService } from '../../api/adminApi';
import { CreditCard, Download, RotateCcw } from 'lucide-react';

export default function AdminBillingPage() {
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [revenue, setRevenue] = useState(null);
  const [tab, setTab] = useState('invoices');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const now = new Date();
      const from = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();
      const to = now.toISOString();
      const [invRes, payRes, revRes] = await Promise.all([
        adminBillingService.listInvoices({ limit: 30 }),
        adminBillingService.listPayments({ limit: 30 }),
        adminBillingService.revenueAnalytics(from, to, 'month'),
      ]);
      setInvoices(invRes.data?.invoices || []);
      setPayments(payRes.data?.payments || []);
      setRevenue(revRes.data?.summary || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load billing data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleMarkPaid = async (id) => {
    setError('');
    setNotice('');
    try {
      await adminBillingService.updateInvoiceStatus(id, 'PAID');
      setNotice('Invoice marked as PAID.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update invoice');
    }
  };

  const handleDownloadInvoice = async (inv) => {
    try {
      const html = await adminBillingService.downloadInvoiceHtml(inv.id);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoiceNumber || inv.id}.html`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Failed to download invoice');
    }
  };

  const handleRefund = async (payment) => {
    const reason = window.prompt('Refund reason:', 'Customer requested refund');
    if (!reason) return;
    try {
      await adminBillingService.refundPayment(payment.id, {
        amount: Number(payment.amount),
        reason,
      });
      setNotice('Payment refunded.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to refund payment');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-indigo-400" />
            Billing & Revenue
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Track platform revenue, GST tax invoices, payments, and refunds.
          </p>
        </div>

        {revenue && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="text-xs text-slate-400">90-Day Revenue</div>
              <div className="text-2xl font-bold text-slate-100 mt-1">
                INR {Number(revenue.totalRevenue || 0).toFixed(2)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="text-xs text-slate-400">Estimated MRR</div>
              <div className="text-2xl font-bold text-emerald-400 mt-1">
                INR {Number(revenue.estimatedMRR || 0).toFixed(2)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="text-xs text-slate-400">Estimated ARR</div>
              <div className="text-2xl font-bold text-indigo-400 mt-1">
                INR {Number(revenue.estimatedARR || 0).toFixed(2)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="text-xs text-slate-400">Successful Payments</div>
              <div className="text-2xl font-bold text-slate-100 mt-1">
                {revenue.totalPayments || 0}
              </div>
            </div>
          </div>
        )}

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

        <div className="flex gap-2 border-b border-slate-800 pb-2">
          <button
            onClick={() => setTab('invoices')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              tab === 'invoices' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Invoices ({invoices.length})
          </button>
          <button
            onClick={() => setTab('payments')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              tab === 'payments' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Payments ({payments.length})
          </button>
        </div>

        <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading billing records...</div>
          ) : tab === 'invoices' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Invoice #</th>
                    <th className="px-4 py-3 font-medium">Company</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-mono text-xs text-slate-200">
                        {inv.invoiceNumber || inv.id.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3 text-slate-200">
                        {inv.company?.name || inv.companyId}
                      </td>
                      <td className="px-4 py-3 text-slate-100">
                        {inv.currency} {Number(inv.amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-200">
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          onClick={() => handleDownloadInvoice(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                        >
                          <Download className="w-3.5 h-3.5" />
                          GST Invoice
                        </button>
                        {inv.status === 'OPEN' && (
                          <button
                            onClick={() => handleMarkPaid(inv.id)}
                            className="px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs"
                          >
                            Mark Paid
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Provider ID</th>
                    <th className="px-4 py-3 font-medium">Company</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {payments.map((pay) => (
                    <tr key={pay.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-mono text-xs text-slate-200">
                        {pay.providerPaymentId || pay.id.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3 text-slate-200">
                        {pay.company?.name || pay.companyId}
                      </td>
                      <td className="px-4 py-3 text-slate-100">
                        {pay.currency} {Number(pay.amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-slate-300">{pay.status}</td>
                      <td className="px-4 py-3 text-right">
                        {pay.status === 'SUCCESS' && (
                          <button
                            onClick={() => handleRefund(pay)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Refund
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
