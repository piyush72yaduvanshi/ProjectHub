import React, { useState, useEffect, useCallback } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { adminSiteConfigService } from '../../api/adminApi';
import { Globe, Tag, Save, Plus, Trash2, CheckCircle2, AlertCircle, Eye } from 'lucide-react';

export default function AdminSiteConfigPage() {
  const [config, setConfig] = useState(null);
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await adminSiteConfigService.update(config);
      if (res?.success) {
        setConfig(res.data.config);
        setNotice('Site branding, banner, hero & sitemap saved! Changes are live on the public site.');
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
      setNotice('Coupon added and synced!');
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

  return (
    <AdminLayout>
      <div className="p-6 max-w-6xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
              <Globe className="w-6 h-6 text-indigo-400" />
              Site CMS, Sitemap & Coupons
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Dynamically control logo, announcement banner, hero copy, navigation sitemap, and promotional coupons.
            </p>
          </div>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium"
          >
            <Eye className="w-4 h-4" />
            Preview Public Site
          </a>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {loading || !config ? (
          <div className="p-8 text-center text-slate-400">Loading site configuration...</div>
        ) : (
          <>
            <form onSubmit={handleSaveConfig} className="space-y-6">
              {/* Branding & Announcement Banner */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
                <h2 className="text-lg font-semibold text-slate-100">Branding & Announcement Banner</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Brand / Logo Name</label>
                    <input
                      value={config.brandName || ''}
                      onChange={(e) => setConfig({ ...config, brandName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Custom Logo Image URL (optional)
                    </label>
                    <input
                      value={config.logoUrl || ''}
                      onChange={(e) => setConfig({ ...config, logoUrl: e.target.value })}
                      placeholder="https://.../logo.png (leave blank for default icon)"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-800 space-y-4">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-200">
                    <input
                      type="checkbox"
                      checked={Boolean(config.announcement?.enabled)}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          announcement: { ...config.announcement, enabled: e.target.checked },
                        })
                      }
                    />
                    Show Top Announcement Banner on Public Site
                  </label>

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
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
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
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Theme</label>
                      <select
                        value={config.announcement?.theme || 'indigo'}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            announcement: { ...config.announcement, theme: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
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
                      <label className="block text-xs text-slate-400 mb-1">Banner CTA Text</label>
                      <input
                        value={config.announcement?.ctaText || ''}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            announcement: { ...config.announcement, ctaText: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Banner CTA Link</label>
                      <input
                        value={config.announcement?.ctaLink || ''}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            announcement: { ...config.announcement, ctaLink: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Hero Section Copy */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
                <h2 className="text-lg font-semibold text-slate-100">Hero & Footer Text</h2>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Hero Badge</label>
                    <input
                      value={config.hero?.badge || ''}
                      onChange={(e) =>
                        setConfig({ ...config, hero: { ...config.hero, badge: e.target.value } })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Headline Line 1</label>
                    <input
                      value={config.hero?.titleLine1 || ''}
                      onChange={(e) =>
                        setConfig({ ...config, hero: { ...config.hero, titleLine1: e.target.value } })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Headline Line 2</label>
                    <input
                      value={config.hero?.titleLine2 || ''}
                      onChange={(e) =>
                        setConfig({ ...config, hero: { ...config.hero, titleLine2: e.target.value } })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Hero Subtitle</label>
                  <textarea
                    rows={2}
                    value={config.hero?.subtitle || ''}
                    onChange={(e) =>
                      setConfig({ ...config, hero: { ...config.hero, subtitle: e.target.value } })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Primary CTA Label</label>
                    <input
                      value={config.hero?.primaryCtaText || ''}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          hero: { ...config.hero, primaryCtaText: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Secondary CTA Label</label>
                    <input
                      value={config.hero?.secondaryCtaText || ''}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          hero: { ...config.hero, secondaryCtaText: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Dynamic Sitemap / Navigation Links */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
                <h2 className="text-lg font-semibold text-slate-100">Dynamic Sitemap & Navbar Links</h2>
                <div className="space-y-2">
                  {(config.sitemapLinks || []).map((link) => (
                    <div
                      key={link.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-slate-950 border border-slate-800"
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={link.enabled !== false}
                          onChange={() => handleToggleLink(link.id)}
                        />
                        <span className="text-sm font-medium text-slate-100">{link.label}</span>
                        <code className="text-xs text-indigo-300 bg-slate-900 px-2 py-0.5 rounded">
                          {link.href}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveLink(link.id)}
                        className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-slate-900"
                        title="Remove link"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <input
                    value={newLink.label}
                    onChange={(e) => setNewLink({ ...newLink, label: e.target.value })}
                    placeholder="Link label (e.g. Pricing)"
                    className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                  <input
                    value={newLink.href}
                    onChange={(e) => setNewLink({ ...newLink, href: e.target.value })}
                    placeholder="Path or #section (e.g. /docs or #features)"
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleAddLink}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium"
                  >
                    <Plus className="w-4 h-4" />
                    Add Link
                  </button>
                </div>

                <div className="pt-4 border-t border-slate-800 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
                  >
                    <Save className="w-4 h-4" />
                    {saving ? 'Saving...' : 'Save Site & Sitemap Config'}
                  </button>
                </div>
              </div>
            </form>

            {/* Coupons & Promotions Management */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-emerald-400" />
                <h2 className="text-lg font-semibold text-slate-100">Coupons & Landing Offers</h2>
              </div>

              <form onSubmit={handleCreateCoupon} className="grid sm:grid-cols-6 gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
                <input
                  required
                  value={newCoupon.code}
                  onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                  placeholder="Code (e.g. SAVE25)"
                  className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 text-sm font-mono uppercase"
                />
                <input
                  required
                  value={newCoupon.title}
                  onChange={(e) => setNewCoupon({ ...newCoupon, title: e.target.value })}
                  placeholder="Offer title"
                  className="sm:col-span-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 text-sm"
                />
                <select
                  value={newCoupon.discountType}
                  onChange={(e) => setNewCoupon({ ...newCoupon, discountType: e.target.value })}
                  className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 text-sm"
                >
                  <option value="PERCENTAGE">% Off</option>
                  <option value="FIXED">Fixed INR Off</option>
                </select>
                <input
                  type="number"
                  min="1"
                  required
                  value={newCoupon.discountValue}
                  onChange={(e) => setNewCoupon({ ...newCoupon, discountValue: e.target.value })}
                  placeholder="Value"
                  className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
                >
                  <Plus className="w-4 h-4" />
                  Add Coupon
                </button>
              </form>

              <div className="space-y-2">
                {coupons.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4 text-center">No coupons configured.</p>
                ) : (
                  coupons.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-950 border border-slate-800"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-xs font-bold">
                            {c.code}
                          </span>
                          <span className="text-sm font-medium text-slate-100">{c.title}</span>
                          <span className="text-xs text-slate-400">
                            ({c.discountType === 'PERCENTAGE' ? `${c.discountValue}% off` : `INR ${c.discountValue} off`})
                          </span>
                        </div>
                        {c.description && <p className="text-xs text-slate-400">{c.description}</p>}
                      </div>

                      <div className="flex items-center gap-3 text-xs">
                        <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(c.showOnLanding)}
                            onChange={() => handleToggleCoupon(c, 'showOnLanding')}
                          />
                          Show on Landing
                        </label>
                        <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(c.isActive)}
                            onChange={() => handleToggleCoupon(c, 'isActive')}
                          />
                          Active
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDeleteCoupon(c.id)}
                          className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-slate-900"
                          title="Delete coupon"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
