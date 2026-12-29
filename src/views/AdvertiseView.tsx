import React, { useEffect, useState } from 'react';
import { Megaphone, Plus, X } from 'lucide-react';
import { addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore';
import { db, formatFriendlyFirebaseError } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { AD_PACKAGES, COMMUNITY_CATEGORIES, formatNgn, formatRelativeTime, safeUrl } from '../lib/constants';
import { uploadImageAsset } from '../lib/storageUpload';
import type { Advertisement, PlatformSettings } from '../types';

export const AdvertiseView: React.FC = () => {
  const { user } = useAuth();
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [adPrices, setAdPrices] = useState<Record<string, number>>({
    ad_basic_7d: 15000,
    ad_standard_14d: 25000,
    ad_featured_30d: 50000,
  });
  const [form, setForm] = useState({
    businessName: '',
    title: '',
    description: '',
    targetUrl: '',
    category: 'Business',
    targetAudience: 'All Nigerian adults (18–35)',
    packageId: 'ad_basic_7d',
  });
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadMyAds = async () => {
    if (!user) return;
    try {
      const snap = await getDocs(
        query(collection(db, 'advertisements'), where('advertiserId', '==', user.uid), orderBy('createdAt', 'desc'), limit(25))
      );
      setAds(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Advertisement, 'id'>) })));
    } catch {
      // ignore empty
    }
  };

  useEffect(() => {
    void loadMyAds();
    getDoc(doc(db, 'platform_settings', 'global'))
      .then((snap) => {
        if (snap.exists()) {
          const s = snap.data() as PlatformSettings;
          setAdPrices({
            ad_basic_7d: s.adBasicPriceNgn || 15000,
            ad_standard_14d: s.adStandardPriceNgn || 25000,
            ad_featured_30d: s.adFeaturedPriceNgn || 50000,
          });
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setError('');
    setMessage('');
    try {
      let bannerUrl = '';
      if (bannerFile) {
        bannerUrl = await uploadImageAsset(bannerFile, `posts/${user.uid}/ad_${Date.now()}.jpg`, 960);
      }
      const pkg = AD_PACKAGES.find((p) => p.id === form.packageId) || AD_PACKAGES[0];
      const budgetNgn = adPrices[pkg.id] || pkg.priceNgn;

      await addDoc(collection(db, 'advertisements'), {
        advertiserId: user.uid,
        businessName: form.businessName.trim().slice(0, 80),
        title: form.title.trim().slice(0, 100),
        description: form.description.trim().slice(0, 300),
        bannerUrl,
        targetUrl: safeUrl(form.targetUrl) || '',
        category: form.category,
        targetAudience: form.targetAudience.trim().slice(0, 100),
        durationDays: pkg.days,
        budgetNgn,
        status: 'pending',
        impressions: 0,
        clicks: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setShowForm(false);
      setBannerFile(null);
      setForm({
        businessName: '',
        title: '',
        description: '',
        targetUrl: '',
        category: 'Business',
        targetAudience: 'All Nigerian adults (18–35)',
        packageId: 'ad_basic_7d',
      });
      setMessage('Campaign submitted for administrator moderation. Approved ads display with a Sponsored label.');
      void loadMyAds();
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#092B23] dark:text-white">Advertise on NGC</h1>
          <p className="text-sm text-[#4A6158] dark:text-[#A3BEB3]">All campaigns require moderator approval before going live and are clearly labeled as Sponsored.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#087443] px-4 py-2.5 text-xs sm:text-sm font-medium text-white cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Submit Campaign
        </button>
      </div>

      {message && <div className="rounded-lg bg-[#087443] px-4 py-2.5 text-xs font-medium text-white">{message}</div>}
      {error && <div className="rounded-lg bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {AD_PACKAGES.map((pkg) => (
          <div key={pkg.id} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5">
            <p className="text-xs text-[#6B8279]">{pkg.days} days</p>
            <h3 className="mt-1 font-display text-lg font-semibold text-[#172B24] dark:text-white">{pkg.label}</h3>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#087443] dark:text-[#D4AF37] tabular-nums">
              {formatNgn(adPrices[pkg.id] || pkg.priceNgn)}
            </p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6">
        <h2 className="font-display text-lg font-semibold text-[#092B23] dark:text-white">Your Campaigns</h2>
        {ads.length === 0 ? (
          <div className="mt-6 text-center py-6">
            <Megaphone className="mx-auto h-7 w-7 text-[#6B8279]" />
            <p className="mt-2 text-sm text-[#6B8279]">No campaigns submitted yet.</p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DCE5DF] dark:border-[#1D3C32] text-[#6B8279]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Campaign</th>
                  <th className="py-2 pr-4 font-medium">Category</th>
                  <th className="py-2 pr-4 font-medium">Budget</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Impressions</th>
                  <th className="py-2 pr-4 font-medium">Clicks</th>
                  <th className="py-2 font-medium">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#19332A] tabular-nums">
                {ads.map((ad) => (
                  <tr key={ad.id}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#172B24] dark:text-white">{ad.title}</p>
                      <p className="text-[#6B8279]">{ad.businessName}</p>
                    </td>
                    <td className="py-3 pr-4">{ad.category}</td>
                    <td className="py-3 pr-4 font-mono">{formatNgn(ad.budgetNgn)}</td>
                    <td className="py-3 pr-4 capitalize font-medium">{ad.status}</td>
                    <td className="py-3 pr-4">{ad.impressions}</td>
                    <td className="py-3 pr-4">{ad.clicks}</td>
                    <td className="py-3 text-[#6B8279]">{formatRelativeTime(ad.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form onSubmit={handleSubmit} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#D8E2DC] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Submit Sponsored Advertisement</h3>
              <button type="button" onClick={() => setShowForm(false)} className="cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <input required maxLength={80} value={form.businessName} onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))} placeholder="Business or brand name" className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
            <input required maxLength={100} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Ad headline" className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
            <textarea required rows={3} maxLength={300} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Campaign copy" className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
            <input type="url" value={form.targetUrl} onChange={(e) => setForm((f) => ({ ...f, targetUrl: e.target.value }))} placeholder="Destination URL (https://...)" className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm">
                {COMMUNITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={form.packageId} onChange={(e) => setForm((f) => ({ ...f, packageId: e.target.value }))} className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm">
                {AD_PACKAGES.map((p) => <option key={p.id} value={p.id}>{p.label} ({formatNgn(adPrices[p.id] || p.priceNgn)})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Banner image (optional, max 5MB)</label>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setBannerFile(e.target.files?.[0] || null)} className="text-xs" />
            </div>
            <button type="submit" disabled={submitting} className="w-full rounded-lg bg-[#087443] py-2.5 text-sm font-medium text-white cursor-pointer disabled:opacity-60">
              {submitting ? 'Submitting…' : 'Submit for Moderation'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
