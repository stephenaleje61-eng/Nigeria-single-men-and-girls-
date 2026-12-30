import React, { useEffect, useState } from 'react';
import { Check, Crown, ShieldCheck, Zap } from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { mapPayment, mapPlatformSettings } from '../lib/supabaseMappers';
import { useAuth } from '../contexts/AuthContext';
import { BOOST_PACKAGES, formatNgn, formatRelativeTime, MEMBERSHIP_PLANS, VIRTUAL_GIFTS } from '../lib/constants';
import type { PaymentRecord } from '../types';

export const PremiumView: React.FC = () => {
  const { user, profile } = useAuth();
  const [provider, setProvider] = useState<'paystack' | 'flutterwave'>('paystack');
  const [configStatus, setConfigStatus] = useState<{ paystackConfigured: boolean; flutterwaveConfigured: boolean } | null>(null);
  const [prices, setPrices] = useState<{ premium: number; vip: number }>({ premium: 2000, vip: 5000 });
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/config/status')
      .then((r) => r.json())
      .then((data) => setConfigStatus({ paystackConfigured: Boolean(data.paystackConfigured), flutterwaveConfigured: Boolean(data.flutterwaveConfigured) }))
      .catch(() => setConfigStatus({ paystackConfigured: false, flutterwaveConfigured: false }));

    supabase
      .from('platform_settings')
      .select('*')
      .eq('id', 'global')
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const s = mapPlatformSettings(data);
          setPrices({ premium: s.premiumPriceNgn || 2000, vip: s.vipPriceNgn || 5000 });
        }
      });

    if (user) {
      supabase
        .from('payments')
        .select('*')
        .eq('user_id', user.uid)
        .order('created_at', { ascending: false })
        .limit(20)
        .then(({ data }) => {
          setPayments((data || []).map(mapPayment));
        });
    }
  }, [user]);

  const startCheckout = async (planId: string, amountNgn: number, type: PaymentRecord['type']) => {
    if (!user || !user.email) {
      setError('A verified account email is required to initiate payment.');
      return;
    }
    setBusyPlan(planId);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/payments/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId,
          email: user.email,
          userId: user.uid,
          provider,
          callbackUrl: window.location.origin,
        }),
      });
      const data = (await res.json()) as {
        configured?: boolean;
        message?: string;
        error?: string;
        reference?: string;
        authorizationUrl?: string;
      };

      if (!res.ok) {
        if (data.configured === false) {
          setError(data.message || 'Payment gateway secret key is not configured on the server yet.');
        } else {
          setError(data.error || data.message || 'Payment initialization failed.');
        }
        return;
      }

      if (data.reference) {
        await supabase.from('payments').insert({
          user_id: user.uid,
          reference: data.reference,
          provider,
          type,
          plan_id: planId,
          amount_ngn: amountNgn,
          status: 'pending',
        });
      }

      if (data.authorizationUrl) {
        setMessage(`Secure checkout initialized (${data.reference}). Redirecting to ${provider === 'paystack' ? 'Paystack' : 'Flutterwave'}…`);
        window.location.assign(data.authorizationUrl);
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#2E1049] dark:text-white">
            Premium Memberships &amp; Boosts
          </h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#B8A9C6]">
            Current plan: <strong className="uppercase text-[#581C87] dark:text-[#D4AF37]">{profile?.membershipTier || 'free'}</strong> · Verified server-side via Paystack or Flutterwave.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-[#F3ECF8] dark:bg-[#1B1522] p-1">
          <button
            type="button"
            onClick={() => setProvider('paystack')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${provider === 'paystack' ? 'bg-white dark:bg-[#581C87] text-[#2E1049] dark:text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'}`}
          >
            Paystack
          </button>
          <button
            type="button"
            onClick={() => setProvider('flutterwave')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${provider === 'flutterwave' ? 'bg-white dark:bg-[#581C87] text-[#2E1049] dark:text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'}`}
          >
            Flutterwave
          </button>
        </div>
      </div>

      {configStatus && !configStatus.paystackConfigured && !configStatus.flutterwaveConfigured && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Payment gateway keys are not set yet. Subscriptions are never granted client-side — add <strong>PAYSTACK_SECRET_KEY</strong> (or <strong>FLUTTERWAVE_SECRET_KEY</strong>) to your server Secrets before enabling live checkouts.
          </span>
        </div>
      )}

      {message && <div className="rounded-lg bg-[#581C87] px-4 py-2.5 text-xs font-medium text-white">{message}</div>}
      {error && <div className="rounded-lg bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      {/* Membership Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {MEMBERSHIP_PLANS.map((plan) => {
          const isVip = plan.id === 'vip_monthly';
          const displayPrice =
            plan.id === 'premium_monthly' ? prices.premium : plan.id === 'vip_monthly' ? prices.vip : 0;
          const isCurrent =
            (plan.id === 'free' && profile?.membershipTier === 'free') ||
            (plan.id === 'premium_monthly' && profile?.membershipTier === 'premium') ||
            (plan.id === 'vip_monthly' && profile?.membershipTier === 'vip');

          return (
            <div
              key={plan.id}
              className={`flex flex-col rounded-2xl border p-6 ${
                isVip ? 'border-[#D4AF37] bg-[#2E1049] text-white' : 'border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold">{plan.name}</h2>
                {isVip && <Crown className="h-5 w-5 text-[#D4AF37]" />}
              </div>
              <p className={`mt-1 text-xs ${isVip ? 'text-white/75' : 'text-[#71717A]'}`}>{plan.audience}</p>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="font-mono text-3xl font-semibold tabular-nums">{formatNgn(displayPrice)}</span>
                <span className={`text-xs ${isVip ? 'text-white/70' : 'text-[#71717A]'}`}>/{plan.cadence}</span>
              </div>
              <ul className="mt-5 space-y-2 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs leading-relaxed">
                    <Check className={`h-4 w-4 shrink-0 ${isVip ? 'text-[#D4AF37]' : 'text-[#581C87] dark:text-[#F9A8D4]'}`} />
                    <span className={isVip ? 'text-white/90' : 'text-[#3F3F46] dark:text-[#D5C9E0]'}>{f}</span>
                  </li>
                ))}
              </ul>
              {plan.id !== 'free' && (
                <button
                  type="button"
                  disabled={busyPlan === plan.id || isCurrent}
                  onClick={() => void startCheckout(plan.id, displayPrice, 'subscription')}
                  className={`mt-6 w-full rounded-lg py-2.5 text-sm font-medium disabled:opacity-60 cursor-pointer ${
                    isVip ? 'bg-[#D4AF37] text-[#2E1049] hover:bg-[#C39E2B]' : 'bg-[#581C87] text-white hover:bg-[#4C1D95]'
                  }`}
                >
                  {isCurrent ? 'Current Plan' : busyPlan === plan.id ? 'Starting checkout…' : `Upgrade to ${plan.name}`}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Featured Promotions & Agent Plans */}
      <section>
        <h2 className="font-display text-xl font-bold text-[#2E1049] dark:text-white flex items-center gap-2">
          <Zap className="h-5 w-5 text-[#D4AF37]" />
          Featured Promotions &amp; Agent Plans
        </h2>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {BOOST_PACKAGES.map((b) => (
            <div key={b.id} className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5 flex flex-col justify-between gap-4">
              <div>
                <h3 className="font-display font-semibold text-[#18181B] dark:text-white">{b.label}</h3>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6]">{b.detail}</p>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-lg font-semibold text-[#581C87] dark:text-[#D4AF37] tabular-nums">{formatNgn(b.priceNgn)}</span>
                <button
                  type="button"
                  disabled={busyPlan === b.id}
                  onClick={() => void startCheckout(b.id, b.priceNgn, 'boost')}
                  className="rounded-lg bg-[#581C87] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer disabled:opacity-60"
                >
                  Purchase
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Virtual Gifts Pricing Info */}
      <section className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6">
        <h2 className="font-display text-lg font-semibold text-[#2E1049] dark:text-white">Virtual Gifts (Non-Cash Appreciation)</h2>
        <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6]">
          Send virtual gifts directly from any member's profile. Virtual gifts are non-monetary tokens and cannot be withdrawn as cash.
        </p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {VIRTUAL_GIFTS.map((g) => (
            <div key={g.id} className="border-t border-[#E8DFEE] dark:border-[#32243F] pt-3">
              <p className="text-sm font-semibold text-[#18181B] dark:text-white">{g.label}</p>
              <p className="font-mono text-sm font-medium text-[#581C87] dark:text-[#D4AF37] tabular-nums">{formatNgn(g.priceNgn)}</p>
              <p className="mt-1 text-xs text-[#71717A]">{g.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Payment History */}
      <section className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6">
        <h2 className="font-display text-lg font-semibold text-[#2E1049] dark:text-white">Payment History</h2>
        {payments.length === 0 ? (
          <p className="mt-2 text-xs text-[#71717A]">No transactions recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E8DFEE] dark:border-[#32243F] text-[#71717A]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Reference</th>
                  <th className="py-2 pr-4 font-medium">Provider</th>
                  <th className="py-2 pr-4 font-medium">Amount</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EBF6] dark:divide-[#2A1F36] tabular-nums">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-mono">{p.reference}</td>
                    <td className="py-2.5 pr-4 capitalize">{p.provider}</td>
                    <td className="py-2.5 pr-4 font-mono">{formatNgn(p.amountNgn)}</td>
                    <td className="py-2.5 pr-4 capitalize">{p.status}</td>
                    <td className="py-2.5 text-[#71717A]">{formatRelativeTime(p.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
