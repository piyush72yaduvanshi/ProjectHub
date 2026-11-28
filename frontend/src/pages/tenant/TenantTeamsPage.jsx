/**
 * Tenant Teams & Departments Page (/workspace/teams)
 */

import React, { useState, useEffect } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantTeamsService } from '../../api/tenantApi';
import { useAuth } from '../../context/AuthContext';
import { Layers, Plus, AlertCircle, CheckCircle2 } from 'lucide-react';

export default function TenantTeamsPage() {
  const { hasPermission } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [deptName, setDeptName] = useState('');
  const [teamForm, setTeamForm] = useState({ name: '', departmentId: '' });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dRes, tRes] = await Promise.all([
        tenantTeamsService.listDepartments(),
        tenantTeamsService.listTeams(),
      ]);
      setDepartments(dRes.data?.departments || []);
      setTeams(tRes.data?.teams || []);
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to load teams');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateDept = async (e) => {
    e.preventDefault();
    if (!deptName.trim()) return;
    try {
      await tenantTeamsService.createDepartment({ name: deptName.trim() });
      setDeptName('');
      setFeedback('Department created.');
      await loadData();
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to create department');
    }
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    if (!teamForm.name.trim() || !teamForm.departmentId) return;
    try {
      await tenantTeamsService.createTeam(teamForm);
      setTeamForm({ name: '', departmentId: '' });
      setFeedback('Team created.');
      await loadData();
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to create team');
    }
  };

  return (
    <TenantLayout>
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Teams &amp; Departments</h1>
          <p className="text-sm text-slate-400">Organize your company structure</p>
        </div>

        {feedback && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-sm text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        )}

        {hasPermission('teams.manage') && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={handleCreateDept}
              className="bg-slate-900/50 border border-slate-800 rounded-xl p-4 flex gap-2"
            >
              <input
                type="text"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="New department name..."
                className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Dept
              </button>
            </form>

            <form
              onSubmit={handleCreateTeam}
              className="bg-slate-900/50 border border-slate-800 rounded-xl p-4 flex gap-2"
            >
              <input
                type="text"
                value={teamForm.name}
                onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                placeholder="New team name..."
                className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
              />
              <select
                value={teamForm.departmentId}
                onChange={(e) => setTeamForm({ ...teamForm, departmentId: e.target.value })}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
              >
                <option value="">Dept</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Team
              </button>
            </form>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-400">Loading...</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {teams.map((t) => (
              <div
                key={t.id}
                className="bg-slate-900/50 border border-slate-800 rounded-xl p-5 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-400" />
                  <h3 className="font-semibold text-slate-100">{t.name}</h3>
                </div>
                <p className="text-xs text-slate-400">
                  Department: {t.department?.name || '—'} · Members: {t.members?.length || 0}
                </p>
              </div>
            ))}
            {teams.length === 0 && (
              <p className="text-sm text-slate-500">No teams created yet.</p>
            )}
          </div>
        )}
      </div>
    </TenantLayout>
  );
}
