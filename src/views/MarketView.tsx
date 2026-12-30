import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  Crown,
  ExternalLink,
  Heart,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { mapProduct } from '../lib/supabaseMappers';
import { useAuth } from '../contexts/AuthContext';
import {
  MARKET_CATEGORIES,
  NIGERIAN_STATES,
  formatNgn,
  formatRelativeTime,
  safeUrl,
  safeWhatsAppUrl,
} from '../lib/constants';
import { uploadImageAsset } from '../lib/storageUpload';
import type { MarketProduct, NavTab } from '../types';

interface MarketViewProps {
  onViewProfile: (uid: string) => void;
  onNavigate: (tab: NavTab) => void;
}

export const MarketView: React.FC<MarketViewProps> = ({ onViewProfile, onNavigate }) => {
  const { user, profile } = useAuth();
  const [subTab, setSubTab] = useState<'browse' | 'favourites' | 'mine'>('browse');
  const [products, setProducts] = useState<MarketProduct[]>([]);
  const [myProducts, setMyProducts] = useState<MarketProduct[]>([]);
  const [favouriteIds, setFavouriteIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stateFilter, setStateFilter] = useState('All');

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: MARKET_CATEGORIES[0] as string,
    priceNgn: '',
    state: profile?.state || 'Lagos',
    city: profile?.city || '',
    whatsapp: '',
    condition: 'New' as MarketProduct['condition'],
    imageUrl: '',
    featuredRequested: false,
  });

  const loadMarket = async () => {
    setLoading(true);
    setError('');
    try {
      const { data: pubData, error: pubErr } = await supabase
        .from('marketplace_listings')
        .select('*')
        .in('status', ['approved', 'sold'])
        .order('created_at', { ascending: false })
        .limit(100);
      if (pubErr) throw pubErr;
      setProducts((pubData || []).map(mapProduct));

      if (user) {
        const [mineRes, favRes] = await Promise.all([
          supabase.from('marketplace_listings').select('*').eq('seller_id', user.uid).order('created_at', { ascending: false }).limit(80),
          supabase.from('marketplace_favourites').select('listing_id').eq('user_id', user.uid).limit(200),
        ]);
        setMyProducts((mineRes.data || []).map(mapProduct));
        setFavouriteIds(new Set((favRes.data || []).map((d) => String(d.listing_id))));
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMarket();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const showFlash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const displayedProducts = useMemo(() => {
    const base =
      subTab === 'mine'
        ? myProducts
        : subTab === 'favourites'
        ? products.filter((p) => favouriteIds.has(p.id))
        : products;
    const q = searchText.trim().toLowerCase();
    return base
      .filter((p) => {
        if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
        if (stateFilter !== 'All' && p.state !== stateFilter) return false;
        if (q) {
          const hay = `${p.title} ${p.description} ${p.category} ${p.state} ${p.city} ${p.sellerName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
  }, [subTab, products, myProducts, favouriteIds, categoryFilter, stateFilter, searchText]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      title: '',
      description: '',
      category: MARKET_CATEGORIES[0],
      priceNgn: '',
      state: profile?.state || 'Lagos',
      city: profile?.city || '',
      whatsapp: '',
      condition: 'New',
      imageUrl: '',
      featuredRequested: false,
    });
    setShowModal(true);
  };

  const openEditModal = (item: MarketProduct) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      description: item.description,
      category: item.category,
      priceNgn: String(item.priceNgn),
      state: item.state,
      city: item.city,
      whatsapp: item.whatsapp,
      condition: item.condition,
      imageUrl: item.imageUrl,
      featuredRequested: item.featuredRequested,
    });
    setShowModal(true);
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    setError('');
    try {
      const url = await uploadImageAsset(file, `${user.uid}/${Date.now()}.jpg`, 900, 'marketplace');
      setForm((prev) => ({ ...prev, imageUrl: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSaveListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (form.title.trim().length < 3) {
      setError('Product title must be at least 3 characters.');
      return;
    }
    const price = Number(form.priceNgn);
    if (!Number.isFinite(price) || price < 0) {
      setError('Enter a valid price in Nigerian Naira (₦).');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        const { data, error: upErr } = await supabase
          .from('marketplace_listings')
          .update({
            title: form.title.trim().slice(0, 120),
            description: form.description.trim().slice(0, 1500),
            category: form.category,
            price_ngn: Math.round(price),
            state: form.state,
            city: form.city.trim().slice(0, 60),
            whatsapp: form.whatsapp.trim().slice(0, 20),
            image_url: form.imageUrl,
            condition: form.condition,
            featured_requested: form.featuredRequested,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingId)
          .select('*')
          .single();
        if (upErr) throw upErr;
        if (data) {
          const updated = mapProduct(data);
          setMyProducts((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
          setProducts((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
        }
        showFlash('Listing updated.');
      } else {
        const { data, error: insErr } = await supabase
          .from('marketplace_listings')
          .insert({
            seller_id: user.uid,
            seller_name: profile.displayName,
            seller_username: profile.username,
            seller_photo: profile.photoURL || '',
            seller_verified: profile.verified || false,
            title: form.title.trim().slice(0, 120),
            description: form.description.trim().slice(0, 1500),
            category: form.category,
            price_ngn: Math.round(price),
            state: form.state,
            city: form.city.trim().slice(0, 60),
            whatsapp: form.whatsapp.trim().slice(0, 20),
            image_url: form.imageUrl,
            condition: form.condition,
            status: 'pending',
            is_featured: false,
            featured_requested: form.featuredRequested,
            views_count: 0,
          })
          .select('*')
          .single();
        if (insErr) throw insErr;
        if (data) setMyProducts((prev) => [mapProduct(data), ...prev]);
        showFlash('Listing submitted for admin approval. It will appear publicly once verified.');
        setSubTab('mine');
      }
      setShowModal(false);
      setEditingId(null);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFav = async (product: MarketProduct) => {
    if (!user) return;
    const already = favouriteIds.has(product.id);
    try {
      if (already) {
        await supabase.from('marketplace_favourites').delete().eq('user_id', user.uid).eq('listing_id', product.id);
        setFavouriteIds((prev) => {
          const next = new Set(prev);
          next.delete(product.id);
          return next;
        });
      } else {
        await supabase.from('marketplace_favourites').insert({ user_id: user.uid, listing_id: product.id });
        setFavouriteIds((prev) => new Set(prev).add(product.id));
        showFlash('Saved to favourites');
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleMarkSold = async (product: MarketProduct) => {
    const nextStatus = product.status === 'sold' ? 'approved' : 'sold';
    try {
      const { error: upErr } = await supabase
        .from('marketplace_listings')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', product.id);
      if (upErr) throw upErr;
      setMyProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, status: nextStatus } : p)));
      setProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, status: nextStatus } : p)));
      showFlash(nextStatus === 'sold' ? 'Marked as sold.' : 'Re-opened listing.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleDeleteProduct = async (product: MarketProduct) => {
    try {
      const { error: delErr } = await supabase.from('marketplace_listings').delete().eq('id', product.id);
      if (delErr) throw delErr;
      setMyProducts((prev) => prev.filter((p) => p.id !== product.id));
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      showFlash('Listing deleted.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-br from-[#2E1049] via-[#581C87] to-[#18181B] p-6 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-wider uppercase text-[#D4AF37]">Buy & Sell Across Nigeria</p>
            <h1 className="mt-1 font-display text-2xl font-bold">NIGERIA SINGLE MARKET</h1>
            <p className="mt-1 text-sm text-[#E8DFEE] max-w-2xl">
              Trade fashion, phones, cars, beauty, food, property, jobs, and services safely with WhatsApp contact and admin-reviewed listings.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#18181B] hover:brightness-105 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Post Item
            </button>
            <button
              type="button"
              onClick={() => onNavigate('premium')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 px-3.5 py-2.5 text-sm font-medium text-white hover:bg-white/10 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-[#F9A8D4]" />
              Promote
            </button>
          </div>
        </div>
      </div>

      {notice && <div className="rounded-xl bg-[#581C87] px-4 py-2.5 text-xs font-medium text-white">{notice}</div>}
      {error && <div className="rounded-xl bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-[#F3ECF8] dark:bg-[#1B1522] p-1 w-fit border border-[#E8DFEE] dark:border-[#32243F]">
          {([
            ['browse', 'Browse'],
            ['favourites', `Favourites (${favouriteIds.size})`],
            ['mine', `My Products (${myProducts.length})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                subTab === key
                  ? 'bg-[#581C87] text-white'
                  : 'text-[#52525B] dark:text-[#B8A9C6] hover:text-[#18181B] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search market..."
              className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] pl-8 pr-3 py-1.5 text-xs text-[#18181B] dark:text-white"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] px-2.5 py-1.5 text-xs text-[#18181B] dark:text-white"
          >
            <option value="All">All Categories</option>
            {MARKET_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] px-2.5 py-1.5 text-xs text-[#18181B] dark:text-white"
          >
            <option value="All">All States</option>
            {NIGERIAN_STATES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-72 rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] animate-pulse" />
          ))}
        </div>
      ) : displayedProducts.length === 0 ? (
        <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-12 text-center">
          <ShoppingBag className="mx-auto h-9 w-9 text-[#581C87] dark:text-[#F9A8D4]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-[#18181B] dark:text-white">
            {subTab === 'mine' ? 'You have not listed any products yet' : subTab === 'favourites' ? 'No favourite products saved' : 'No approved listings match your search'}
          </h2>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#B8A9C6]">
            Every product in Nigeria Single Market is submitted by real users and reviewed by our team before going live.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedProducts.map((item) => {
            const img = safeUrl(item.imageUrl);
            const waUrl = safeWhatsAppUrl(item.whatsapp, `Hello ${item.sellerName}, I saw "${item.title}" (${formatNgn(item.priceNgn)}) on NIGERIA SINGLE MARKET.`);
            const isFav = favouriteIds.has(item.id);
            const isMine = user?.uid === item.sellerId;

            return (
              <article
                key={item.id}
                className="flex flex-col rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] overflow-hidden"
              >
                <div className="relative h-44 bg-[#F3ECF8] dark:bg-[#2A1F36] flex items-center justify-center overflow-hidden">
                  {img ? (
                    <img src={img} alt={item.title} className="h-full w-full object-cover" />
                  ) : (
                    <ShoppingBag className="h-10 w-10 text-[#9E8EB0]" />
                  )}
                  {item.isFeatured && (
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-[#D4AF37] px-2 py-0.5 text-[10px] font-bold uppercase text-[#18181B]">
                      <Crown className="h-3 w-3" /> Featured
                    </span>
                  )}
                  {item.status !== 'approved' && (
                    <span className={`absolute bottom-2.5 left-2.5 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      item.status === 'sold' ? 'bg-[#18181B] text-white' : item.status === 'rejected' ? 'bg-red-600 text-white' : 'bg-[#581C87] text-white'
                    }`}>
                      {item.status === 'pending' ? 'Pending approval' : item.status}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleToggleFav(item)}
                    aria-label="Toggle favourite"
                    className="absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#581C87] shadow-sm cursor-pointer"
                  >
                    <Heart className={`h-4 w-4 ${isFav ? 'fill-[#DB2777] text-[#DB2777]' : ''}`} />
                  </button>
                </div>

                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-[#18181B] dark:text-white line-clamp-1">
                      {item.title}
                    </h3>
                    <span className="font-mono text-sm font-bold text-[#581C87] dark:text-[#D4AF37] whitespace-nowrap tabular-nums">
                      {formatNgn(item.priceNgn)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#71717A] dark:text-[#9E8EB0]">
                    {item.category} · {item.condition}
                  </p>
                  <p className="mt-2 text-xs text-[#52525B] dark:text-[#B8A9C6] line-clamp-2">
                    {item.description}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-[#71717A] dark:text-[#9E8EB0]">
                    <span className="flex items-center gap-1 truncate">
                      <MapPin className="h-3 w-3 shrink-0" />
                      {item.city ? `${item.city}, ` : ''}{item.state}
                    </span>
                    <span className="whitespace-nowrap">{formatRelativeTime(item.createdAt)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onViewProfile(item.sellerId)}
                    className="mt-2 text-left text-xs font-medium text-[#581C87] dark:text-[#F9A8D4] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Seller: {item.sellerName}</span>
                    {item.sellerVerified && <BadgeCheck className="h-3.5 w-3.5 text-[#D4AF37]" />}
                  </button>

                  <div className="mt-auto pt-3 flex items-center gap-2">
                    {waUrl && item.status !== 'sold' && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] py-2 text-xs font-semibold text-[#111827] hover:brightness-95 whitespace-nowrap"
                      >
                        WhatsApp Seller
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {isMine && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label="Edit listing"
                          className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] p-2 text-[#581C87] dark:text-[#D4AF37] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {item.status !== 'pending' && item.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => void handleMarkSold(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-2.5 py-2 text-xs font-medium text-[#18181B] dark:text-white cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {item.status === 'sold' ? 'Re-list' : 'Sold'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteProduct(item)}
                          aria-label="Delete listing"
                          className="rounded-lg border border-red-200 dark:border-red-900 p-2 text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#18181B] dark:text-white">
                {editingId ? 'Edit Listing' : 'Post Item on Market'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-[#71717A] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6]">
              Listings require brief admin approval to keep buyers safe from scams.
            </p>

            <form onSubmit={handleSaveListing} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Product title</label>
                <input
                  required
                  maxLength={120}
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Brand New iPhone 14 Pro 256GB"
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                  >
                    {MARKET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Price (₦ NGN)</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.priceNgn}
                    onChange={(e) => setForm((f) => ({ ...f, priceNgn: e.target.value }))}
                    placeholder="250000"
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">State</label>
                  <select
                    value={form.state}
                    onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-2.5 py-2 text-sm"
                  >
                    {NIGERIAN_STATES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">City</label>
                  <input
                    value={form.city}
                    onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="Ikeja"
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Condition</label>
                  <select
                    value={form.condition}
                    onChange={(e) => setForm((f) => ({ ...f, condition: e.target.value as MarketProduct['condition'] }))}
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-2.5 py-2 text-sm"
                  >
                    <option value="New">New</option>
                    <option value="Used">Used</option>
                    <option value="Service">Service</option>
                    <option value="Negotiable">Negotiable</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">WhatsApp number (optional, for buyers to chat)</label>
                <input
                  value={form.whatsapp}
                  onChange={(e) => setForm((f) => ({ ...f, whatsapp: e.target.value }))}
                  placeholder="08012345678"
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea
                  required
                  rows={3}
                  maxLength={1500}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Describe condition, specifications, delivery options..."
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImagePick} className="hidden" />
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3.5 py-2 text-xs font-medium cursor-pointer"
                  >
                    <ImagePlus className="h-4 w-4 text-[#581C87] dark:text-[#F9A8D4]" />
                    {uploading ? 'Uploading…' : form.imageUrl ? 'Replace photo' : 'Upload product photo'}
                  </button>
                  {form.imageUrl && <span className="text-xs text-emerald-600 dark:text-emerald-400">Photo attached</span>}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#52525B] dark:text-[#B8A9C6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.featuredRequested}
                  onChange={(e) => setForm((f) => ({ ...f, featuredRequested: e.target.checked }))}
                  className="accent-[#D4AF37]"
                />
                Request paid Featured Listing placement (from ₦2,500)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="rounded-lg px-4 py-2 text-sm text-[#52525B] dark:text-[#B8A9C6] cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="rounded-lg bg-[#581C87] px-5 py-2 text-sm font-semibold text-white hover:bg-[#4C1D95] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Submit for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
