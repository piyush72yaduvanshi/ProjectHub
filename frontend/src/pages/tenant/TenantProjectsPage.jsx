/**
 * Tenant Projects Directory & Creation (/workspace/projects)
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantProjectsService } from '../../api/tenantApi';
import { FolderKanban, Plus, Search, Archive, RotateCcw } from 'lucide-react';

export default function TenantProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', priority: '3', targetEndDate: '' });

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (stageFilter) params.stage = stageFilter;
      const res = await tenantProjectsService.list(params);
      if (res?.success) setProjects(res.data?.projects || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  }, [search, stageFilter]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await tenantProjectsService.create({
        name: form.name.trim(),
        description: form.description.trim(),
        priority: Number(form.priority),
        targetEndDate: form.targetEndDate || null,
      });
      setShowCreate(false);
      setForm({ name: '', description: '', priority: '3', targetEndDate: '' });
      await loadProjects();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create project');
    }
  };

  const handleArchiveToggle = async (p) => {
    try {
      if (p.status === 'ARCHIVED') await tenantProjectsService.restore(p.id);
      else await tenantProjectsService.archive(p.id);
      await loadProjects();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    }
  };

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              <FolderKanban className="w-6 h-6 text-indigo-400" />
              Projects
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Manage end-to-end project delivery from Intake to Closure.
            </p>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or code..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 text-sm"
            />
          </div>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 text-sm"
          >
            <option value="">All Stages</option>
            {['INTAKE', 'QUOTATION', 'STUDY', 'DOCUMENTATION', 'DESIGN', 'VERIFICATION', 'PUBLISHED', 'EXECUTION', 'QA', 'DELIVERED'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}

        <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading projects...</div>
          ) : projects.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">No projects found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Code</th>
                    <th className="px-4 py-3 font-medium">Project</th>
                    <th className="px-4 py-3 font-medium">Stage</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {projects.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-mono text-xs text-indigo-300">{p.code}</td>
                      <td className="px-4 py-3">
                        <Link to={`/workspace/projects/${p.id}`} className="font-medium text-slate-100 hover:underline">
                          {p.name}
                        </Link>
                        {p.client && <div className="text-xs text-slate-500">{p.client.name}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-xs bg-indigo-500/15 text-indigo-300">
                          {p.stage}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-300">{p.status}</td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <Link
                          to={`/workspace/projects/${p.id}`}
                          className="px-2.5 py-1 rounded bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs"
                        >
                          Open Workspace
                        </Link>
                        <Link to={`/workspace/projects/${p.id}/agile`} className="px-2.5 py-1 rounded bg-indigo-600 text-white text-xs">Agile & AI</Link>
                        <button
                          onClick={() => handleArchiveToggle(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                        >
                          {p.status === 'ARCHIVED' ? <RotateCcw className="w-3 h-3" /> : <Archive className="w-3 h-3" />}
                          {p.status === 'ARCHIVED' ? 'Restore' : 'Archive'}
                        </button>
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
            <form onSubmit={handleCreate} className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
              <h2 className="text-lg font-semibold text-slate-100">Create Project</h2>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Project Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Scope / Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Priority (1-5)</label>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Target Date</label>
                  <input
                    type="date"
                    value={form.targetEndDate}
                    onChange={(e) => setForm({ ...form, targetEndDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-sm">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium">
                  Create
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </TenantLayout>
  );
}
