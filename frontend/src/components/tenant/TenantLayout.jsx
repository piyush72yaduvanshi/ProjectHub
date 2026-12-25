/**
 * Tenant Workspace Layout
 * Sidebar + Header + Notification Bell for authenticated tenant users
 */

import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { tenantSessionsService } from '../../api/tenantApi';
import { buildWsUrl } from '../../utils/wsClient';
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
  Menu,
  X,
} from 'lucide-react';

export default function TenantLayout({ children }) {
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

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

  useEffect(() => {
    const token = localStorage.getItem('projecthub_token');
    if (!token) return;
    let ws;
    let retryTimer;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const currentToken=localStorage.getItem('projecthub_token');
      if(!currentToken)return;
      ws = new WebSocket(buildWsUrl(currentToken));
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          if (parsed.event === 'notification:new' && parsed.data?.notification) {
            const incoming = parsed.data.notification;
            setNotifications((prev) =>
              prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev]
            );
          }
        } catch {
          // ignore
        }
      };
      ws.onclose = () => {
        if (!disposed) retryTimer = setTimeout(connect, 5000);
      };
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      if (ws) ws.close();
    };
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
    { name: 'My Role Workspace', path: '/workspace/my-work', icon: FolderKanban },
    ...(hasPermission('projects.read')?[{ name: 'Project Dashboard', path: '/workspace/dashboard', icon: LayoutDashboard }]:[]),
    ...(hasPermission('projects.read')?[{ name: 'Analytics', path: '/workspace/analytics', icon: BarChart3 }]:[]),
    ...(hasPermission('projects.read')?[{ name: 'Projects', path: '/workspace/projects', icon: FolderKanban }]:[]),
    ...(hasPermission('intake.read')?[{ name: 'Intake & Clients', path: '/workspace/intake', icon: Inbox }]:[]),
    ...(hasPermission('quotations.read')?[{ name: 'Quotations', path: '/workspace/quotations', icon: FileSpreadsheet }]:[]),
    ...(hasPermission('verification.review')?[{ name: 'Approval Inbox', path: '/workspace/approvals', icon: CheckSquare }]:[]),
    ...(hasPermission('files.read')?[{ name: 'File Library', path: '/workspace/files', icon: FolderOpen }]:[]),
    ...(hasPermission('chat.read')?[{ name: 'Team Chat', path: '/workspace/chat', icon: MessageSquare }]:[]),
    ...(hasPermission('support.read')?[{ name: 'Support Desk', path: '/workspace/support', icon: LifeBuoy }]:[]),
    ...(hasPermission('calendar.read')?[{ name: 'Calendar', path: '/workspace/calendar', icon: Calendar }]:[]),
    { name: 'Notifications', path: '/workspace/notifications', icon: Bell },
    ...(hasPermission('apikeys.manage')?[{ name: 'API & Webhooks', path: '/workspace/integrations', icon: KeyRound }]:[]),
    ...(hasPermission('users.read')
      ? [{ name: 'Users & Invitations', path: '/workspace/users', icon: Users }]
      : []),
    ...(hasPermission('roles.read')
      ? [{ name: 'Roles & Permissions', path: '/workspace/roles', icon: Shield }]
      : []),
    ...(hasPermission('teams.read')
      ? [{ name: 'Teams & Departments', path: '/workspace/teams', icon: Layers }]
      : []),
    ...(hasPermission('finance.read')?[{name:'Project Finance',path:'/workspace/finance',icon:CreditCard}]:[]),
    ...(hasPermission('roles.manage')?[{ name: 'Billing & Plan', path: '/workspace/billing', icon: CreditCard }]:[]),
    { name: 'Profile & Sessions', path: '/workspace/profile', icon: UserCircle },
  ];

  return (
    <div className="min-h-screen bg-[#0b111e] text-slate-200 flex">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-[#111a2b] border-r border-slate-800 hidden md:flex flex-col sticky top-0 h-screen">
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

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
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

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-slate-900 border-r border-slate-800 flex flex-col z-10">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
                  <Box className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-100 truncate">
                    {user?.company?.name || 'Workspace'}
                  </h2>
                  <p className="text-xs text-slate-500 truncate">Tenant Portal</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileNavOpen(false)}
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
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-slate-800 bg-slate-900/30 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-400 truncate">
              Signed in as <span className="text-slate-200 font-medium">{user?.name}</span>
            </div>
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

        <main className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
