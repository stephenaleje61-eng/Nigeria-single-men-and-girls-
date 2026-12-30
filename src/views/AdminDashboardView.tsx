import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  BadgeCheck,
  Ban,
  Briefcase,
  Check,
  Crown,
  Megaphone,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import {
  mapAd,
  mapAgent,
  mapPayment,
  mapPlatformSettings,
  mapProduct,
  mapProfile,
  mapReport,
} from '../lib/supabaseMappers';
import { useAuth } from '../contexts/AuthContext';
import { formatNgn, formatRelativeTime } from '../lib/constants';
import type {
  Advertisement,
  AgentProfile,
  MarketProduct,
  PaymentRecord,
  PlatformSettings,
  SafetyReport,
  UserProfile,
} from '../types';

type AdminTab = 'overview' | 'users' | 'products' | 'agents' | 'reports' | 'ads' | 'payments' | 'settings' | 'audit';

interface AuditRow {
  id: string;
  actorUid: string;
  action: string;
  target: string;
  details: string;
  createdAt?: unknown;
}

export const AdminDashboardView: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [products, setProducts] = useState<MarketProduct[]>([]);
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [counts, setCounts] = useState({ posts: 0, groups: 0, matches: 0, conversations: 0 });
  const [settingsForm, setSettingsForm] = useState<PlatformSettings>({
    premiumPriceNgn: 2000,
    vipPriceNgn: 5000,
    adBasicPriceNgn: 15000,
    adStandardPriceNgn: 25000,
    adFeaturedPriceNgn: 50000,
    announcementBanner: '',
  });

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const logAudit = async (action: string, target: string, reason = '') => {
    if (!user) return;
    const details = [user.email || '', reason].filter(Boolean).join(' · ').slice(0, 300);
    await supabase.from('audit_logs').insert({
      actor_uid: user.uid,
      action,
      target_id: target.slice(0, 120),
      details,
    });
  };

  const loadAdminData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    try {
      const [uRes, prodRes, agentRes, rRes, aRes, pRes, postCount, grpCount, mCount, convCount, auditRes, sRes] =
        await Promise.all([
          supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(200),
          supabase.from('marketplace_listings').select('*').order('created_at', { ascending: false }).limit(150),
          supabase.from('agents').select('*').order('created_at', { ascending: false }).limit(150),
          supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(80),
          supabase.from('advertisements').select('*').order('created_at', { ascending: false }).limit(80),
          supabase.from('payments').select('*').order('created_at', { ascending: false }).limit(100),
          supabase.from('posts').select('id', { count: 'exact', head: true }),
          supabase.from('groups').select('id', { count: 'exact', head: true }),
          supabase.from('matches').select('id', { count: 'exact', head: true }),
          supabase.from('conversations').select('id', { count: 'exact', head: true }),
          supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(60),
          supabase.from('platform_settings').select('*').eq('id', 'global').maybeSingle(),
        ]);

      setUsers((uRes.data || []).map(mapProfile));
      setProducts((prodRes.data || []).map(mapProduct));
      setAgents((agentRes.data || []).map(mapAgent));
      setReports((rRes.data || []).map(mapReport));
      setAds((aRes.data || []).map(mapAd));
      setPayments((pRes.data || []).map(mapPayment));
      setCounts({
        posts: postCount.count ?? 0,
        groups: grpCount.count ?? 0,
        matches: mCount.count ?? 0,
        conversations: convCount.count ?? 0,
      });
      setAuditLogs(
        (auditRes.data || []).map((row) => ({
          id: row.id,
          actorUid: row.actor_uid ?? '',
          action: row.action ?? '',
          target: row.target_id ?? '',
          details: row.details ?? '',
          createdAt: row.created_at ?? null,
        }))
      );
      if (sRes.data) {
        setSettingsForm(mapPlatformSettings(sRes.data));
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#1B1522] p-10 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-red-600" />
        <h2 className="mt-3 font-display text-xl font-bold">Authorised CEO &amp; Admin Only</h2>
        <p className="mt-2 text-sm text-[#52525B] dark:text-[#B8A9C6]">
          Ordinary accounts cannot access the CEO &amp; Super Admin console or grant themselves admin privileges.
        </p>
      </div>
    );
  }

  const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const maleCount = users.filter((u) => u.gender === 'male').length;
  const femaleCount = users.filter((u) => u.gender === 'female').length;
  const activeCount = users.filter((u) => !u.isBanned && (u.isOnline || !u.isSuspended)).length;
  const newRegistrations = users.filter((u) => {
    const raw = u.createdAt;
    const ms =
      typeof raw === 'string'
        ? Date.parse(raw)
        : raw instanceof Date
        ? raw.getTime()
        : typeof raw === 'number'
        ? raw
        : 0;
    return Number.isFinite(ms) && ms >= weekAgoMs;
  }).length;
  const verifiedAgentsCount = agents.filter((a) => a.verified).length;
  const openReports = reports.filter((r) => r.status === 'open').length;
  const pendingProducts = products.filter((p) => p.status === 'pending').length;
  const verifiedSubRevenue = payments
    .filter((p) => p.status === 'verified' && p.type === 'subscription')
    .reduce((s, p) => s + p.amountNgn, 0);
  const verifiedAdRevenue = payments
    .filter((p) => p.status === 'verified' && p.type === 'ad')
    .reduce((s, p) => s + p.amountNgn, 0);

  const chartData = [
    { name: 'Users', count: users.length },
    { name: 'Male', count: maleCount },
    { name: 'Female', count: femaleCount },
    { name: 'Products', count: products.length },
    { name: 'Agents', count: agents.length },
    { name: 'Chats', count: counts.conversations },
    { name: 'Reports', count: openReports },
  ];

  const handleToggleVerify = async (u: UserProfile) => {
    try {
      const { error: updErr } = await supabase
        .from('profiles')
        .update({ verified: !u.verified, updated_at: new Date().toISOString() })
        .eq('id', u.uid);
      if (updErr) throw updErr;
      await logAudit(!u.verified ? 'verify_user' : 'unverify_user', `@${u.username}`);
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, verified: !x.verified } : x)));
      setNotice(`Updated verification status for @${u.username}.`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleToggleFeatureUser = async (u: UserProfile) => {
    const next = !u.isFeatured;
    try {
      const { error: updErr } = await supabase
        .from('profiles')
        .update({ is_featured: next, updated_at: new Date().toISOString() })
        .eq('id', u.uid);
      if (updErr) throw updErr;
      await logAudit(next ? 'feature_user' : 'unfeature_user', `@${u.username}`);
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, isFeatured: next } : x)));
      setNotice(`${next ? 'Featured' : 'Unfeatured'} @${u.username} on Discover Singles.`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleBanToggle = async (u: UserProfile) => {
    const nextBanned = !u.isBanned;
    try {
      const { error: updErr } = await supabase
        .from('profiles')
        .update({
          is_banned: nextBanned,
          ban_reason: nextBanned ? 'Policy violation documented by administrator.' : '',
          updated_at: new Date().toISOString(),
        })
        .eq('id', u.uid);
      if (updErr) throw updErr;
      await logAudit(nextBanned ? 'ban_user' : 'restore_user', `@${u.username}`);
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, isBanned: nextBanned } : x)));
      setNotice(nextBanned ? `Banned @${u.username}.` : `Restored @${u.username}.`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleProductStatus = async (p: MarketProduct, status: MarketProduct['status']) => {
    try {
      const { error: updErr } = await supabase
        .from('marketplace_listings')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', p.id);
      if (updErr) throw updErr;
      await logAudit(`product_${status}`, p.title, p.sellerName);
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, status } : x)));
      setNotice(`Product "${p.title}" marked ${status}.`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleToggleProductFeature = async (p: MarketProduct) => {
    const next = !p.isFeatured;
    try {
      const { error: updErr } = await supabase
        .from('marketplace_listings')
        .update({ is_featured: next, updated_at: new Date().toISOString() })
        .eq('id', p.id);
      if (updErr) throw updErr;
      await logAudit(next ? 'feature_product' : 'unfeature_product', p.title);
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, isFeatured: next } : x)));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleDeleteProduct = async (p: MarketProduct) => {
    try {
      const { error: delErr } = await supabase.from('marketplace_listings').delete().eq('id', p.id);
      if (delErr) throw delErr;
      await logAudit('delete_product', p.title);
      setProducts((prev) => prev.filter((x) => x.id !== p.id));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleAgentPatch = async (agent: AgentProfile, patch: Partial<AgentProfile>, action: string) => {
    try {
      const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (patch.verified !== undefined) dbPatch.verified = patch.verified;
      if (patch.isPremium !== undefined) dbPatch.is_premium = patch.isPremium;
      if (patch.isFeatured !== undefined) dbPatch.is_featured = patch.isFeatured;
      if (patch.status !== undefined) dbPatch.status = patch.status;

      const { error: updErr } = await supabase.from('agents').update(dbPatch).eq('id', agent.uid);
      if (updErr) throw updErr;
      await logAudit(action, agent.businessName, agent.category);
      setAgents((prev) => prev.map((x) => (x.uid === agent.uid ? { ...x, ...patch } : x)));
      setNotice(`Updated agent "${agent.businessName}".`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleReportStatus = async (r: SafetyReport, status: 'resolved' | 'dismissed') => {
    if (!user) return;
    try {
      const { error: updErr } = await supabase
        .from('reports')
        .update({
          status,
          reviewed_by: user.email || user.uid,
          updated_at: new Date().toISOString(),
        })
        .eq('id', r.id);
      if (updErr) throw updErr;
      await logAudit(`report_${status}`, `${r.targetType}:${r.targetId}`, r.reason);
      setReports((prev) => prev.map((x) => (x.id === r.id ? { ...x, status } : x)));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleAdStatus = async (ad: Advertisement, status: Advertisement['status']) => {
    try {
      const { error: updErr } = await supabase
        .from('advertisements')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', ad.id);
      if (updErr) throw updErr;
      await logAudit(`ad_${status}`, ad.title, ad.businessName);
      setAds((prev) => prev.map((x) => (x.id === ad.id ? { ...x, status } : x)));
      setNotice(`Campaign "${ad.title}" marked ${status}.`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { error: upErr } = await supabase.from('platform_settings').upsert({
        id: 'global',
        premium_price_ngn: settingsForm.premiumPriceNgn,
        vip_price_ngn: settingsForm.vipPriceNgn,
        ad_basic_price_ngn: settingsForm.adBasicPriceNgn,
        ad_standard_price_ngn: settingsForm.adStandardPriceNgn,
        ad_featured_price_ngn: settingsForm.adFeaturedPriceNgn,
        announcement_banner: settingsForm.announcementBanner,
        updated_at: new Date().toISOString(),
      });
      if (upErr) throw upErr;
      await logAudit('update_platform_settings', 'global', 'Pricing/announcement updated');
      setNotice('Platform pricing and announcement updated.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#2E1049] dark:text-white flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-[#D4AF37]" />
          CEO Admin Dashboard
        </h1>
        <p className="text-sm text-[#52525B] dark:text-[#B8A9C6]">
          Real-time counts across users, market listings, agents, messages, reports, ads, and verified NGN revenue.
        </p>
      </div>

      {notice && <div className="rounded-xl bg-[#581C87] px-4 py-2.5 text-xs font-medium text-white">{notice}</div>}
      {error && <div className="rounded-xl bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      <div className="flex flex-wrap gap-1 rounded-xl bg-[#F3ECF8] dark:bg-[#1B1522] p-1 w-fit border border-[#E8DFEE] dark:border-[#32243F]">
        {([
          ['overview', 'Overview'],
          ['users', `Users (${users.length})`],
          ['products', `Products (${pendingProducts > 0 ? `${pendingProducts} pending` : products.length})`],
          ['agents', `Agents (${agents.length})`],
          ['reports', `Reports (${openReports})`],
          ['ads', 'Ads'],
          ['payments', 'Payments'],
          ['settings', 'Settings'],
          ['audit', 'Audit'],
        ] as Array<[AdminTab, string]>).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              tab === key ? 'bg-[#581C87] text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="animate-pulse h-64 rounded-2xl bg-white dark:bg-[#1B1522] border border-[#E8DFEE] dark:border-[#32243F]" />
      ) : tab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            {[
              ['Total Registered Users', users.length],
              ['Male Users', maleCount],
              ['Female Users', femaleCount],
              ['Active Users', activeCount],
              ['New Registrations (7d)', newRegistrations],
              ['Total Products', products.length],
              ['Total Agents', agents.length],
              ['Verified Agents', verifiedAgentsCount],
              ['Conversations / Chats', counts.conversations],
              ['Reported Accounts', openReports],
              ['Advertisement Revenue', formatNgn(verifiedAdRevenue)],
              ['Subscription Revenue', formatNgn(verifiedSubRevenue)],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4">
                <p className="text-xs text-[#71717A] dark:text-[#9E8EB0]">{label}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#2E1049] dark:text-white">{val}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6">
            <h2 className="font-display text-base font-semibold mb-4">Platform Overview (Live Supabase Records)</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#581C87" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : tab === 'users' ? (
        <div className="overflow-x-auto rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E8DFEE] dark:border-[#32243F] text-[#71717A] dark:text-[#9E8EB0]">
              <tr>
                <th className="p-3.5 font-medium">Member</th>
                <th className="p-3.5 font-medium">Gender / State</th>
                <th className="p-3.5 font-medium">Tier</th>
                <th className="p-3.5 font-medium">Status</th>
                <th className="p-3.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EBF6] dark:divide-[#2A1F36]">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="p-3.5">
                    <p className="font-semibold text-[#18181B] dark:text-white">{u.displayName}</p>
                    <p className="text-[#71717A]">@{u.username}</p>
                  </td>
                  <td className="p-3.5 capitalize">{u.gender} · {u.state}</td>
                  <td className="p-3.5 uppercase">{u.membershipTier}</td>
                  <td className="p-3.5">{u.isBanned ? 'Banned' : u.verified ? 'Verified' : 'Active'}</td>
                  <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                    <button type="button" onClick={() => void handleToggleVerify(u)} className="inline-flex items-center gap-1 rounded-md border border-[#DDD0E6] dark:border-[#3E2E4E] px-2 py-1 text-[11px] font-medium cursor-pointer">
                      <BadgeCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
                      {u.verified ? 'Unverify' : 'Verify'}
                    </button>
                    <button type="button" onClick={() => void handleToggleFeatureUser(u)} className="inline-flex items-center gap-1 rounded-md border border-[#DDD0E6] dark:border-[#3E2E4E] px-2 py-1 text-[11px] font-medium cursor-pointer">
                      <Crown className="h-3.5 w-3.5 text-[#581C87] dark:text-[#F9A8D4]" />
                      {u.isFeatured ? 'Unfeature' : 'Feature'}
                    </button>
                    <button type="button" onClick={() => void handleBanToggle(u)} className="inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900 px-2 py-1 text-[11px] font-medium text-red-600 cursor-pointer">
                      <Ban className="h-3.5 w-3.5" />
                      {u.isBanned ? 'Restore' : 'Ban'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'products' ? (
        <div className="space-y-3">
          {products.length === 0 ? (
            <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-10 text-center text-sm text-[#71717A]">
              <ShoppingBag className="mx-auto h-6 w-6 mb-2" />
              No market products submitted yet.
            </div>
          ) : (
            products.map((p) => (
              <div key={p.id} className="rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-[#581C87] dark:text-[#D4AF37]">
                    {p.status} · {p.category} {p.isFeatured ? '· FEATURED' : p.featuredRequested ? '· Featured Requested' : ''}
                  </p>
                  <p className="text-sm font-bold text-[#18181B] dark:text-white">{p.title} — {formatNgn(p.priceNgn)}</p>
                  <p className="text-xs text-[#71717A]">By {p.sellerName} · {p.state} · {formatRelativeTime(p.createdAt)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {p.status !== 'approved' && (
                    <button type="button" onClick={() => void handleProductStatus(p, 'approved')} className="rounded-lg bg-[#581C87] px-3 py-1.5 text-xs font-medium text-white cursor-pointer">
                      Approve
                    </button>
                  )}
                  <button type="button" onClick={() => void handleToggleProductFeature(p)} className="rounded-lg border border-[#D4AF37] px-3 py-1.5 text-xs font-medium text-[#18181B] dark:text-[#D4AF37] cursor-pointer">
                    {p.isFeatured ? 'Unfeature' : 'Feature'}
                  </button>
                  {p.status !== 'rejected' && (
                    <button type="button" onClick={() => void handleProductStatus(p, 'rejected')} className="rounded-lg border border-red-300 dark:border-red-900 px-3 py-1.5 text-xs text-red-600 cursor-pointer">
                      Reject
                    </button>
                  )}
                  <button type="button" onClick={() => void handleDeleteProduct(p)} className="rounded-lg border border-red-200 dark:border-red-900 p-1.5 text-red-600 cursor-pointer" aria-label="Delete">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'agents' ? (
        <div className="space-y-3">
          {agents.length === 0 ? (
            <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-10 text-center text-sm text-[#71717A]">
              <Briefcase className="mx-auto h-6 w-6 mb-2" />
              No registered agents yet.
            </div>
          ) : (
            agents.map((a) => (
              <div key={a.uid} className="rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-[#581C87] dark:text-[#D4AF37]">
                    {a.status} · {a.category} {a.verified ? '· VERIFIED' : ''} {a.isPremium ? '· PREMIUM' : ''} {a.isFeatured ? '· FEATURED' : ''}
                  </p>
                  <p className="text-sm font-bold text-[#18181B] dark:text-white">{a.businessName} ({a.agentName})</p>
                  <p className="text-xs text-[#71717A]">{a.city ? `${a.city}, ` : ''}{a.state} · {a.enquiriesCount || 0} enquiries</p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button type="button" onClick={() => void handleAgentPatch(a, { verified: !a.verified }, !a.verified ? 'verify_agent' : 'unverify_agent')} className="rounded-lg bg-[#581C87] px-3 py-1.5 text-xs font-medium text-white cursor-pointer">
                    {a.verified ? 'Unverify' : 'Verify'}
                  </button>
                  <button type="button" onClick={() => void handleAgentPatch(a, { isPremium: !a.isPremium }, !a.isPremium ? 'premium_agent' : 'unpremium_agent')} className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3 py-1.5 text-xs cursor-pointer">
                    {a.isPremium ? 'Remove Premium' : 'Set Premium'}
                  </button>
                  <button type="button" onClick={() => void handleAgentPatch(a, { isFeatured: !a.isFeatured }, !a.isFeatured ? 'feature_agent' : 'unfeature_agent')} className="rounded-lg border border-[#D4AF37] px-3 py-1.5 text-xs text-[#18181B] dark:text-[#D4AF37] cursor-pointer">
                    {a.isFeatured ? 'Unfeature' : 'Feature'}
                  </button>
                  <button type="button" onClick={() => void handleAgentPatch(a, { status: a.status === 'suspended' ? 'active' : 'suspended' }, a.status === 'suspended' ? 'restore_agent' : 'suspend_agent')} className="rounded-lg border border-red-300 dark:border-red-900 px-3 py-1.5 text-xs text-red-600 cursor-pointer">
                    {a.status === 'suspended' ? 'Restore' : 'Suspend'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'reports' ? (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <p className="text-sm text-[#71717A]">No safety reports submitted.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-red-600 dark:text-red-400 uppercase">{r.targetType} · {r.status}</p>
                  <p className="text-sm font-semibold text-[#18181B] dark:text-white">{r.reason}</p>
                  {r.details && <p className="text-xs text-[#52525B] dark:text-[#B8A9C6] mt-1">{r.details}</p>}
                  <p className="text-[11px] text-[#71717A] mt-1">Target ID: {r.targetId} · {formatRelativeTime(r.createdAt)}</p>
                </div>
                {r.status === 'open' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button type="button" onClick={() => void handleReportStatus(r, 'resolved')} className="inline-flex items-center gap-1 rounded-lg bg-[#581C87] px-3 py-1.5 text-xs font-medium text-white cursor-pointer">
                      <Check className="h-3.5 w-3.5" /> Resolve
                    </button>
                    <button type="button" onClick={() => void handleReportStatus(r, 'dismissed')} className="inline-flex items-center gap-1 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3 py-1.5 text-xs cursor-pointer">
                      <X className="h-3.5 w-3.5" /> Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : tab === 'ads' ? (
        <div className="space-y-3">
          {ads.length === 0 ? (
            <div className="text-center py-8 text-sm text-[#71717A]">
              <Megaphone className="mx-auto h-6 w-6 mb-2" />
              No ad campaigns submitted.
            </div>
          ) : (
            ads.map((ad) => (
              <div key={ad.id} className="rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#581C87] dark:text-[#D4AF37] uppercase">{ad.status} · {ad.category}</p>
                  <p className="text-sm font-semibold">{ad.title} ({ad.businessName})</p>
                  <p className="text-xs text-[#71717A]">{formatNgn(ad.budgetNgn)} · {ad.durationDays} days · {ad.impressions} views / {ad.clicks} clicks</p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button type="button" onClick={() => void handleAdStatus(ad, 'approved')} className="rounded-lg bg-[#581C87] px-3 py-1.5 text-xs font-medium text-white cursor-pointer">Approve</button>
                  <button type="button" onClick={() => void handleAdStatus(ad, 'paused')} className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3 py-1.5 text-xs cursor-pointer">Pause</button>
                  <button type="button" onClick={() => void handleAdStatus(ad, 'rejected')} className="rounded-lg border border-red-300 dark:border-red-900 px-3 py-1.5 text-xs text-red-600 cursor-pointer">Reject</button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'payments' ? (
        <div className="overflow-x-auto rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522]">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="border-b border-[#E8DFEE] dark:border-[#32243F] text-[#71717A]">
              <tr>
                <th className="p-3.5 font-medium">Reference</th>
                <th className="p-3.5 font-medium">Type</th>
                <th className="p-3.5 font-medium">Provider</th>
                <th className="p-3.5 font-medium">Amount</th>
                <th className="p-3.5 font-medium">Status</th>
                <th className="p-3.5 font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EBF6] dark:divide-[#2A1F36]">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="p-3.5 font-mono">{p.reference}</td>
                  <td className="p-3.5 capitalize">{p.type}</td>
                  <td className="p-3.5 capitalize">{p.provider}</td>
                  <td className="p-3.5 font-mono">{formatNgn(p.amountNgn)}</td>
                  <td className="p-3.5 capitalize">{p.status}</td>
                  <td className="p-3.5 text-[#71717A]">{formatRelativeTime(p.createdAt)}</td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr><td colSpan={6} className="p-6 text-center text-[#71717A]">No transactions recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : tab === 'settings' ? (
        <form onSubmit={handleSaveSettings} className="max-w-xl rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold">Pricing &amp; Global Announcement</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Premium Monthly (₦)</label>
              <input type="number" value={settingsForm.premiumPriceNgn} onChange={(e) => setSettingsForm((s) => ({ ...s, premiumPriceNgn: Number(e.target.value) || 2000 }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">VIP Monthly (₦)</label>
              <input type="number" value={settingsForm.vipPriceNgn} onChange={(e) => setSettingsForm((s) => ({ ...s, vipPriceNgn: Number(e.target.value) || 5000 }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Ad 7d (₦)</label>
              <input type="number" value={settingsForm.adBasicPriceNgn} onChange={(e) => setSettingsForm((s) => ({ ...s, adBasicPriceNgn: Number(e.target.value) || 15000 }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Ad 14d (₦)</label>
              <input type="number" value={settingsForm.adStandardPriceNgn} onChange={(e) => setSettingsForm((s) => ({ ...s, adStandardPriceNgn: Number(e.target.value) || 25000 }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Ad 30d (₦)</label>
              <input type="number" value={settingsForm.adFeaturedPriceNgn} onChange={(e) => setSettingsForm((s) => ({ ...s, adFeaturedPriceNgn: Number(e.target.value) || 50000 }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Sitewide announcement banner (optional)</label>
            <input type="text" maxLength={160} value={settingsForm.announcementBanner} onChange={(e) => setSettingsForm((s) => ({ ...s, announcementBanner: e.target.value }))} placeholder="Leave blank to hide banner" className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="rounded-lg bg-[#581C87] px-5 py-2.5 text-sm font-medium text-white cursor-pointer">
            Save Configuration
          </button>
        </form>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E8DFEE] dark:border-[#32243F] text-[#71717A]">
              <tr>
                <th className="p-3.5 font-medium">Action</th>
                <th className="p-3.5 font-medium">Target</th>
                <th className="p-3.5 font-medium">Details</th>
                <th className="p-3.5 font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EBF6] dark:divide-[#2A1F36]">
              {auditLogs.map((l) => (
                <tr key={l.id}>
                  <td className="p-3.5 font-mono">{l.action}</td>
                  <td className="p-3.5">{l.target}</td>
                  <td className="p-3.5 text-[#71717A]">{l.details || l.actorUid || '—'}</td>
                  <td className="p-3.5 text-[#71717A]">{formatRelativeTime(l.createdAt)}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr><td colSpan={4} className="p-6 text-center text-[#71717A]">No administrative actions logged yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
