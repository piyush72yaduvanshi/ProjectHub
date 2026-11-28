/**
 * Tenant Profile, Password Change & Active Sessions Page (/workspace/profile)
 */

import React, { useState, useEffect } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import {
  tenantUsersService,
  tenantAuthService,
  tenantSessionsService,
} from '../../api/tenantApi';
import { Laptop, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';

export default function TenantProfileSessionsPage() {
  const [profile, setProfile] = useState({ name: '', phone: '' });
  const [sessions, setSessions] = useState([]);
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);

  const loadAll = async () => {
    try {
      const [pRes, sRes] = await Promise.all([
        tenantUsersService.getProfile(),
        tenantSessionsService.list(),
      ]);
      const u = pRes.data?.user;
      if (u) setProfile({ name: u.name || '', phone: u.phone || '' });
      setSessions(sRes.data?.sessions || []);
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to load profile');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await tenantUsersService.updateProfile(profile);
      setFeedback('Profile updated.');
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to update profile');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await tenantAuthService.changePassword(passwords.currentPassword, passwords.newPassword);
      setPasswords({ currentPassword: '', newPassword: '' });
      setFeedback('Password changed and other sessions revoked.');
      await loadAll();
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to change password');
    }
  };

  const handleRevokeSession = async (id) => {
    try {
      await tenantSessionsService.revoke(id);
      setFeedback('Session revoked.');
      await loadAll();
    } catch (err) {
      setError(typeof err === 'string' ? err : err?.message || 'Failed to revoke session');
    }
  };

  return (
    <TenantLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <h1 className="text-2xl font-bold text-slate-100">Profile &amp; Active Sessions</h1>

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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveProfile}
            className="bg-slate-900/50 border border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-lg font-semibold text-slate-100">My Profile</h2>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Phone</label>
              <input
                type="text"
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              Save Profile
            </button>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="bg-slate-900/50 border border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-lg font-semibold text-slate-100">Change Password</h2>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">New Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              Update Password
            </button>
          </form>
        </div>

        <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-100">Active Sessions</h2>
          <div className="space-y-3">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between p-3.5 bg-slate-950/60 border border-slate-800 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <Laptop className="w-5 h-5 text-indigo-400" />
                  <div>
                    <p className="text-sm text-slate-200 font-medium">
                      {s.isCurrent ? 'Current Session' : 'Active Session'}
                    </p>
                    <p className="text-xs text-slate-400">
                      {s.ipAddress || 'Unknown IP'} · {s.userAgent || 'Browser'}
                    </p>
                  </div>
                </div>
                {!s.isCurrent && (
                  <button
                    type="button"
                    onClick={() => handleRevokeSession(s.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </TenantLayout>
  );
}
