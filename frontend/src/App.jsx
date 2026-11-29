import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import ProductPreview from './components/ProductPreview';
import Features from './components/Features';
import Workflow from './components/Workflow';
import PricingSection from './components/PricingSection';
import Documentation from './components/Documentation';
import FinalCTA from './components/FinalCTA';
import Footer from './components/Footer';
import { publicSiteService } from './api/tenantApi';
import { Tag, Copy, Check, X, Sparkles, Gift } from 'lucide-react';

const BANNER_THEMES = {
  indigo: 'bg-gradient-to-r from-indigo-600 via-blue-600 to-indigo-700 text-white',
  emerald: 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white',
  amber: 'bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 text-slate-950',
  rose: 'bg-gradient-to-r from-rose-600 via-pink-600 to-rose-700 text-white',
};

export default function App() {
  const [siteConfig, setSiteConfig] = useState(null);
  const [plans, setPlans] = useState([]);
  const [landingCoupons, setLandingCoupons] = useState([]);
  const [referralProgram, setReferralProgram] = useState(null);
  const [copiedCode, setCopiedCode] = useState('');
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    publicSiteService
      .getSiteConfig()
      .then((res) => {
        if (res?.success && res.data) {
          setSiteConfig(res.data.config || null);
          setPlans(res.data.plans || []);
          setLandingCoupons(res.data.landingCoupons || []);
          setReferralProgram(res.data.referralProgram || null);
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
      {announcement?.enabled && !bannerDismissed && (
        <div
          className={`relative px-10 py-2.5 text-xs sm:text-sm font-medium text-center flex flex-wrap items-center justify-center gap-2.5 shadow-sm ${
            BANNER_THEMES[announcement.theme] || BANNER_THEMES.indigo
          }`}
        >
          {announcement.badge && (
            <span className="px-2.5 py-0.5 rounded-full bg-black/20 backdrop-blur text-[11px] font-bold uppercase tracking-wider">
              {announcement.badge}
            </span>
          )}
          <span>{announcement.text}</span>
          {announcement.ctaText && announcement.ctaLink && (
            <Link
              to={announcement.ctaLink}
              className="px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 font-semibold transition"
            >
              {announcement.ctaText} &rarr;
            </Link>
          )}
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-black/15 transition cursor-pointer"
            aria-label="Dismiss announcement"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <Navbar siteConfig={siteConfig} />

      <main className="flex-1">
        <Hero heroConfig={siteConfig?.hero} />

        {landingCoupons.length > 0 && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 -mt-4 mb-12 relative z-10">
            <div className="rounded-2xl border border-emerald-200/90 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-indigo-50/60 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-md shadow-emerald-950/5">
              {landingCoupons.slice(0, 2).map((c) => (
                <div key={c.id} className="flex flex-wrap items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-sm">
                    <Tag className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        <Sparkles className="w-3 h-3" />
                        Limited Offer
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                        {c.discountType === 'PERCENTAGE'
                          ? `${c.discountValue}% OFF`
                          : `INR ${c.discountValue} OFF`}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">{c.title}</p>
                    {c.description && <p className="text-xs text-slate-600">{c.description}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyCoupon(c.code)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border-2 border-dashed border-emerald-400 text-emerald-800 font-mono text-xs font-bold hover:bg-emerald-50 transition cursor-pointer shadow-2xs"
                  >
                    <span>{c.code}</span>
                    {copiedCode === c.code ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-sans">
                        <Check className="w-3.5 h-3.5" /> Copied
                      </span>
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
              <Link
                to="/signup"
                className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 underline underline-offset-4"
              >
                Claim Offer &rarr;
              </Link>
            </div>
          </section>
        )}

        {referralProgram?.enabled && referralProgram?.showOnLanding && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 -mt-6 mb-12 relative z-10">
            <div className="rounded-2xl border border-indigo-200/90 bg-gradient-to-r from-indigo-50 via-blue-50/70 to-violet-50/70 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-sm">
                  <Gift className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">{referralProgram.headline}</p>
                  <p className="text-xs text-slate-600">{referralProgram.description}</p>
                </div>
              </div>
              <Link
                to="/signup"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition"
              >
                Refer &amp; Earn &rarr;
              </Link>
            </div>
          </section>
        )}

        <ProductPreview />
        <Features />
        <Workflow />
        <PricingSection plans={plans} />
        <Documentation />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
