import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BadgeCheck, Ban, Check, Megaphone, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, formatFriendlyFirebaseError } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { formatNgn, formatRelativeTime } from '../lib/constants';
import type { Advertisement, PaymentRecord, PlatformSettings, SafetyReport, UserProfile } from '../types';

export const AdminDashboardView: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const [tab, setTab] = useState<'overview' | 'users' | 'reports' | 'ads' | 'payments' | 'settings' | 'audit'>('overview');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; adminEmail: string; action: string; target: string; reason: string; createdAt?: unknown }>>([]);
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
    await addDoc(collection(db, 'audit_logs'), {
      adminUid: user.uid,
      adminEmail: user.email || '',
      action,
      target,
      reason: reason.slice(0, 300),
      createdAt: serverTimestamp(),
    }).catch(() => {});
  };

  const loadAdminData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    try {
      const [uSnap, rSnap, aSnap, pSnap, postSnap, grpSnap, mSnap, convSnap, auditSnap, sSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'advertisements'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'posts'), limit(200))),
        getDocs(query(collection(db, 'groups'), limit(200))),
        getDocs(query(collection(db, 'matches'), limit(200))),
        getDocs(query(collection(db, 'conversations'), limit(200))),
        getDocs(query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(50))),
        getDoc(doc(db, 'platform_settings', 'global')),
      ]);

      setUsers(uSnap.docs.map((d) => d.data() as UserProfile));
      setReports(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SafetyReport, 'id'>) })));
      setAds(aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Advertisement, 'id'>) })));
      setPayments(pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) })));
      setCounts({
        posts: postSnap.size,
        groups: grpSnap.size,
        matches: mSnap.size,
        conversations: convSnap.size,
      });
      setAuditLogs(
        auditSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as { adminEmail: string; action: string; target: string; reason: string; createdAt?: unknown }),
        }))
      );
      if (sSnap.exists()) {
        setSettingsForm(sSnap.data() as PlatformSettings);
      }
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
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
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#0D231C] p-10 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-red-600" />
        <h2 className="mt-3 font-display text-xl font-bold">Authorised Administrators Only</h2>
        <p className="mt-2 text-sm text-[#4A6158] dark:text-[#A3BEB3]">
          Ordinary accounts cannot access the CEO & Super Admin console or grant themselves admin privileges.
        </p>
      </div>
    );
  }

  const premiumCount = users.filter((u) => u.membershipTier === 'premium').length;
  const vipCount = users.filter((u) => u.membershipTier === 'vip').length;
  const onlineCount = users.filter((u) => u.isOnline).length;
  const openReports = reports.filter((r) => r.status === 'open').length;
  const pendingAds = ads.filter((a) => a.status === 'pending').length;
  const verifiedSubRevenue = payments.filter((p) => p.status === 'verified' && p.type === 'subscription').reduce((s, p) => s + p.amountNgn, 0);
  const verifiedAdRevenue = payments.filter((p) => p.status === 'verified' && p.type === 'ad').reduce((s, p) => s + p.amountNgn, 0);

  const chartData = [
    { name: 'Users', count: users.length },
    { name: 'Posts', count: counts.posts },
    { name: 'Groups', count: counts.groups },
    { name: 'Chats', count: counts.conversations },
    { name: 'Matches', count: counts.matches },
    { name: 'Reports', count: openReports },
  ];

  const handleToggleVerify = async (u: UserProfile) => {
    try {
      await updateDoc(doc(db, 'users', u.uid), { verified: !u.verified, updatedAt: serverTimestamp() });
      await logAudit(!u.verified ? 'verify_user' : 'unverify_user', `@${u.username}`);
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, verified: !x.verified } : x)));
      setNotice(`Updated verification status for @${u.username}.`);
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleBanToggle = async (u: UserProfile) => {
    const nextBanned = !u.isBanned;
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        isBanned: nextBanned,
        banReason: nextBanned ? 'Policy violation documented by administrator.' : '',
        updatedAt: serverTimestamp(),
      });
      await logAudit(nextBanned ? 'ban_user' : 'restore_user', `@${u.username}`, nextBanned ? 'Admin moderation action' : 'Account restored');
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, isBanned: nextBanned } : x)));
      setNotice(nextBanned ? `Banned @${u.username}.` : `Restored @${u.username}.`);
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleReportStatus = async (r: SafetyReport, status: 'resolved' | 'dismissed') => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'reports', r.id), {
        status,
        reviewedBy: user.email || user.uid,
        updatedAt: serverTimestamp(),
      });
      await logAudit(`report_${status}`, `${r.targetType}:${r.targetId}`, r.reason);
      setReports((prev) => prev.map((x) => (x.id === r.id ? { ...x, status } : x)));
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleAdStatus = async (ad: Advertisement, status: Advertisement['status']) => {
    try {
      await updateDoc(doc(db, 'advertisements', ad.id), { status, updatedAt: serverTimestamp() });
      await logAudit(`ad_${status}`, ad.title, ad.businessName);
      setAds((prev) => prev.map((x) => (x.id === ad.id ? { ...x, status } : x)));
      setNotice(`Campaign "${ad.title}" marked ${status}.`);
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'platform_settings', 'global'), {
        ...settingsForm,
        updatedAt: serverTimestamp(),
      });
      await logAudit('update_platform_settings', 'global', 'Pricing/announcement updated');
      setNotice('Platform pricing and announcement updated.');
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#092B23] dark:text-white flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-[#D4AF37]" />
            CEO & Super Admin Console
          </h1>
          <p className="text-sm text-[#4A6158] dark:text-[#A3BEB3]">Live Firestore counts, moderation queues, ad approvals, and immutable audit logs.</p>
        </div>
      </div>

      {notice && <div className="rounded-lg bg-[#087443] px-4 py-2.5 text-xs font-medium text-white">{notice}</div>}
      {error && <div className="rounded-lg bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      <div className="flex flex-wrap gap-1 rounded-lg bg-[#E9F0EC] dark:bg-[#0D231C] p-1 w-fit">
        {(['overview', 'users', 'reports', 'ads', 'payments', 'settings', 'audit'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
              tab === t ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white' : 'text-[#4A6158] dark:text-[#A3BEB3]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="animate-pulse h-64 rounded-2xl bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32]" />
      ) : tab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            {[
              ['Registered Users', users.length],
              ['Online Now', onlineCount],
              ['Total Posts', counts.posts],
              ['Communities', counts.groups],
              ['Premium / VIP', `${premiumCount} / ${vipCount}`],
              ['Open Reports', openReports],
              ['Pending Ads', pendingAds],
              ['Verified Revenue', formatNgn(verifiedSubRevenue + verifiedAdRevenue)],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4">
                <p className="text-xs text-[#6B8279]">{label}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#092B23] dark:text-white">{val}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6">
            <h2 className="font-display text-base font-semibold mb-4">Platform Activity Snapshot (Real Counts)</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#087443" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : tab === 'users' ? (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DCE5DF] dark:border-[#1D3C32] text-[#6B8279]">
              <tr>
                <th className="p-3.5 font-medium">Member</th>
                <th className="p-3.5 font-medium">State</th>
                <th className="p-3.5 font-medium">Tier</th>
                <th className="p-3.5 font-medium">Status</th>
                <th className="p-3.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#19332A]">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="p-3.5">
                    <p className="font-semibold text-[#172B24] dark:text-white">{u.displayName}</p>
                    <p className="text-[#6B8279]">@{u.username}</p>
                  </td>
                  <td className="p-3.5">{u.state}</td>
                  <td className="p-3.5 uppercase">{u.membershipTier}</td>
                  <td className="p-3.5">{u.isBanned ? 'Banned' : u.verified ? 'Verified' : 'Active'}</td>
                  <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                    <button type="button" onClick={() => void handleToggleVerify(u)} className="inline-flex items-center gap-1 rounded-md border border-[#CEDAD3] dark:border-[#244A3D] px-2.5 py-1 text-[11px] font-medium cursor-pointer">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      {u.verified ? 'Unverify' : 'Verify'}
                    </button>
                    <button type="button" onClick={() => void handleBanToggle(u)} className="inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900 px-2.5 py-1 text-[11px] font-medium text-red-600 cursor-pointer">
                      <Ban className="h-3.5 w-3.5" />
                      {u.isBanned ? 'Restore' : 'Ban'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'reports' ? (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <p className="text-sm text-[#6B8279]">No safety reports submitted.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-red-600 dark:text-red-400 uppercase">{r.targetType} · {r.status}</p>
                  <p className="text-sm font-semibold text-[#172B24] dark:text-white">{r.reason}</p>
                  {r.details && <p className="text-xs text-[#4A6158] dark:text-[#A3BEB3] mt-1">{r.details}</p>}
                  <p className="text-[11px] text-[#6B8279] mt-1">Target ID: {r.targetId} · {formatRelativeTime(r.createdAt)}</p>
                </div>
                {r.status === 'open' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button type="button" onClick={() => void handleReportStatus(r, 'resolved')} className="inline-flex items-center gap-1 rounded-lg bg-[#087443] px-3 py-1.5 text-xs font-medium text-white cursor-pointer">
                      <Check className="h-3.5 w-3.5" /> Resolve
                    </button>
                    <button type="button" onClick={() => void handleReportStatus(r, 'dismissed')} className="inline-flex items-center gap-1 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] px-3 py-1.5 text-xs cursor-pointer">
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
            <div className="text-center py-8 text-sm text-[#6B8279]">
              <Megaphone className="mx-auto h-6 w-6 mb-2" />
              No ad campaigns submitted.
            </div>
          ) : (
            ads.map((ad) => (
              <div key={ad.id} className="rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#087443] dark:text-[#D4AF37] uppercase">{ad.status} · {ad.category}</p>
                  <p className="text-sm font-semibold">{ad.title} ({ad.businessName})</p>
                  <p className="text-xs text-[#6B8279]">{formatNgn(ad.budgetNgn)} · {ad.durationDays} days · {ad.impressions} views / {ad.clicks} clicks</p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button type="button" onClick={() => void handleAdStatus(ad, 'approved')} className="rounded-lg bg-[#087443] px-3 py-1.5 text-xs font-medium text-white cursor-pointer">Approve</button>
                  <button type="button" onClick={() => void handleAdStatus(ad, 'paused')} className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] px-3 py-1.5 text-xs cursor-pointer">Pause</button>
                  <button type="button" onClick={() => void handleAdStatus(ad, 'rejected')} className="rounded-lg border border-red-300 dark:border-red-900 px-3 py-1.5 text-xs text-red-600 cursor-pointer">Reject</button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'payments' ? (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C]">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="border-b border-[#DCE5DF] dark:border-[#1D3C32] text-[#6B8279]">
              <tr>
                <th className="p-3.5 font-medium">Reference</th>
                <th className="p-3.5 font-medium">Type</th>
                <th className="p-3.5 font-medium">Provider</th>
                <th className="p-3.5 font-medium">Amount</th>
                <th className="p-3.5 font-medium">Status</th>
                <th className="p-3.5 font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#19332A]">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="p-3.5 font-mono">{p.reference}</td>
                  <td className="p-3.5 capitalize">{p.type}</td>
                  <td className="p-3.5 capitalize">{p.provider}</td>
                  <td className="p-3.5 font-mono">{formatNgn(p.amountNgn)}</td>
                  <td className="p-3.5 capitalize">{p.status}</td>
                  <td className="p-3.5 text-[#6B8279]">{formatRelativeTime(p.createdAt)}</td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr><td colSpan={6} className="p-6 text-center text-[#6B8279]">No transactions recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : tab === 'settings' ? (
        <form onSubmit={handleSaveSettings} className="max-w-xl rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold">Pricing & Global Announcement</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Premium Monthly (₦)</label>
              <input type="number" value={settingsForm.premiumPriceNgn} onChange={(e) => setSettingsForm((s) => ({ ...s, premiumPriceNgn: Number(e.target.value) || 2000 }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">VIP Monthly (₦)</label>
              <input type="number" value={settingsForm.vipPriceNgn} onChange={(e) => setSettingsForm((s) => ({ ...s, vipPriceNgn: Number(e.target.value) || 5000 }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Ad 7d (₦)</label>
              <input type="number" value={settingsForm.adBasicPriceNgn} onChange={(e) => setSettingsForm((s) => ({ ...s, adBasicPriceNgn: Number(e.target.value) || 15000 }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Ad 14d (₦)</label>
              <input type="number" value={settingsForm.adStandardPriceNgn} onChange={(e) => setSettingsForm((s) => ({ ...s, adStandardPriceNgn: Number(e.target.value) || 25000 }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Ad 30d (₦)</label>
              <input type="number" value={settingsForm.adFeaturedPriceNgn} onChange={(e) => setSettingsForm((s) => ({ ...s, adFeaturedPriceNgn: Number(e.target.value) || 50000 }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Sitewide announcement banner (optional)</label>
            <input type="text" maxLength={160} value={settingsForm.announcementBanner} onChange={(e) => setSettingsForm((s) => ({ ...s, announcementBanner: e.target.value }))} placeholder="Leave blank to hide banner" className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="rounded-lg bg-[#087443] px-5 py-2.5 text-sm font-medium text-white cursor-pointer">
            Save Configuration
          </button>
        </form>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DCE5DF] dark:border-[#1D3C32] text-[#6B8279]">
              <tr>
                <th className="p-3.5 font-medium">Action</th>
                <th className="p-3.5 font-medium">Target</th>
                <th className="p-3.5 font-medium">Admin</th>
                <th className="p-3.5 font-medium">Reason</th>
                <th className="p-3.5 font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#19332A]">
              {auditLogs.map((l) => (
                <tr key={l.id}>
                  <td className="p-3.5 font-mono">{l.action}</td>
                  <td className="p-3.5">{l.target}</td>
                  <td className="p-3.5">{l.adminEmail}</td>
                  <td className="p-3.5 text-[#6B8279]">{l.reason || '—'}</td>
                  <td className="p-3.5 text-[#6B8279]">{formatRelativeTime(l.createdAt)}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr><td colSpan={5} className="p-6 text-center text-[#6B8279]">No administrative actions logged yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
