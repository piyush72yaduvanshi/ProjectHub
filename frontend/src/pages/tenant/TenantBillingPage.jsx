/**
 * Tenant Billing & Subscription Portal (/workspace/billing)
 */

import React, { useState, useEffect, useCallback } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantBillingService, publicSiteService } from '../../api/tenantApi';
import { CreditCard, Check, Download, ShieldCheck, AlertCircle, Gift, Copy } from 'lucide-react';

export default function TenantBillingPage() {
  const [overview, setOverview] = useState(null);
  const [plans, setPlans] = useState([]);
  const [referralInfo, setReferralInfo] = useState(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [billingInterval, setBillingInterval] = useState('MONTHLY');
  const [buyerGstin, setBuyerGstin] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [billingEmail, setBillingEmail] = useState('');
  const [checkoutData, setCheckoutData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ovRes, plRes, refRes] = await Promise.all([
        tenantBillingService.getOverview(),
        tenantBillingService.listPlans(),
        publicSiteService.getReferrals().catch(() => null),
      ]);
      if (ovRes?.success) {
        setOverview(ovRes.data);
        setBillingEmail(ovRes.data?.billingProfile?.billingEmail || '');
      }
      if (plRes?.success) {
        setPlans(plRes.data?.plans || []);
      }
      if (refRes?.success) {
        setReferralInfo(refRes.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load billing overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await tenantBillingService.updateProfile({
        billingEmail,
        ...(buyerGstin.trim() ? { gstin: buyerGstin.trim() } : {}),
      });
      setNotice('Billing profile saved.');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save billing profile');
    }
  };

  const handleSelectPlan = async (plan, startTrial = false) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const hasSub = Boolean(overview?.subscription && ['ACTIVE', 'TRIALING'].includes(overview.subscription.status));
      const res = hasSub && !startTrial
        ? await tenantBillingService.changePlan({
            planId: plan.id,
            billingInterval,
            buyerGstin: buyerGstin.trim() || undefined,
          })
        : await tenantBillingService.subscribe({
            planId: plan.id,
            billingInterval,
            buyerGstin: buyerGstin.trim() || undefined,
            couponCode: couponCode.trim() || undefined,
            startTrial,
          });

      if (res.data?.checkoutOrder) {
        setCheckoutData(res.data);
      } else {
        setNotice(res.message || 'Subscription updated.');
        await loadData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update subscription');
    } finally {
      setBusy(false);
    }
  };

  const loadRazorpayScript = () =>
    new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handleRazorpayCheckout = async () => {
    if (!checkoutData?.checkoutOrder || !checkoutData?.invoice) return;
    setBusy(true);
    setError('');
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setError('Unable to load Razorpay Checkout SDK. Please check your internet connection.');
        setBusy(false);
        return;
      }

      const { checkoutOrder, invoice } = checkoutData;
      const rzp = new window.Razorpay({
        key: checkoutOrder.keyId,
        amount: checkoutOrder.amount,
        currency: checkoutOrder.currency || 'INR',
        name: 'ProjectHub',
        description: `Invoice ${invoice.invoiceNumber || invoice.id}`,
        order_id: checkoutOrder.orderId,
        prefill: {
          email: billingEmail || overview?.billingProfile?.billingEmail || '',
        },
        handler: async (response) => {
          try {
            await tenantBillingService.verifyCheckout({
              invoiceId: invoice.id,
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });
            setCheckoutData(null);
            setNotice('Razorpay payment verified and subscription activated!');
            await loadData();
          } catch (err) {
            setError(err.response?.data?.message || 'Payment signature verification failed');
          } finally {
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => setBusy(false),
        },
        theme: { color: '#4f46e5' },
      });
      rzp.open();
    } catch (err) {
      setError(err.message || 'Failed to launch Razorpay checkout');
      setBusy(false);
    }
  };

  const handleSandboxCompletePayment = async () => {
    if (!checkoutData?.checkoutOrder || !checkoutData?.invoice) return;
    setBusy(true);
    setError('');
    try {
      const signRes = await tenantBillingService.sandboxSign(checkoutData.checkoutOrder.orderId);
      const { orderId, paymentId, signature } = signRes.data;
      await tenantBillingService.verifyCheckout({
        invoiceId: checkoutData.invoice.id,
        orderId,
        paymentId,
        signature,
      });
      setCheckoutData(null);
      setNotice('Payment verified and subscription activated!');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Payment verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    setError('');
    try {
      await tenantBillingService.cancel(false);
      setNotice('Subscription scheduled for cancellation at period end.');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to cancel subscription');
    } finally {
      setBusy(false);
    }
  };

  const handleReactivate = async () => {
    setBusy(true);
    setError('');
    try {
      await tenantBillingService.reactivate();
      setNotice('Subscription reactivated.');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reactivate');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadInvoice = async (inv) => {
    try {
      const html = await tenantBillingService.downloadInvoiceHtml(inv.id);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoiceNumber || inv.id}.html`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Failed to download invoice');
    }
  };

  const currentSub = overview?.subscription;
  const userUsage = overview?.usage?.users;

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-6xl">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-indigo-400" />
            Billing & Subscription
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage your workspace plan, usage limits, GST details, and tax invoices.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-slate-400 text-sm">Loading billing portal...</div>
        ) : (
          <>
            {/* Current Subscription & Usage */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider text-slate-400">
                    Current Subscription
                  </span>
                  {currentSub && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-500/15 text-indigo-300">
                      {currentSub.status}
                    </span>
                  )}
                </div>
                {currentSub ? (
                  <>
                    <div className="text-xl font-bold text-slate-100">
                      {currentSub.plan?.name || 'Custom Plan'} ({currentSub.billingInterval})
                    </div>
                    <div className="text-xs text-slate-400">
                      Period ends:{' '}
                      {currentSub.currentPeriodEnd
                        ? new Date(currentSub.currentPeriodEnd).toLocaleDateString()
                        : '-'}
                    </div>
                    {userUsage && (
                      <div className="text-xs text-slate-300 pt-1">
                        Seats used: <strong>{userUsage.current}</strong>
                        {userUsage.limit !== null ? ` / ${userUsage.limit}` : ' (Unlimited)'}
                      </div>
                    )}
                    <div className="pt-2 flex gap-2">
                      {currentSub.cancelAtPeriodEnd ? (
                        <button
                          disabled={busy}
                          onClick={handleReactivate}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                        >
                          Resume Subscription
                        </button>
                      ) : (
                        ['ACTIVE', 'TRIALING'].includes(currentSub.status) && (
                          <button
                            disabled={busy}
                            onClick={handleCancel}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                          >
                            Cancel at Period End
                          </button>
                        )
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-400">
                    No active subscription yet. Choose a plan below to get started.
                  </p>
                )}
              </div>

              {/* Billing & GST Profile */}
              <form
                onSubmit={handleSaveProfile}
                className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3"
              >
                <div className="text-xs uppercase tracking-wider text-slate-400">
                  Billing & GSTIN Details
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Billing Email</label>
                    <input
                      type="email"
                      value={billingEmail}
                      onChange={(e) => setBillingEmail(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                      placeholder="billing@company.com"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Promo / Coupon Code</label>
                    <input
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-emerald-300 font-mono uppercase text-sm"
                      placeholder="e.g. LAUNCH20"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Buyer GSTIN (Optional)</label>
                    <input
                      value={buyerGstin}
                      onChange={(e) => setBuyerGstin(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                      placeholder="27AABCU9603R1ZM"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
                >
                  Save Billing Profile
                </button>
              </form>
            </div>

            {/* Refer & Earn Card */}
            {referralInfo?.program?.enabled && (
              <div className="p-5 rounded-xl bg-gradient-to-r from-indigo-950/60 via-slate-900 to-emerald-950/40 border border-indigo-500/30 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-indigo-300 text-sm font-semibold">
                      <Gift className="w-4 h-4 text-emerald-400" />
                      <span>{referralInfo.program.headline}</span>
                    </div>
                    <p className="text-xs text-slate-300">{referralInfo.program.description}</p>
                  </div>
                  <div className="px-3.5 py-2 rounded-xl bg-slate-950/80 border border-emerald-500/30 text-right">
                    <span className="block text-[11px] text-slate-400">Available Wallet Credit</span>
                    <span className="text-lg font-bold text-emerald-400">
                      INR {Number(referralInfo.walletCredit || 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <code className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 flex-1 min-w-[220px] truncate">
                    {referralInfo.shareUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(referralInfo.shareUrl);
                      setCopiedRef(true);
                      setTimeout(() => setCopiedRef(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedRef ? 'Copied Link!' : `Copy (${referralInfo.referralCode})`}
                  </button>
                </div>

                {referralInfo.rewardCoupons?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs text-slate-400">Your Reward Coupons:</span>
                    {referralInfo.rewardCoupons.map((rc) => (
                      <button
                        key={rc.id}
                        type="button"
                        onClick={() => setCouponCode(rc.code)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-xs font-bold hover:bg-emerald-500/25 cursor-pointer"
                      >
                        Apply {rc.code} ({rc.discountValue}
                        {rc.discountType === 'PERCENTAGE' ? '% OFF' : ' INR OFF'})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Available Plans */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-100">Available Plans</h2>
                <div className="inline-flex rounded-lg bg-slate-900 border border-slate-800 p-1">
                  <button
                    onClick={() => setBillingInterval('MONTHLY')}
                    className={`px-3 py-1 rounded-md text-xs font-medium ${
                      billingInterval === 'MONTHLY'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    onClick={() => setBillingInterval('ANNUAL')}
                    className={`px-3 py-1 rounded-md text-xs font-medium ${
                      billingInterval === 'ANNUAL'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400'
                    }`}
                  >
                    Annual
                  </button>
                </div>
              </div>

              {plans.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-900/40 border border-slate-800 text-sm text-slate-400">
                  No public plans available yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {plans.map((plan) => {
                    const price =
                      billingInterval === 'ANNUAL' ? plan.priceYearly : plan.priceMonthly;
                    const isCurrent = currentSub?.planId === plan.id && currentSub?.status === 'ACTIVE';
                    return (
                      <div
                        key={plan.id}
                        className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between space-y-4"
                      >
                        <div>
                          <div className="font-semibold text-slate-100 text-lg">{plan.name}</div>
                          <p className="text-xs text-slate-400 mt-1">{plan.description}</p>
                          <div className="text-2xl font-bold text-slate-100 mt-3">
                            {plan.currency} {Number(price).toFixed(2)}
                            <span className="text-xs font-normal text-slate-400">
                              /{billingInterval === 'ANNUAL' ? 'yr' : 'mo'}
                            </span>
                          </div>
                          {plan.limits?.length > 0 && (
                            <ul className="mt-3 space-y-1 text-xs text-slate-300">
                              {plan.limits.map((l) => (
                                <li key={l.id} className="flex items-center gap-1.5">
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  {l.name}: {l.limitValue < 0 ? 'Unlimited' : l.limitValue}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="space-y-2">
                          <button
                            disabled={busy || isCurrent}
                            onClick={() => handleSelectPlan(plan, false)}
                            className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium transition"
                          >
                            {isCurrent ? 'Current Plan' : 'Subscribe / Switch'}
                          </button>
                          {plan.trialDays > 0 && !currentSub && (
                            <button
                              disabled={busy}
                              onClick={() => handleSelectPlan(plan, true)}
                              className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                            >
                              Start {plan.trialDays}-Day Free Trial
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Invoices History */}
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800 font-semibold text-slate-100">
                Invoice History
              </div>
              {!overview?.recentInvoices?.length ? (
                <div className="p-6 text-center text-sm text-slate-400">No invoices yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-4 py-3 font-medium">Invoice #</th>
                        <th className="px-4 py-3 font-medium">Issued</th>
                        <th className="px-4 py-3 font-medium">Total</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium text-right">Download</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {overview.recentInvoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="px-4 py-3 font-mono text-xs text-slate-200">
                            {inv.invoiceNumber}
                          </td>
                          <td className="px-4 py-3 text-slate-400">
                            {inv.issuedAt ? new Date(inv.issuedAt).toLocaleDateString() : '-'}
                          </td>
                          <td className="px-4 py-3 text-slate-100">
                            {inv.currency} {Number(inv.amount).toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-slate-300">{inv.status}</td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => handleDownloadInvoice(inv)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Tax Invoice
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {/* Checkout Confirmation Modal (with GST Breakdown & Sandbox Verification) */}
        {checkoutData && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-slate-100 font-semibold text-lg">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                Complete Checkout
              </div>
              <div className="text-sm text-slate-300 space-y-1 bg-slate-950 p-4 rounded-lg border border-slate-800">
                <div className="flex justify-between">
                  <span>Invoice:</span>
                  <span className="font-mono">{checkoutData.invoice?.invoiceNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>INR {Number(checkoutData.gstBreakdown?.subtotal || 0).toFixed(2)}</span>
                </div>
                {Number(checkoutData.gstBreakdown?.cgstAmount || 0) > 0 && (
                  <>
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>CGST ({checkoutData.gstBreakdown.cgstRate}%):</span>
                      <span>INR {Number(checkoutData.gstBreakdown.cgstAmount).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>SGST ({checkoutData.gstBreakdown.sgstRate}%):</span>
                      <span>INR {Number(checkoutData.gstBreakdown.sgstAmount).toFixed(2)}</span>
                    </div>
                  </>
                )}
                {Number(checkoutData.gstBreakdown?.igstAmount || 0) > 0 && (
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>IGST ({checkoutData.gstBreakdown.igstRate}%):</span>
                    <span>INR {Number(checkoutData.gstBreakdown.igstAmount).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-slate-100 pt-2 border-t border-slate-800">
                  <span>Total Payable:</span>
                  <span>INR {Number(checkoutData.gstBreakdown?.totalAmount || 0).toFixed(2)}</span>
                </div>
              </div>
              <div className="text-xs text-slate-400">
                Gateway Mode: <strong>{checkoutData.checkoutOrder?.mode}</strong> (Order:{' '}
                <code>{checkoutData.checkoutOrder?.orderId}</code>)
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setCheckoutData(null)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-sm"
                >
                  Close
                </button>
                {checkoutData.checkoutOrder?.mode === 'RAZORPAY_API' && (
                  <button
                    disabled={busy}
                    onClick={handleRazorpayCheckout}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
                  >
                    {busy ? 'Processing...' : 'Pay Now with Razorpay'}
                  </button>
                )}
                {checkoutData.checkoutOrder?.mode === 'SANDBOX_LOCAL' && (
                  <button
                    disabled={busy}
                    onClick={handleSandboxCompletePayment}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
                  >
                    {busy ? 'Verifying...' : 'Simulate & Verify Sandbox Payment'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </TenantLayout>
  );
}
