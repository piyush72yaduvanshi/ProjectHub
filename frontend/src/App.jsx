import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import ProductPreview from './components/ProductPreview';
import Features from './components/Features';
import Workflow from './components/Workflow';
import Documentation from './components/Documentation';
import FinalCTA from './components/FinalCTA';
import Footer from './components/Footer';
import { publicSiteService } from './api/tenantApi';
import { Tag, Copy, Check } from 'lucide-react';

const BANNER_THEMES = {
  indigo: 'bg-indigo-600 text-white',
  emerald: 'bg-emerald-600 text-white',
  amber: 'bg-amber-500 text-slate-950',
  rose: 'bg-rose-600 text-white',
};

export default function App() {
  const [siteConfig, setSiteConfig] = useState(null);
  const [landingCoupons, setLandingCoupons] = useState([]);
  const [copiedCode, setCopiedCode] = useState('');

  useEffect(() => {
    publicSiteService
      .getSiteConfig()
      .then((res) => {
        if (res?.success && res.data) {
          setSiteConfig(res.data.config || null);
          setLandingCoupons(res.data.landingCoupons || []);
        }
      })
      .catch(() => {
        // Fallback to built-in defaults if offline
      });
  }, []);

  const announcement = siteConfig?.announcement;
  const copyCoupon = (code) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 1800);
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 font-['Plus_Jakarta_Sans',sans-serif] flex flex-col selection:bg-blue-600 selection:text-white">
      {announcement?.enabled && (
        <div
          className={`px-4 py-2 text-xs sm:text-sm font-medium text-center flex flex-wrap items-center justify-center gap-2 ${
            BANNER_THEMES[announcement.theme] || BANNER_THEMES.indigo
          }`}
        >
          {announcement.badge && (
            <span className="px-2 py-0.5 rounded-full bg-black/20 text-[11px] font-bold uppercase tracking-wider">
              {announcement.badge}
            </span>
          )}
          <span>{announcement.text}</span>
          {announcement.ctaText && announcement.ctaLink && (
            <Link
              to={announcement.ctaLink}
              className="underline underline-offset-2 font-semibold hover:opacity-90"
            >
              {announcement.ctaText} &rarr;
            </Link>
          )}
        </div>
      )}

      <Navbar siteConfig={siteConfig} />

      <main className="flex-1">
        <Hero heroConfig={siteConfig?.hero} />

        {landingCoupons.length > 0 && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 -mt-6 mb-10 relative z-10">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 backdrop-blur px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              {landingCoupons.slice(0, 2).map((c) => (
                <div key={c.id} className="flex flex-wrap items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                    <Tag className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {c.title}{' '}
                      <span className="text-emerald-700">
                        ({c.discountType === 'PERCENTAGE' ? `${c.discountValue}% OFF` : `INR ${c.discountValue} OFF`})
                      </span>
                    </p>
                    {c.description && <p className="text-xs text-slate-600">{c.description}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyCoupon(c.code)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-mono text-xs font-bold hover:bg-emerald-100 transition cursor-pointer"
                  >
                    <span>{c.code}</span>
                    {copiedCode === c.code ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <ProductPreview />
        <Features />
        <Workflow />
        <Documentation />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
