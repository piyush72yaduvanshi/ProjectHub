/**
 * Tenant API Keys, Webhooks & Automation (/workspace/integrations)
 */

import React, { useState, useEffect, useCallback } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantIntegrationsService } from '../../api/tenantApi';
import { KeyRound, Webhook, Zap, Plus } from 'lucide-react';

export default function TenantIntegrationsPage() {
  const [apiKeys, setApiKeys] = useState([]);
  const [webhooks, setWebhooks] = useState([]);
  const [rules, setRules] = useState([]);
  const [keyName, setKeyName] = useState('');
  const [newPlainKey, setNewPlainKey] = useState('');
  const [whForm, setWhForm] = useState({ name: '', url: '' });
  const [ruleForm, setRuleForm] = useState({ name: '', trigger: 'PROJECT_CREATED' });
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [k, w, r] = await Promise.all([
        tenantIntegrationsService.listApiKeys(),
        tenantIntegrationsService.listWebhooks(),
        tenantIntegrationsService.listAutomation(),
      ]);
      setApiKeys(k.data?.apiKeys || []);
      setWebhooks(w.data?.webhooks || []);
      setRules(r.data?.rules || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load integrations');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-6xl">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">API Toolkit, Webhooks & Automation</h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage hashed API keys, HMAC-signed outgoing webhooks, and safe workflow rules.
          </p>
        </div>

        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}
        {newPlainKey && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
            Store your new API key now (shown once): <code className="font-mono">{newPlainKey}</code>
          </div>
        )}

        {/* API Keys */}
        <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-400" /> API Keys
          </h2>
          <div className="flex gap-2">
            <input
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="Key name (e.g. CI Pipeline)"
              className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <button
              onClick={async () => {
                if (!keyName.trim()) return;
                const res = await tenantIntegrationsService.createApiKey({ name: keyName });
                setNewPlainKey(res.data?.plaintextKeyOnce || '');
                setKeyName('');
                await loadAll();
              }}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Generate Key
            </button>
          </div>
          <div className="space-y-1.5">
            {apiKeys.map((k) => (
              <div key={k.id} className="flex items-center justify-between p-2.5 rounded bg-slate-950 border border-slate-800 text-xs">
                <span className="text-slate-200">{k.name} (<code>{k.keyPrefix}...</code>)</span>
                {k.revokedAt ? (
                  <span className="text-red-400">REVOKED</span>
                ) : (
                  <button
                    onClick={async () => {
                      await tenantIntegrationsService.revokeApiKey(k.id);
                      await loadAll();
                    }}
                    className="px-2.5 py-1 rounded bg-red-600/20 text-red-300"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Outgoing Webhooks */}
        <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <Webhook className="w-4 h-4 text-indigo-400" /> Outgoing Webhooks
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              value={whForm.name}
              onChange={(e) => setWhForm({ ...whForm, name: e.target.value })}
              placeholder="Webhook name"
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <input
              value={whForm.url}
              onChange={(e) => setWhForm({ ...whForm, url: e.target.value })}
              placeholder="https://example.com/webhook"
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <button
              onClick={async () => {
                if (!whForm.name || !whForm.url) return;
                await tenantIntegrationsService.createWebhook(whForm);
                setWhForm({ name: '', url: '' });
                await loadAll();
              }}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs"
            >
              Register Webhook
            </button>
          </div>
          <div className="space-y-1.5">
            {webhooks.map((w) => (
              <div key={w.id} className="flex items-center justify-between p-2.5 rounded bg-slate-950 border border-slate-800 text-xs">
                <span className="text-slate-200">{w.name} — {w.url}</span>
                <button
                  onClick={async () => {
                    await tenantIntegrationsService.toggleWebhook(w.id);
                    await loadAll();
                  }}
                  className="px-2.5 py-1 rounded bg-slate-800 text-slate-200"
                >
                  {w.isActive ? 'Active (Disable)' : 'Disabled (Enable)'}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Automation Rules */}
        <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" /> Safe Workflow Automation
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              value={ruleForm.name}
              onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
              placeholder="Rule name"
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <select
              value={ruleForm.trigger}
              onChange={(e) => setRuleForm({ ...ruleForm, trigger: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            >
              {['PROJECT_CREATED', 'TASK_ASSIGNED', 'SUPPORT_TICKET_CREATED', 'QA_FAILED', 'PROJECT_DELIVERED', 'PAYMENT_FAILED'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button
              onClick={async () => {
                if (!ruleForm.name) return;
                await tenantIntegrationsService.createAutomation(ruleForm);
                setRuleForm({ name: '', trigger: 'PROJECT_CREATED' });
                await loadAll();
              }}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs"
            >
              Add Rule
            </button>
          </div>
          <div className="space-y-1.5">
            {rules.map((r) => (
              <div key={r.id} className="flex items-center justify-between p-2.5 rounded bg-slate-950 border border-slate-800 text-xs">
                <span className="text-slate-200">{r.name} ({r.trigger})</span>
                <button
                  onClick={async () => {
                    await tenantIntegrationsService.executeAutomation(r.id);
                    await loadAll();
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-600/20 text-emerald-300"
                >
                  Run Now
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </TenantLayout>
  );
}
