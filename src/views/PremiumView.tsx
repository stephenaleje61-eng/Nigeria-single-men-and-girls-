import React, { useEffect, useState } from 'react';
import { Check, Crown, ShieldCheck, Zap } from 'lucide-react';
import { addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore';
import { db, formatFriendlyFirebaseError } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { BOOST_PACKAGES, formatNgn, formatRelativeTime, MEMBERSHIP_PLANS, VIRTUAL_GIFTS } from '../lib/constants';
import type { PaymentRecord, PlatformSettings } from '../types';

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

    getDoc(doc(db, 'platform_settings', 'global'))
      .then((snap) => {
        if (snap.exists()) {
          const d = snap.data() as PlatformSettings;
          setPrices({ premium: d.premiumPriceNgn || 2000, vip: d.vipPriceNgn || 5000 });
        }
      })
      .catch(() => {});

    if (user) {
      getDocs(query(collection(db, 'payments'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'), limit(20)))
        .then((snap) => setPayments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }))))
        .catch(() => {});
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
        await addDoc(collection(db, 'payments'), {
          userId: user.uid,
          reference: data.reference,
          provider,
          type,
          planId,
          amountNgn,
          status: 'pending',
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }

      if (data.authorizationUrl) {
        setMessage(`Secure checkout initialized (${data.reference}). Redirecting to ${provider === 'paystack' ? 'Paystack' : 'Flutterwave'}…`);
        window.location.assign(data.authorizationUrl);
      }
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#092B23] dark:text-white">
            Premium Memberships & Boosts
          </h1>
          <p className="mt-1 text-sm text-[#4A6158] dark:text-[#A3BEB3]">
            Current plan: <strong className="uppercase text-[#087443] dark:text-[#D4AF37]">{profile?.membershipTier || 'free'}</strong> · Verified server-side via Paystack or Flutterwave.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-[#E9F0EC] dark:bg-[#0D231C] p-1">
          <button
            type="button"
            onClick={() => setProvider('paystack')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${provider === 'paystack' ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white' : 'text-[#4A6158] dark:text-[#A3BEB3]'}`}
          >
            Paystack
          </button>
          <button
            type="button"
            onClick={() => setProvider('flutterwave')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${provider === 'flutterwave' ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white' : 'text-[#4A6158] dark:text-[#A3BEB3]'}`}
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

      {message && <div className="rounded-lg bg-[#087443] px-4 py-2.5 text-xs font-medium text-white">{message}</div>}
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
                isVip ? 'border-[#D4AF37] bg-[#092B23] text-white' : 'border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold">{plan.name}</h2>
                {isVip && <Crown className="h-5 w-5 text-[#D4AF37]" />}
              </div>
              <p className={`mt-1 text-xs ${isVip ? 'text-white/75' : 'text-[#6B8279]'}`}>{plan.audience}</p>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="font-mono text-3xl font-semibold tabular-nums">{formatNgn(displayPrice)}</span>
                <span className={`text-xs ${isVip ? 'text-white/70' : 'text-[#6B8279]'}`}>/{plan.cadence}</span>
              </div>
              <ul className="mt-5 space-y-2 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs leading-relaxed">
                    <Check className={`h-4 w-4 shrink-0 ${isVip ? 'text-[#D4AF37]' : 'text-[#087443] dark:text-[#5DD49B]'}`} />
                    <span className={isVip ? 'text-white/90' : 'text-[#364F46] dark:text-[#C5D8D0]'}>{f}</span>
                  </li>
                ))}
              </ul>
              {plan.id !== 'free' && (
                <button
                  type="button"
                  disabled={busyPlan === plan.id || isCurrent}
                  onClick={() => void startCheckout(plan.id, displayPrice, 'subscription')}
                  className={`mt-6 w-full rounded-lg py-2.5 text-sm font-medium disabled:opacity-60 cursor-pointer ${
                    isVip ? 'bg-[#D4AF37] text-[#092B23] hover:bg-[#C39E2B]' : 'bg-[#087443] text-white hover:bg-[#065C35]'
                  }`}
                >
                  {isCurrent ? 'Current Plan' : busyPlan === plan.id ? 'Starting checkout…' : `Upgrade to ${plan.name}`}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Profile Boosts */}
      <section>
        <h2 className="font-display text-xl font-bold text-[#092B23] dark:text-white flex items-center gap-2">
          <Zap className="h-5 w-5 text-[#D4AF37]" />
          Profile Boosts
        </h2>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {BOOST_PACKAGES.map((b) => (
            <div key={b.id} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5 flex flex-col justify-between gap-4">
              <div>
                <h3 className="font-display font-semibold text-[#172B24] dark:text-white">{b.label}</h3>
                <p className="mt-1 text-xs text-[#4A6158] dark:text-[#A3BEB3]">{b.detail}</p>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-lg font-semibold text-[#087443] dark:text-[#D4AF37] tabular-nums">{formatNgn(b.priceNgn)}</span>
                <button
                  type="button"
                  disabled={busyPlan === b.id}
                  onClick={() => void startCheckout(b.id, b.priceNgn, 'boost')}
                  className="rounded-lg bg-[#087443] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer disabled:opacity-60"
                >
                  Purchase
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Virtual Gifts Pricing Info */}
      <section className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6">
        <h2 className="font-display text-lg font-semibold text-[#092B23] dark:text-white">Virtual Gifts (Non-Cash Appreciation)</h2>
        <p className="mt-1 text-xs text-[#4A6158] dark:text-[#A3BEB3]">
          Send virtual gifts directly from any member's profile. Virtual gifts are non-monetary tokens and cannot be withdrawn as cash.
        </p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {VIRTUAL_GIFTS.map((g) => (
            <div key={g.id} className="border-t border-[#DCE5DF] dark:border-[#1D3C32] pt-3">
              <p className="text-sm font-semibold text-[#172B24] dark:text-white">{g.label}</p>
              <p className="font-mono text-sm font-medium text-[#087443] dark:text-[#D4AF37] tabular-nums">{formatNgn(g.priceNgn)}</p>
              <p className="mt-1 text-xs text-[#6B8279]">{g.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Payment History */}
      <section className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6">
        <h2 className="font-display text-lg font-semibold text-[#092B23] dark:text-white">Payment History</h2>
        {payments.length === 0 ? (
          <p className="mt-2 text-xs text-[#6B8279]">No transactions recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DCE5DF] dark:border-[#1D3C32] text-[#6B8279]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Reference</th>
                  <th className="py-2 pr-4 font-medium">Provider</th>
                  <th className="py-2 pr-4 font-medium">Amount</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#19332A] tabular-nums">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-mono">{p.reference}</td>
                    <td className="py-2.5 pr-4 capitalize">{p.provider}</td>
                    <td className="py-2.5 pr-4 font-mono">{formatNgn(p.amountNgn)}</td>
                    <td className="py-2.5 pr-4 capitalize">{p.status}</td>
                    <td className="py-2.5 text-[#6B8279]">{formatRelativeTime(p.createdAt)}</td>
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
