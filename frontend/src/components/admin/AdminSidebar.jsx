/**
 * Admin Sidebar
 * Navigation for admin panel
 */

import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ShieldCheck,
  Building2,
  Package,
  Repeat,
  CreditCard,
  Activity,
  BarChart3,
  Globe,
  LifeBuoy,
} from 'lucide-react';

export default function AdminSidebar({ onNavigate }) {
  const navItems = [
    {
      name: 'Dashboard',
      path: '/admin/dashboard',
      icon: LayoutDashboard,
    },
    {
      name: 'Companies',
      path: '/admin/companies',
      icon: Building2,
    },
    {
      name: 'Plans & Limits',
      path: '/admin/plans',
      icon: Package,
    },
    {
      name: 'Subscriptions',
      path: '/admin/subscriptions',
      icon: Repeat,
    },
    {
      name: 'Billing & Revenue',
      path: '/admin/billing',
      icon: CreditCard,
    },
    {
      name: 'Operations',
      path: '/admin/operations',
      icon: Activity,
    },
    {
      name: 'Analytics',
      path: '/admin/analytics',
      icon: BarChart3,
    },
    {
      name: 'Site & Coupons',
      path: '/admin/site-config',
      icon: Globe,
    },
    {
      name: 'Support Desk',
      path: '/admin/support',
      icon: LifeBuoy,
    },
  ];

  return (
    <aside className="w-64 bg-slate-900/95 border-r border-slate-800 flex flex-col h-full">
      {/* Logo/Brand */}
      <div className="p-6 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              ProjectHub
            </h2>
            <p className="text-xs text-slate-500">Platform Admin</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4">
        <ul className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                      isActive
                        ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                        : 'text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'
                    }`
                  }
                >
                  <Icon className="w-5 h-5 flex-shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer Info */}
      <div className="p-4 border-t border-slate-800">
        <p className="text-xs text-slate-500 text-center">
          Super Admin Panel
        </p>
      </div>
    </aside>
  );
}
