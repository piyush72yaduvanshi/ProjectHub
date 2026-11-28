/**
 * Tenant Users & Invitations Management Page (/workspace/users)
 */

import React, { useState, useEffect } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import {
  tenantUsersService,
  tenantInvitationsService,
  tenantRolesService,
} from '../../api/tenantApi';
import { useAuth } from '../../context/AuthContext';
import {
  UserPlus,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  PauseCircle,
  RotateCcw,
  Trash2,
  Mail,
} from 'lucide-react';

export default function TenantUsersPage() {
  const { user: currentUser, hasPermission } = useAuth();
  const [tab, setTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [search, setSearch] = useState('');

  // Invite form modal
  const [showInvite, setShowInvite] = useState(false);
  const [inviteData, setInviteData] = useState({ email: '', name: '', roleId: '' });
  const [inviting, setInviting] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [uRes, iRes, rRes] = await Promise.all([
        tenantUsersService.list(search ? { search } : {}),
        tenantInvitationsService.list(),
        tenantRolesService.list(),
      ]);
      setUsers(uRes.data?.users || []);
      setInvitations(iRes.data?.invitations || []);
      setRoles(rRes.data?.roles || []);
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to load workspace users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [search]);

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    if (inviting) return;
    setInviting(true);
    setError(null);
    try {
      await tenantInvitationsService.invite({
        email: inviteData.email.trim(),
        name: inviteData.name.trim() || undefined,
        roleId: inviteData.roleId || undefined,
      });
      setShowInvite(false);
      setInviteData({ email: '', name: '', roleId: '' });
      setFeedback('Invitation sent successfully.');
      await loadAll();
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to invite user');
    } finally {
      setInviting(false);
    }
  };

  const handleStatusChange = async (userId, status) => {
    try {
      await tenantUsersService.changeStatus(userId, status);
      setFeedback(`User status updated to ${status}.`);
      await loadAll();
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to change status');
    }
  };

  const handleRevokeInvite = async (id) => {
    try {
      await tenantInvitationsService.revoke(id);
      setFeedback('Invitation revoked.');
      await loadAll();
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to revoke invitation');
    }
  };

  return (
    <TenantLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Users &amp; Invitations</h1>
            <p className="text-sm text-slate-400">Manage company members and pending invites</p>
          </div>

          {hasPermission('users.invite') && (
            <button
              type="button"
              onClick={() => setShowInvite(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Invite User</span>
            </button>
          )}
        </div>

        {feedback && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-sm text-rose-300 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1 text-xs underline cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* Tabs & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition cursor-pointer ${
                tab === 'users'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              Users ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('invitations')}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition cursor-pointer ${
                tab === 'invitations'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              Invitations ({invitations.length})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or email..."
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-200"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading...</div>
        ) : tab === 'users' ? (
          <div className="bg-slate-900/50 border border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs uppercase text-slate-400">
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Roles</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="px-5 py-10 text-center text-slate-500">
                      No users found
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-800/30">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-200">{u.name}</p>
                        <p className="text-xs text-slate-400">{u.email}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {(u.roles || []).map((r) => (
                            <span
                              key={r.id}
                              className="px-2 py-0.5 text-xs rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20"
                            >
                              {r.name}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="px-2 py-0.5 text-xs rounded bg-slate-800 text-slate-200">
                          {u.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2">
                        {u.id !== currentUser?.id &&
                          hasPermission('users.manage_status') &&
                          u.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(u.id, 'SUSPENDED')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-rose-500/10 text-rose-300 border border-rose-500/20 cursor-pointer"
                            >
                              <PauseCircle className="w-3.5 h-3.5" /> Suspend
                            </button>
                          )}
                        {u.id !== currentUser?.id &&
                          hasPermission('users.manage_status') &&
                          (u.status === 'SUSPENDED' || u.status === 'INACTIVE') && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(u.id, 'ACTIVE')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Reactivate
                            </button>
                          )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bg-slate-900/50 border border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs uppercase text-slate-400">
                  <th className="px-5 py-3.5">Invitee</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Expires</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {invitations.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="px-5 py-10 text-center text-slate-500">
                      No invitations found
                    </td>
                  </tr>
                ) : (
                  invitations.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-200">{inv.name || inv.email}</p>
                        <p className="text-xs text-slate-400">{inv.email}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="px-2 py-0.5 text-xs rounded bg-slate-800 text-slate-200">
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-400">
                        {new Date(inv.expiresAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {inv.status === 'PENDING' && hasPermission('users.invite') && (
                          <button
                            type="button"
                            onClick={() => handleRevokeInvite(inv.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-rose-500/10 text-rose-300 border border-rose-500/20 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h2 className="text-lg font-semibold text-slate-100 mb-4 flex items-center gap-2">
              <Mail className="w-5 h-5 text-indigo-400" /> Invite User
            </h2>
            <form onSubmit={handleInviteSubmit} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={inviteData.email}
                  onChange={(e) => setInviteData({ ...inviteData, email: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Name</label>
                <input
                  type="text"
                  value={inviteData.name}
                  onChange={(e) => setInviteData({ ...inviteData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Tenant Role</label>
                <select
                  value={inviteData.roleId}
                  onChange={(e) => setInviteData({ ...inviteData, roleId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
                >
                  <option value="">Select role (optional)</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInvite(false)}
                  className="px-4 py-2 text-sm text-slate-300 bg-slate-800 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviting}
                  className="px-4 py-2 text-sm text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg disabled:opacity-50"
                >
                  {inviting ? 'Sending...' : 'Send Invite'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </TenantLayout>
  );
}
