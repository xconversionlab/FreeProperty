import { useEffect, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatInr } from '../lib/format.ts';
import type { IntegrationStatusMap, PlanItem, UserProfile } from '../types.ts';

interface PlansViewProps {
  user: UserProfile | null;
  integrations: IntegrationStatusMap | null;
  onRequireSignIn: () => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onSubscriptionChanged: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PlansView({
  user,
  integrations,
  onRequireSignIn,
  onToast,
  onSubscriptionChanged,
}: PlansViewProps) {
  const [category, setCategory] = useState<'buyer_tenant' | 'seller' | 'marketing'>('buyer_tenant');
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [setupNotice, setSetupNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const resp = await fetch('/api/plans');
        const data = (await resp.json()) as { plans?: PlanItem[] };
        if (active) setPlans(data.plans ?? []);
      } catch {
        if (active) onToast('Unable to load subscription plans.', 'error');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [onToast]);

  const handleSelectPlan = async (plan: PlanItem) => {
    if (!user) {
      onRequireSignIn();
      return;
    }
    setProcessingId(plan.id);
    setSetupNotice(null);
    try {
      const resp = await authFetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: plan.id }),
      });
      const data = (await resp.json()) as {
        activatedFree?: boolean;
        razorpayKeyId?: string;
        orderId?: string;
        amountPaise?: number;
        currency?: string;
        transactionId?: number;
        planName?: string;
        code?: string;
        error?: string;
      };

      if (data.activatedFree) {
        onToast(`${plan.name} activated on your account.`, 'success');
        onSubscriptionChanged();
        return;
      }

      if (resp.status === 503 && data.code === 'RAZORPAY_NOT_CONFIGURED') {
        setSetupNotice(
          data.error ||
            'Razorpay keys are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment secrets.',
        );
        onToast('Order intent recorded — Razorpay setup required to complete payment.', 'info');
        return;
      }

      if (!resp.ok || !data.orderId || !data.razorpayKeyId) {
        throw new Error(data.error || 'Could not start checkout.');
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout SDK.');
      }

      const rzp = new window.Razorpay({
        key: data.razorpayKeyId,
        amount: data.amountPaise,
        currency: data.currency ?? 'INR',
        name: 'FreeProperty.in',
        description: `${data.planName} Plan`,
        order_id: data.orderId,
        prefill: {
          name: user.fullName,
          email: user.email,
          contact: user.phone ?? undefined,
        },
        theme: { color: '#1A1A1D' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyResp = await authFetch('/api/payments/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              transactionId: data.transactionId,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            }),
          });
          const verifyData = (await verifyResp.json()) as { error?: string };
          if (!verifyResp.ok) {
            onToast(verifyData.error || 'Payment verification failed.', 'error');
            return;
          }
          onToast(`${plan.name} verified and activated.`, 'success');
          onSubscriptionChanged();
        },
      });
      rzp.open();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Checkout error.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const visible = plans.filter((p) => p.category === category);

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E0D5] pb-6">
        <div>
          <p className="text-xs text-[#5A5A60] mb-1">Admin-Configurable Pricing · Server-Verified</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1A1D]">
            Plans & Marketing Add-Ons
          </h1>
        </div>
        <div className="flex items-center p-1 rounded-lg bg-[#F2EFE9] border border-[#E5E0D5] overflow-x-auto">
          {[
            { key: 'buyer_tenant', label: 'Buyer / Tenant' },
            { key: 'seller', label: 'Seller Packs' },
            { key: 'marketing', label: 'Marketing Add-Ons' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setCategory(tab.key as typeof category)}
              className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap transition-colors ${
                category === tab.key ? 'bg-white text-[#1A1A1D] shadow-xs' : 'text-[#5A5A60]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {integrations && !integrations.razorpay.configured && (
        <div className="p-4 rounded-xl border border-[#92400E]/25 bg-amber-50/70 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-[#1A1A1D]">
            <p className="font-semibold">Payment Gateway Status: Setup Required</p>
            <p className="text-[#5A5A60] mt-0.5">
              {integrations.razorpay.note} Free Listing (₹0) activates immediately; paid selections log an awaiting-configuration transaction record without simulating payment success.
            </p>
          </div>
        </div>
      )}

      {setupNotice && (
        <div className="p-4 rounded-xl border border-[#E5E0D5] bg-white text-sm text-[#1A1A1D]">
          {setupNotice}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-72 rounded-xl bg-[#F2EFE9] animate-pulse border border-[#E5E0D5]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visible.map((plan) => (
            <div
              key={plan.id}
              className={`bg-white rounded-xl p-6 flex flex-col border ${
                plan.isRecommended ? 'border-[#1A1A1D] ring-1 ring-[#F7B731]' : 'border-[#E5E0D5]'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold text-[#1A1A1D]">{plan.name}</h2>
                {plan.isRecommended && (
                  <span className="text-xs font-semibold text-[#92400E]">Popular</span>
                )}
              </div>

              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="font-mono tabular-nums text-3xl font-semibold text-[#1A1A1D]">
                  {formatInr(plan.priceInr)}
                </span>
                <span className="text-xs text-[#5A5A60] tabular-nums">
                  / {plan.validityDays} days
                </span>
              </div>

              <p className="text-xs text-[#5A5A60] mt-2 leading-relaxed">{plan.description}</p>

              <div className="mt-4 pt-4 border-t border-[#E5E0D5] text-xs text-[#1A1A1D] space-y-1.5">
                {plan.category === 'buyer_tenant' && (
                  <p className="font-medium tabular-nums">
                    Contacts: {plan.contactLimit === null ? 'Unlimited' : plan.contactLimit}
                    {plan.allowedBhks && plan.allowedBhks.length > 0
                      ? ` · ${plan.allowedBhks.join(' & ')} BHK`
                      : ' · All Configurations'}
                  </p>
                )}
                {plan.category === 'seller' && (
                  <p className="font-medium tabular-nums">
                    Listings: {plan.listingLimit === null ? 'Unlimited' : `Up to ${plan.listingLimit}`}
                  </p>
                )}
              </div>

              <ul className="mt-4 space-y-2 flex-1">
                {plan.benefits.map((b) => (
                  <li key={b} className="flex items-start gap-2 text-xs text-[#2D2D32]">
                    <Check className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" strokeWidth={2} />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                disabled={processingId === plan.id}
                onClick={() => handleSelectPlan(plan)}
                className={`mt-6 w-full h-11 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 ${
                  plan.isRecommended || Number(plan.priceInr) === 0
                    ? 'bg-[#F7B731] hover:bg-[#E5A41F] text-[#1A1A1D]'
                    : 'bg-[#1A1A1D] hover:bg-[#2A2A2F] text-white'
                }`}
              >
                {processingId === plan.id
                  ? 'Processing...'
                  : Number(plan.priceInr) === 0
                    ? 'Activate Free Plan'
                    : user
                      ? 'Select Plan'
                      : 'Sign In to Subscribe'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
