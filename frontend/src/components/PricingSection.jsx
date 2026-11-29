import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Check, Sparkles, ArrowRight } from 'lucide-react';
import { publicSiteService } from '../api/tenantApi';

export default function PricingSection({ plans: propPlans = [] }) {
  const [interval, setInterval] = useState('MONTHLY');
  const [fetchedPlans, setFetchedPlans] = useState([]);
  const [loading, setLoading] = useState(propPlans.length === 0);

  useEffect(() => {
    if (propPlans.length > 0) {
      setLoading(false);
      return;
    }
    let active = true;
    publicSiteService
      .getPlans()
      .then((res) => {
        if (active && res?.success && Array.isArray(res.data?.plans)) {
          setFetchedPlans(res.data.plans);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [propPlans.length]);

  const plans = propPlans.length > 0 ? propPlans : fetchedPlans;

  return (
    <section id="pricing" className="py-24 bg-slate-50 border-t border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            Plans &amp; Pricing
          </span>
          <h2 className="mt-4 text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight">
            Simple, transparent plans for every team
          </h2>
          <p className="mt-3 text-slate-600 text-sm sm:text-base">
            All plans are dynamically configured by Platform Admin and include GST-ready invoicing.
          </p>

          <div className="mt-6 inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setInterval('MONTHLY')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                interval === 'MONTHLY'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setInterval('ANNUAL')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                interval === 'ANNUAL'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Annual (Save ~17%)
            </button>
          </div>
        </div>

        {loading && plans.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-sm bg-white rounded-2xl border border-slate-200">
            Loading active plans...
          </div>
        ) : plans.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-sm bg-white rounded-2xl border border-slate-200">
            No public plans are currently active. Configure plans in Platform Admin.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan, idx) => {
              const price = interval === 'ANNUAL' ? plan.priceYearly : plan.priceMonthly;
              const isFeatured = idx === 1 || plan.code === 'PRO';
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-6 flex flex-col justify-between transition ${
                    isFeatured
                      ? 'bg-slate-950 text-white border-2 border-indigo-500 shadow-xl shadow-indigo-950/20'
                      : 'bg-white text-slate-900 border border-slate-200 shadow-sm'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-bold">{plan.name}</h3>
                      {plan.trialDays > 0 && (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isFeatured
                              ? 'bg-indigo-500/20 text-indigo-300'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {plan.trialDays}-day free trial
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs mt-2 min-h-[32px] ${
                        isFeatured ? 'text-slate-400' : 'text-slate-600'
                      }`}
                    >
                      {plan.description || 'Complete workspace collaboration & project delivery.'}
                    </p>

                    <div className="mt-5 pb-5 border-b border-slate-200/20">
                      <span className="text-3xl font-extrabold">
                        {plan.currency || 'INR'} {Number(price).toLocaleString('en-IN')}
                      </span>
                      <span
                        className={`text-xs ml-1 ${
                          isFeatured ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        /{interval === 'ANNUAL' ? 'year' : 'month'}
                      </span>
                    </div>

                    {plan.limits?.length > 0 && (
                      <ul className="mt-5 space-y-2.5 text-sm">
                        {plan.limits.map((l) => (
                          <li key={l.id} className="flex items-center gap-2">
                            <Check
                              className={`w-4 h-4 flex-shrink-0 ${
                                isFeatured ? 'text-emerald-400' : 'text-emerald-600'
                              }`}
                            />
                            <span className={isFeatured ? 'text-slate-200' : 'text-slate-700'}>
                              {l.name}: <strong>{Number(l.limitValue).toLocaleString()}</strong>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <Link
                    to="/signup"
                    className={`mt-7 w-full py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition ${
                      isFeatured
                        ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    <span>Start with {plan.name}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
