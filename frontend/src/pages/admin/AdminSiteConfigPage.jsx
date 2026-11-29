import React, { useState, useEffect, useCallback } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminSiteConfigService } from '../../api/adminApi';
import {
  Globe,
  Tag,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Eye,
  Sparkles,
  Layout,
  Link2,
  Megaphone,
  Copy,
  Check,
  Box,
  Gift,
} from 'lucide-react';

const BANNER_PREVIEW_CLASSES = {
  indigo: 'from-indigo-600 to-blue-600 text-white',
  emerald: 'from-emerald-600 to-teal-600 text-white',
  amber: 'from-amber-400 to-orange-400 text-slate-950',
  rose: 'from-rose-600 to-pink-600 text-white',
};

const TABS = [
  { id: 'branding', label: 'Branding & Banner', icon: Megaphone },
  { id: 'hero', label: 'Hero & Copy', icon: Layout },
  { id: 'sitemap', label: 'Sitemap & Links', icon: Link2 },
  { id: 'coupons', label: 'Coupons & Offers', icon: Tag },
  { id: 'referrals', label: 'Referral Program', icon: Gift },
];

export default function AdminSiteConfigPage() {
  const [activeTab, setActiveTab] = useState('branding');
  const [config, setConfig] = useState(null);
  const [coupons, setCoupons] = useState([]);
  const [referralStats, setReferralStats] = useState(null);
  const [referralForm, setReferralForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const [newLink, setNewLink] = useState({ label: '', href: '' });
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    title: '',
    description: '',
    discountType: 'PERCENTAGE',
    discountValue: '15',
    showOnLanding: true,
    isActive: true,
    expiresAt: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminSiteConfigService.get();
      if (res?.success) {
        setConfig(res.data?.config || null);
        setCoupons(res.data?.coupons || []);
        setReferralStats(res.data?.referralStats || null);
        setReferralForm(res.data?.referralStats?.program || null);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load site configuration');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveReferral = async (e) => {
    e.preventDefault();
    if (!referralForm) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await adminSiteConfigService.updateReferral({
        ...referralForm,
        referrerRewardValue: Number(referralForm.referrerRewardValue),
        refereeRewardValue: Number(referralForm.refereeRewardValue),
      });
      if (res?.success) {
        setReferralForm(res.data.program);
        setNotice('Referral program settings saved!');
        await load();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save referral settings');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveConfig = async (e) => {
    if (e) e.preventDefault();
    if (!config) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await adminSiteConfigService.update(config);
      if (res?.success) {
        setConfig(res.data.config);
        setNotice('Site configuration saved and synced to the public landing page.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save site configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleAddLink = () => {
    if (!newLink.label.trim() || !newLink.href.trim()) return;
    setConfig((prev) => ({
      ...prev,
      sitemapLinks: [
        ...(prev.sitemapLinks || []),
        {
          id: `nav-${Date.now()}`,
          label: newLink.label.trim(),
          href: newLink.href.trim(),
          enabled: true,
        },
      ],
    }));
    setNewLink({ label: '', href: '' });
  };

  const handleToggleLink = (id) => {
    setConfig((prev) => ({
      ...prev,
      sitemapLinks: (prev.sitemapLinks || []).map((l) =>
        l.id === id ? { ...l, enabled: !l.enabled } : l
      ),
    }));
  };

  const handleRemoveLink = (id) => {
    setConfig((prev) => ({
      ...prev,
      sitemapLinks: (prev.sitemapLinks || []).filter((l) => l.id !== id),
    }));
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await adminSiteConfigService.createCoupon({
        ...newCoupon,
        discountValue: Number(newCoupon.discountValue),
        expiresAt: newCoupon.expiresAt || null,
      });
      setNewCoupon({
        code: '',
        title: '',
        description: '',
        discountType: 'PERCENTAGE',
        discountValue: '15',
        showOnLanding: true,
        isActive: true,
        expiresAt: '',
      });
      setNotice('Coupon created and synced!');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create coupon');
    }
  };

  const handleToggleCoupon = async (coupon, field) => {
    setError('');
    try {
      await adminSiteConfigService.updateCoupon(coupon.id, { [field]: !coupon[field] });
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update coupon');
    }
  };

  const handleDeleteCoupon = async (id) => {
    setError('');
    try {
      await adminSiteConfigService.deleteCoupon(id);
      setNotice('Coupon removed.');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove coupon');
    }
  };

  const copyCode = (code, id) => {
    navigator.clipboard?.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1500);
  };

  const activeCouponsCount = coupons.filter((c) => c.isActive).length;
  const landingCouponsCount = coupons.filter((c) => c.isActive && c.showOnLanding).length;

  return (
    <AdminLayout>
      <div className="p-6 max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/60 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center">
              <Globe className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-100">
                Site CMS, Sitemap & Coupons
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                Customize branding, announcement banner, hero copy, navigation links, and live promo coupons.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-sm font-medium transition"
            >
              <Eye className="w-4 h-4 text-indigo-400" />
              Preview Site
            </a>
            {activeTab !== 'coupons' && activeTab !== 'referrals' && config && (
              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-lg shadow-indigo-600/20 transition cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            )}
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          {TABS.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40'
                    : 'bg-slate-900/50 text-slate-400 border border-slate-800 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
                {t.id === 'coupons' && (
                  <span className="ml-1 px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[11px] font-bold">
                    {coupons.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {loading || !config ? (
          <div className="p-12 text-center text-slate-400 bg-slate-900/40 border border-slate-800 rounded-2xl">
            Loading site configuration...
          </div>
        ) : (
          <>
            {/* TAB 1: BRANDING & BANNER */}
            {activeTab === 'branding' && (
              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-6">
                  <div>
                    <h2 className="text-base font-semibold text-slate-100">Brand Identity</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Controls the navbar logo and workspace brand name on public pages.
                    </p>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">
                        Brand / Logo Name
                      </label>
                      <input
                        value={config.brandName || ''}
                        onChange={(e) => setConfig({ ...config, brandName: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">
                        Custom Logo Image URL (optional)
                      </label>
                      <input
                        value={config.logoUrl || ''}
                        onChange={(e) => setConfig({ ...config, logoUrl: e.target.value })}
                        placeholder="https://.../logo.png"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="pt-5 border-t border-slate-800 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-semibold text-slate-100">
                          Top Announcement Banner
                        </h3>
                        <p className="text-xs text-slate-400">
                          Shown at the very top of the landing page for promotions or releases.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            announcement: {
                              ...config.announcement,
                              enabled: !config.announcement?.enabled,
                            },
                          })
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                          config.announcement?.enabled
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {config.announcement?.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>

                    <div className="grid sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Badge</label>
                        <input
                          value={config.announcement?.badge || ''}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              announcement: { ...config.announcement, badge: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-slate-400 mb-1">Banner Message</label>
                        <input
                          value={config.announcement?.text || ''}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              announcement: { ...config.announcement, text: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Color Theme</label>
                        <select
                          value={config.announcement?.theme || 'indigo'}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              announcement: { ...config.announcement, theme: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                        >
                          <option value="indigo">Indigo</option>
                          <option value="emerald">Emerald</option>
                          <option value="amber">Amber</option>
                          <option value="rose">Rose</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">CTA Text</label>
                        <input
                          value={config.announcement?.ctaText || ''}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              announcement: { ...config.announcement, ctaText: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">CTA Link</label>
                        <input
                          value={config.announcement?.ctaLink || ''}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              announcement: { ...config.announcement, ctaLink: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Preview Card */}
                <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4 h-fit">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-400">
                    <Sparkles className="w-4 h-4" />
                    Live Header Preview
                  </div>
                  <div className="rounded-xl overflow-hidden border border-slate-700 bg-white text-slate-900 shadow-lg">
                    {config.announcement?.enabled && (
                      <div
                        className={`px-3 py-1.5 text-[11px] font-medium text-center bg-gradient-to-r ${
                          BANNER_PREVIEW_CLASSES[config.announcement?.theme] ||
                          BANNER_PREVIEW_CLASSES.indigo
                        }`}
                      >
                        {config.announcement?.badge && (
                          <span className="px-1.5 py-0.5 rounded bg-black/20 font-bold mr-1.5">
                            {config.announcement.badge}
                          </span>
                        )}
                        <span>{config.announcement?.text}</span>
                      </div>
                    )}
                    <div className="px-4 py-3 flex items-center justify-between border-b border-slate-200">
                      <div className="flex items-center gap-2">
                        {config.logoUrl ? (
                          <img
                            src={config.logoUrl}
                            alt={config.brandName}
                            className="w-6 h-6 rounded object-cover"
                          />
                        ) : (
                          <div className="w-6 h-6 rounded bg-indigo-600 text-white flex items-center justify-center">
                            <Box className="w-3.5 h-3.5" />
                          </div>
                        )}
                        <span className="font-bold text-sm font-mono">
                          {config.brandName || 'ProjectHub'}
                        </span>
                      </div>
                      <span className="text-[11px] text-indigo-600 font-semibold">Get Started</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">
                    Click <strong>Save Changes</strong> above to publish updates immediately.
                  </p>
                </div>
              </div>
            )}

            {/* TAB 2: HERO & COPY */}
            {activeTab === 'hero' && (
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-100">Hero Section & Footer</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Update the main landing page headline, subtitle, and action buttons.
                  </p>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Hero Pill Badge</label>
                    <input
                      value={config.hero?.badge || ''}
                      onChange={(e) =>
                        setConfig({ ...config, hero: { ...config.hero, badge: e.target.value } })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Headline Line 1</label>
                    <input
                      value={config.hero?.titleLine1 || ''}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          hero: { ...config.hero, titleLine1: e.target.value },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Headline Line 2 (Accent)
                    </label>
                    <input
                      value={config.hero?.titleLine2 || ''}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          hero: { ...config.hero, titleLine2: e.target.value },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Hero Subtitle</label>
                  <textarea
                    rows={3}
                    value={config.hero?.subtitle || ''}
                    onChange={(e) =>
                      setConfig({ ...config, hero: { ...config.hero, subtitle: e.target.value } })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Primary CTA Button</label>
                    <input
                      value={config.hero?.primaryCtaText || ''}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          hero: { ...config.hero, primaryCtaText: e.target.value },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Secondary CTA Button
                    </label>
                    <input
                      value={config.hero?.secondaryCtaText || ''}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          hero: { ...config.hero, secondaryCtaText: e.target.value },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: SITEMAP */}
            {activeTab === 'sitemap' && (
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-100">
                    Dynamic Sitemap & Navigation Links
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Add, toggle, or remove navigation links rendered in the public Navbar.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {(config.sitemapLinks || []).map((link) => (
                    <div
                      key={link.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleToggleLink(link.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                            link.enabled !== false
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {link.enabled !== false ? 'Visible' : 'Hidden'}
                        </button>
                        <span className="text-sm font-medium text-slate-100">{link.label}</span>
                        <code className="text-xs text-indigo-300 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                          {link.href}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveLink(link.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-900 transition cursor-pointer"
                        title="Remove link"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <input
                    value={newLink.label}
                    onChange={(e) => setNewLink({ ...newLink, label: e.target.value })}
                    placeholder="Link label (e.g. Customer Portal)"
                    className="flex-1 min-w-[160px] px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                  <input
                    value={newLink.href}
                    onChange={(e) => setNewLink({ ...newLink, href: e.target.value })}
                    placeholder="Path or #section (e.g. /customer or /docs)"
                    className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleAddLink}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-sm font-medium cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Link
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: COUPONS */}
            {activeTab === 'coupons' && (
              <div className="space-y-6">
                {/* Summary KPIs */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
                    <p className="text-xs text-slate-400">Total Coupons</p>
                    <p className="text-2xl font-bold text-slate-100 mt-1">{coupons.length}</p>
                  </div>
                  <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
                    <p className="text-xs text-slate-400">Active at Checkout</p>
                    <p className="text-2xl font-bold text-emerald-400 mt-1">
                      {activeCouponsCount}
                    </p>
                  </div>
                  <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
                    <p className="text-xs text-slate-400">Featured on Landing</p>
                    <p className="text-2xl font-bold text-indigo-400 mt-1">
                      {landingCouponsCount}
                    </p>
                  </div>
                </div>

                {/* Add Coupon Form */}
                <form
                  onSubmit={handleCreateCoupon}
                  className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-4"
                >
                  <h2 className="text-base font-semibold text-slate-100">Create New Coupon</h2>
                  <div className="grid sm:grid-cols-6 gap-3">
                    <input
                      required
                      value={newCoupon.code}
                      onChange={(e) =>
                        setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })
                      }
                      placeholder="Code (e.g. SAVE25)"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-emerald-300 text-sm font-mono uppercase"
                    />
                    <input
                      required
                      value={newCoupon.title}
                      onChange={(e) => setNewCoupon({ ...newCoupon, title: e.target.value })}
                      placeholder="Offer title (e.g. Festive 25% Off)"
                      className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                    <select
                      value={newCoupon.discountType}
                      onChange={(e) => setNewCoupon({ ...newCoupon, discountType: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    >
                      <option value="PERCENTAGE">% Off</option>
                      <option value="FIXED">Fixed INR Off</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      required
                      value={newCoupon.discountValue}
                      onChange={(e) =>
                        setNewCoupon({ ...newCoupon, discountValue: e.target.value })
                      }
                      placeholder="Value"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Add Coupon
                    </button>
                  </div>
                </form>

                {/* Coupon Cards */}
                <div className="grid md:grid-cols-2 gap-4">
                  {coupons.map((c) => (
                    <div
                      key={c.id}
                      className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => copyCode(c.code, c.id)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-xs font-bold cursor-pointer"
                            >
                              <span>{c.code}</span>
                              {copiedId === c.id ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                            <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 text-xs font-semibold">
                              {c.discountType === 'PERCENTAGE'
                                ? `${c.discountValue}% OFF`
                                : `INR ${c.discountValue} OFF`}
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-slate-100 pt-1">{c.title}</h3>
                          {c.description && (
                            <p className="text-xs text-slate-400">{c.description}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteCoupon(c.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition cursor-pointer"
                          title="Delete coupon"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-slate-800">
                        <button
                          type="button"
                          onClick={() => handleToggleCoupon(c, 'showOnLanding')}
                          className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                            c.showOnLanding
                              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {c.showOnLanding ? 'Shown on Landing' : 'Hidden on Landing'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleCoupon(c, 'isActive')}
                          className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                            c.isActive
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {c.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {/* TAB 5: REFERRAL PROGRAM */}
            {activeTab === 'referrals' && referralForm && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
                    <p className="text-xs text-slate-400">Total Referrals</p>
                    <p className="text-2xl font-bold text-slate-100 mt-1">
                      {referralStats?.totalReferrals ?? 0}
                    </p>
                  </div>
                  <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
                    <p className="text-xs text-slate-400">Wallet Credits Issued</p>
                    <p className="text-2xl font-bold text-emerald-400 mt-1">
                      INR {Number(referralStats?.totalCreditsIssued ?? 0).toFixed(0)}
                    </p>
                  </div>
                  <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 col-span-2 sm:col-span-1">
                    <p className="text-xs text-slate-400">Program Status</p>
                    <p className="text-lg font-bold text-indigo-400 mt-1">
                      {referralForm.enabled ? 'Active' : 'Paused'}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={handleSaveReferral}
                  className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-slate-100">
                        Dual-Reward Referral Program
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Configure what both the Referrer and the Referred workspace receive on signup.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setReferralForm({
                            ...referralForm,
                            showOnLanding: !referralForm.showOnLanding,
                          })
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                          referralForm.showOnLanding
                            ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {referralForm.showOnLanding ? 'Shown on Landing' : 'Hidden on Landing'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReferralForm({ ...referralForm, enabled: !referralForm.enabled })
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                          referralForm.enabled
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {referralForm.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                        Referrer Reward (Who Invites)
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <select
                          value={referralForm.referrerRewardType}
                          onChange={(e) =>
                            setReferralForm({
                              ...referralForm,
                              referrerRewardType: e.target.value,
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-sm"
                        >
                          <option value="FIXED_AMOUNT">Wallet Credit (INR)</option>
                          <option value="PERCENTAGE">Discount Coupon (%)</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          required
                          value={referralForm.referrerRewardValue}
                          onChange={(e) =>
                            setReferralForm({
                              ...referralForm,
                              referrerRewardValue: e.target.value,
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-sm"
                        />
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                        Referee Reward (New Signup)
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <select
                          value={referralForm.refereeRewardType}
                          onChange={(e) =>
                            setReferralForm({
                              ...referralForm,
                              refereeRewardType: e.target.value,
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-sm"
                        >
                          <option value="PERCENTAGE">Discount Coupon (%)</option>
                          <option value="FIXED_AMOUNT">Wallet Credit (INR)</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          required
                          value={referralForm.refereeRewardValue}
                          onChange={(e) =>
                            setReferralForm({
                              ...referralForm,
                              refereeRewardValue: e.target.value,
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Landing Headline</label>
                      <input
                        value={referralForm.headline || ''}
                        onChange={(e) =>
                          setReferralForm({ ...referralForm, headline: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Description</label>
                      <input
                        value={referralForm.description || ''}
                        onChange={(e) =>
                          setReferralForm({ ...referralForm, description: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      {saving ? 'Saving...' : 'Save Referral Program'}
                    </button>
                  </div>
                </form>

                {referralStats?.recentReferrals?.length > 0 && (
                  <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-slate-200">Recent Referrals</h3>
                    <div className="space-y-2">
                      {referralStats.recentReferrals.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-slate-100">
                              {r.refereeCompanyName}
                            </span>{' '}
                            <span className="text-slate-400">joined via</span>{' '}
                            <code className="text-indigo-300">{r.referralCode}</code>
                          </div>
                          <div className="text-emerald-300">
                            Referrer: {r.referrerReward} | Referee: {r.refereeReward}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AdminLayout>
  );
}
