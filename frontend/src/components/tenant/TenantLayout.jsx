/**
 * Tenant Workspace Layout
 * Sidebar + Header + Notification Bell for authenticated tenant users
 */

import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { tenantSessionsService } from '../../api/tenantApi';
import {
  Users,
  Shield,
  Layers,
  UserCircle,
  LogOut,
  Bell,
  Box,
  CreditCard,
  LayoutDashboard,
  FolderKanban,
  Inbox,
  FileSpreadsheet,
  CheckSquare,
  FolderOpen,
  MessageSquare,
  LifeBuoy,
  Calendar,
  KeyRound,
  BarChart3,
} from 'lucide-react';

export default function TenantLayout({ children }) {
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);

  useEffect(() => {
    const loadNotifs = async () => {
      try {
        const res = await tenantSessionsService.listNotifications();
        if (res?.success) {
          setNotifications(res.data?.notifications || []);
        }
      } catch {
        // ignore
      }
    };
    loadNotifs();
  }, []);

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const markRead = async (id) => {
    try {
      await tenantSessionsService.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { name: 'Project Dashboard', path: '/workspace/dashboard', icon: LayoutDashboard },
    { name: 'Analytics', path: '/workspace/analytics', icon: BarChart3 },
    { name: 'Projects', path: '/workspace/projects', icon: FolderKanban },
    { name: 'Intake & Clients', path: '/workspace/intake', icon: Inbox },
    { name: 'Quotations', path: '/workspace/quotations', icon: FileSpreadsheet },
    { name: 'Approval Inbox', path: '/workspace/approvals', icon: CheckSquare },
    { name: 'File Library', path: '/workspace/files', icon: FolderOpen },
    { name: 'Team Chat', path: '/workspace/chat', icon: MessageSquare },
    { name: 'Support Desk', path: '/workspace/support', icon: LifeBuoy },
    { name: 'Calendar', path: '/workspace/calendar', icon: Calendar },
    { name: 'Notifications', path: '/workspace/notifications', icon: Bell },
    { name: 'API & Webhooks', path: '/workspace/integrations', icon: KeyRound },
    ...(hasPermission('users.read')
      ? [{ name: 'Users & Invitations', path: '/workspace/users', icon: Users }]
      : []),
    ...(hasPermission('roles.read')
      ? [{ name: 'Roles & Permissions', path: '/workspace/roles', icon: Shield }]
      : []),
    ...(hasPermission('teams.read')
      ? [{ name: 'Teams & Departments', path: '/workspace/teams', icon: Layers }]
      : []),
    { name: 'Billing & Plan', path: '/workspace/billing', icon: CreditCard },
    { name: 'Profile & Sessions', path: '/workspace/profile', icon: UserCircle },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900/50 border-r border-slate-800 hidden md:flex flex-col">
        <div className="p-6 border-b border-slate-800 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
            <Box className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-100 truncate">
              {user?.company?.name || 'Workspace'}
            </h2>
            <p className="text-xs text-slate-500 truncate">Tenant Portal</p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`
                }
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-slate-800 bg-slate-900/30 px-6 flex items-center justify-between">
          <div className="text-sm text-slate-400">
            Signed in as <span className="text-slate-200 font-medium">{user?.name}</span>
          </div>

          <div className="flex items-center gap-3 relative">
            <button
              type="button"
              onClick={() => setShowNotifs((v) => !v)}
              className="relative p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-indigo-500" />
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 top-12 w-80 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl p-3 z-40 max-h-80 overflow-y-auto">
                <p className="text-xs font-semibold text-slate-300 mb-2">Notifications</p>
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No notifications</p>
                ) : (
                  <div className="space-y-2">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => !n.readAt && markRead(n.id)}
                        className={`p-2.5 rounded-lg border text-xs cursor-pointer ${
                          n.readAt
                            ? 'bg-slate-950/30 border-slate-800 text-slate-400'
                            : 'bg-indigo-500/10 border-indigo-500/20 text-slate-200'
                        }`}
                      >
                        <p className="font-semibold mb-0.5">{n.title}</p>
                        <p>{n.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
