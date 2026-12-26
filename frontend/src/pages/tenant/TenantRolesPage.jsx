/**
 * Tenant Roles & Permissions Page (/workspace/roles)
 */

import React, { useState, useEffect } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantRolesService } from '../../api/tenantApi';
import { useAuth } from '../../context/AuthContext';
import { Shield, Plus, AlertCircle, CheckCircle2 } from 'lucide-react';

const common=['projects.read','tasks.read','documents.read','files.read','chat.read','calendar.read'];
const lead=[...common,'tasks.manage','teams.read','designs.read','qa.read','verification.review'];
const templates=[
 ['Business Development Executive',['intake.read','intake.manage','quotations.read','quotations.manage','projects.read','projects.create','calendar.read','calendar.manage']],
 ['Accounts & Finance',['finance.read','finance.manage','quotations.read','quotations.approve']],
 ['Development Head',[...lead,'projects.update','projects.transition','qa.signoff','delivery.manage']],
 ['Backend Development Head',lead],
 ['Frontend Development Head',lead],
 ['QA & Testing Head',[...common,'qa.read','qa.manage','qa.signoff']],
 ['Design Head',[...common,'designs.read','designs.manage','designs.approve']],
 ['Developer',[...common,'tasks.manage','chat.send']],
 ['Junior Developer',[...common,'tasks.manage','chat.send']],
 ['QA Tester',[...common,'qa.read','qa.manage']],
 ['Designer',[...common,'designs.read','designs.manage']]
];
export default function TenantRolesPage() {
  const { hasPermission } = useAuth();
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [roleForm, setRoleForm] = useState({ name: '', description: '', permissionIds: [] });

  const loadRoles = async () => {
    setLoading(true);
    setError(null);
    try {
      const [rRes, pRes] = await Promise.all([
        tenantRolesService.list(),
        tenantRolesService.listPermissions(),
      ]);
      setRoles(rRes.data?.roles || []);
      setPermissions(pRes.data?.permissions || []);
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to load roles');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoles();
  }, []);

  const handleCreateRole = async (e) => {
    e.preventDefault();
    try {
      await tenantRolesService.create(roleForm);
      setShowCreate(false);
      setRoleForm({ name: '', description: '', permissionIds: [] });
      setFeedback('Custom role created.');
      await loadRoles();
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to create role');
    }
  };

  return (
    <TenantLayout>
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Roles &amp; Permissions</h1>
            <p className="text-sm text-slate-400">Tenant-scoped roles and access control</p>
          </div>
          {hasPermission('roles.manage') && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create Role
            </button>
          )}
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

        {loading ? (
          <p className="text-sm text-slate-400">Loading roles...</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {roles.map((role) => (
              <div
                key={role.id}
                className="bg-slate-900/50 border border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <Shield className="w-5 h-5 text-indigo-400" />
                    <div>
                      <h3 className="font-semibold text-slate-100">{role.name}</h3>
                      <p className="text-xs text-slate-500 font-mono">{role.slug}</p>
                    </div>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {role.isSystem ? 'System' : 'Custom'} · {role.userCount} users
                  </span>
                </div>
                {role.description && (
                  <p className="text-xs text-slate-400">{role.description}</p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {(role.permissions || []).map((p) => (
                    <span
                      key={p.id}
                      className="px-2 py-0.5 text-xs rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-mono"
                    >
                      {p.code}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h2 className="text-lg font-semibold text-slate-100 mb-4">Create Custom Role</h2>
            <form onSubmit={handleCreateRole} className="space-y-4">
              <label className="block text-xs text-slate-300">Role template (optional)
              <select className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded mt-1" value="" onChange={e=>{
                const template=templates.find(([name])=>name===e.target.value);
                if(template)setRoleForm({name:template[0],description:'Review and customize access for '+template[0],permissionIds:permissions.filter(p=>template[1].includes(p.code)).map(p=>p.id)});
              }}><option value="">Choose a starter template</option>{templates.map(([name])=><option key={name}>{name}</option>)}</select></label>
              <p className="text-xs text-slate-400">Templates prefill available permissions for review; they do not assign roles or bypass project membership rules.</p>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Role Name *</label>
                <input
                  type="text"
                  required
                  value={roleForm.name}
                  onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Description</label>
                <input
                  type="text"
                  value={roleForm.description}
                  onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
                />
              </div>
              {permissions.length > 0 && (
                <div className="max-h-40 overflow-y-auto space-y-1.5 border border-slate-800 rounded-lg p-3">
                  {permissions.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={roleForm.permissionIds.includes(p.id)}
                        onChange={() =>
                          setRoleForm((prev) => ({
                            ...prev,
                            permissionIds: prev.permissionIds.includes(p.id)
                              ? prev.permissionIds.filter((id) => id !== p.id)
                              : [...prev.permissionIds, p.id],
                          }))
                        }
                      />
                      <span className="font-mono">{p.code}</span>
                    </label>
                  ))}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-sm text-slate-300 bg-slate-800 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </TenantLayout>
  );
}
