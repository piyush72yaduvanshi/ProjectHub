/**
 * Admin Header
 * Top bar with admin info and logout
 */

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { LogOut, User } from 'lucide-react';

export default function AdminHeader() {
  const navigate = useNavigate();
  const { admin, logout } = useAdminAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  return (
    <header className="bg-slate-900/50 border-b border-slate-800 px-6 py-4">
      <div className="flex items-center justify-between">
        {/* Left: Empty for now, can add breadcrumbs later */}
        <div></div>

        {/* Right: Admin info and logout */}
        <div className="flex items-center gap-4">
          {/* Admin Info */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-slate-200">
                {admin?.name || 'Admin'}
              </p>
              <p className="text-xs text-slate-500">{admin?.role || 'ADMIN'}</p>
            </div>
          </div>

          {/* Logout Button */}
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}
