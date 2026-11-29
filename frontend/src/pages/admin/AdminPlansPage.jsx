/**
 * Super Admin — Plans & Limits Management
 */

import React, { useState, useEffect, useCallback } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminPlanService } from '../../api/adminApi';
import { Plus, Package, CheckCircle2, Archive, Sliders, Pencil } from 'lucide-react';

export default function AdminPlansPage() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: '',
    code: '',
    description: '',
    priceMonthly: '999',
    priceYearly: '9990',
    currency: 'INR',
    trialDays: '14',
    isPublic: true,
  });
  const [limitModalPlan, setLimitModalPlan] = useState(null);
  const [editingPlan, setEditingPlan] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    description: '',
    priceMonthly: '',
    priceYearly: '',
    currency: 'INR',
    trialDays: '14',
    isPublic: true,
  });
  const [limitForm, setLimitForm] = useState({
    code: 'MAX_USERS',
    name: 'Maximum Users',
    type: 'COUNT',
    limitValue: '25',
  });

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminPlanService.list({ limit: 50 });
      if (res?.success) {
        setPlans(res.data?.plans || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load plans');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await adminPlanService.create({
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        description: form.description.trim() || undefined,
        priceMonthly: Number(form.priceMonthly),
        priceYearly: Number(form.priceYearly),
        currency: form.currency || 'INR',
        trialDays: Number(form.trialDays) || 0,
        isPublic: Boolean(form.isPublic),
      });
      setShowCreate(false);
      setForm({
        name: '',
        code: '',
        description: '',
        priceMonthly: '999',
        priceYearly: '9990',
        currency: 'INR',
        trialDays: '14',
        isPublic: true,
      });
      setNotice('Plan created successfully.');
      await loadPlans();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create plan');
    }
  };

  const openEditPlan = (plan) => {
    setEditingPlan(plan);
    setEditForm({
      name: plan.name || '',
      description: plan.description || '',
      priceMonthly: String(plan.priceMonthly ?? '0'),
      priceYearly: String(plan.priceYearly ?? '0'),
      currency: plan.currency || 'INR',
      trialDays: String(plan.trialDays ?? '0'),
      isPublic: plan.isPublic !== false,
    });
  };

  const handleUpdatePlan = async (e) => {
    e.preventDefault();
    if (!editingPlan) return;
    setError('');
    setNotice('');
    try {
      await adminPlanService.update(editingPlan.id, {
        name: editForm.name.trim(),
        description: editForm.description.trim() || undefined,
        priceMonthly: Number(editForm.priceMonthly),
        priceYearly: Number(editForm.priceYearly),
        currency: editForm.currency || 'INR',
        trialDays: Number(editForm.trialDays) || 0,
        isPublic: Boolean(editForm.isPublic),
      });
      setEditingPlan(null);
      setNotice('Plan updated successfully.');
      await loadPlans();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update plan');
    }
  };

  const handleStatusChange = async (planId, status) => {
    setError('');
    setNotice('');
    try {
      await adminPlanService.changeStatus(planId, status);
      setNotice(`Plan status updated to ${status}.`);
      await loadPlans();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to change plan status');
    }
  };

  const handleAddLimit = async (e) => {
    e.preventDefault();
    if (!limitModalPlan) return;
    setError('');
    setNotice('');
    try {
      await adminPlanService.createLimit(limitModalPlan.id, {
        code: limitForm.code.trim().toUpperCase(),
        name: limitForm.name.trim(),
        type: limitForm.type,
        limitValue: Number(limitForm.limitValue),
      });
      setLimitModalPlan(null);
      setNotice('Plan limit saved.');
      await loadPlans();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add plan limit');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              <Package className="w-6 h-6 text-indigo-400" />
              Plans & Quotas
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Manage SaaS subscription tiers, pricing, trial days, and usage limits.
            </p>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition"
          >
            <Plus className="w-4 h-4" />
            New Plan
          </button>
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
            <div className="p-8 text-center text-slate-400 text-sm">Loading plans...</div>
          ) : plans.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">No plans created yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Monthly</th>
                    <th className="px-4 py-3 font-medium">Yearly</th>
                    <th className="px-4 py-3 font-medium">Trial</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {plans.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-100">{p.name}</div>
                        <div className="text-xs text-slate-500">{p.code}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-200">
                        {p.currency} {Number(p.priceMonthly).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-slate-200">
                        {p.currency} {Number(p.priceYearly).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-slate-300">{p.trialDays} days</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            p.status === 'ACTIVE'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : p.status === 'ARCHIVED'
                                ? 'bg-slate-700 text-slate-300'
                                : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          onClick={() => openEditPlan(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 text-xs"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          onClick={() => setLimitModalPlan(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          Add Limit
                        </button>
                        {p.status !== 'ACTIVE' && (
                          <button
                            onClick={() => handleStatusChange(p.id, 'ACTIVE')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Activate
                          </button>
                        )}
                        {p.status !== 'ARCHIVED' && (
                          <button
                            onClick={() => handleStatusChange(p.id, 'ARCHIVED')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 text-xs"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            Archive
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

        {showCreate && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <form
              onSubmit={handleCreate}
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-lg font-semibold text-slate-100">Create Subscription Plan</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Plan Name</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    placeholder="Pro Plan"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Code</label>
                  <input
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    placeholder="PRO"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Description</label>
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Monthly (INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.priceMonthly}
                    onChange={(e) => setForm({ ...form, priceMonthly: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Yearly (INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.priceYearly}
                    onChange={(e) => setForm({ ...form, priceYearly: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Trial Days</label>
                  <input
                    type="number"
                    min="0"
                    value={form.trialDays}
                    onChange={(e) => setForm({ ...form, trialDays: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
                >
                  Create Plan
                </button>
              </div>
            </form>
          </div>
        )}

        {editingPlan && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <form
              onSubmit={handleUpdatePlan}
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-lg font-semibold text-slate-100">
                Edit Plan ({editingPlan.code})
              </h2>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Plan Name</label>
                <input
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Description</label>
                <input
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Monthly ({editForm.currency})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editForm.priceMonthly}
                    onChange={(e) => setEditForm({ ...editForm, priceMonthly: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Yearly ({editForm.currency})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editForm.priceYearly}
                    onChange={(e) => setEditForm({ ...editForm, priceYearly: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Trial Days</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.trialDays}
                    onChange={(e) => setEditForm({ ...editForm, trialDays: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={editForm.isPublic}
                  onChange={(e) => setEditForm({ ...editForm, isPublic: e.target.checked })}
                />
                Visible on public/tenant pricing & upgrade page
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        )}

        {limitModalPlan && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <form
              onSubmit={handleAddLimit}
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-lg font-semibold text-slate-100">
                Add Limit to {limitModalPlan.name}
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Metric Code</label>
                  <input
                    required
                    value={limitForm.code}
                    onChange={(e) => setLimitForm({ ...limitForm, code: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Limit Value</label>
                  <input
                    type="number"
                    required
                    value={limitForm.limitValue}
                    onChange={(e) => setLimitForm({ ...limitForm, limitValue: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Display Name</label>
                <input
                  required
                  value={limitForm.name}
                  onChange={(e) => setLimitForm({ ...limitForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLimitModalPlan(null)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
                >
                  Save Limit
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
