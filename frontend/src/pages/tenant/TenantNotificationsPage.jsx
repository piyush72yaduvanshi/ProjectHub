/**
 * Tenant Notification Center & Preferences (/workspace/notifications)
 */

import React, { useState, useEffect, useCallback } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantNotificationCenterService } from '../../api/tenantApi';
import { Bell, CheckCheck } from 'lucide-react';

export default function TenantNotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [prefs, setPrefs] = useState({ emailNotifications: true, inAppNotifications: true, digestEnabled: false });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [nRes, pRes] = await Promise.all([
        tenantNotificationCenterService.list(),
        tenantNotificationCenterService.getPreferences(),
      ]);
      setNotifications(nRes.data?.notifications || []);
      if (pRes.data?.preferences) setPrefs(pRes.data.preferences);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSavePrefs = async (next) => {
    setPrefs(next);
    await tenantNotificationCenterService.updatePreferences(next);
    setNotice('Preferences saved.');
  };

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-4xl">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <Bell className="w-6 h-6 text-indigo-400" />
            Notification Center
          </h1>
          <button
            onClick={async () => {
              await tenantNotificationCenterService.markAllRead();
              await loadAll();
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
          >
            <CheckCheck className="w-4 h-4" /> Mark All Read
          </button>
        </div>

        {notice && <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{notice}</div>}

        <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-wrap gap-6 text-sm text-slate-200">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(prefs.inAppNotifications)}
              onChange={(e) => handleSavePrefs({ ...prefs, inAppNotifications: e.target.checked })}
            />
            In-App Notifications
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(prefs.emailNotifications)}
              onChange={(e) => handleSavePrefs({ ...prefs, emailNotifications: e.target.checked })}
            />
            Email Notifications
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(prefs.digestEnabled)}
              onChange={(e) => handleSavePrefs({ ...prefs, digestEnabled: e.target.checked })}
            />
            Daily Digest
          </label>
        </div>

        <div className="bg-slate-900/60 border border-slate-800 rounded-xl divide-y divide-slate-800/70">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading notifications...</div>
          ) : notifications.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">You are all caught up!</div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="p-4 flex items-center justify-between text-sm">
                <div>
                  <div className={`font-medium ${n.readAt ? 'text-slate-400' : 'text-slate-100'}`}>{n.title}</div>
                  <div className="text-xs text-slate-500">{n.message}</div>
                </div>
                {!n.readAt && (
                  <button
                    onClick={async () => {
                      await tenantNotificationCenterService.markRead(n.id);
                      await loadAll();
                    }}
                    className="px-2.5 py-1 rounded bg-indigo-600/20 text-indigo-300 text-xs"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </TenantLayout>
  );
}
