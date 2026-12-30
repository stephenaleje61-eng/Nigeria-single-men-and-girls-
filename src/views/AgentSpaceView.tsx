import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Crown,
  ExternalLink,
  ImagePlus,
  Mail,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { mapAgent, mapAgentEnquiry } from '../lib/supabaseMappers';
import { useAuth } from '../contexts/AuthContext';
import {
  AGENT_CATEGORIES,
  NIGERIAN_STATES,
  formatRelativeTime,
  safeWhatsAppUrl,
} from '../lib/constants';
import { uploadImageAsset } from '../lib/storageUpload';
import { Avatar } from '../components/Avatar';
import type { AgentEnquiry, AgentProfile, NavTab } from '../types';

interface AgentSpaceViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const AgentSpaceView: React.FC<AgentSpaceViewProps> = ({ onNavigate }) => {
  const { user, profile } = useAuth();
  const [subTab, setSubTab] = useState<'directory' | 'dashboard'>('directory');
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [myAgent, setMyAgent] = useState<AgentProfile | null>(null);
  const [enquiries, setEnquiries] = useState<AgentEnquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Filters
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stateFilter, setStateFilter] = useState('All');

  // Enquiry modal
  const [enquiryTarget, setEnquiryTarget] = useState<AgentProfile | null>(null);
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [enquiryPhone, setEnquiryPhone] = useState('');
  const [sendingEnquiry, setSendingEnquiry] = useState(false);

  // Registration form
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [savingAgent, setSavingAgent] = useState(false);
  const [form, setForm] = useState({
    businessName: '',
    agentName: profile?.displayName || '',
    category: AGENT_CATEGORIES[0] as string,
    description: '',
    servicesText: '',
    state: profile?.state || 'Lagos',
    city: profile?.city || '',
    whatsapp: '',
    photoURL: profile?.photoURL || '',
  });

  useEffect(() => {
    let active = true;
    const loadAgents = async () => {
      setLoading(true);
      setError('');
      try {
        const { data: agentRows, error: agentErr } = await supabase
          .from('agents')
          .select('*')
          .eq('status', 'active')
          .order('is_featured', { ascending: false })
          .order('verified', { ascending: false })
          .limit(100);
        if (agentErr) throw agentErr;
        if (!active) return;

        setAgents((agentRows || []).map(mapAgent));

        if (user) {
          const [mineRes, enqRes] = await Promise.all([
            supabase.from('agents').select('*').eq('id', user.uid).maybeSingle(),
            supabase
              .from('agent_enquiries')
              .select('*')
              .eq('agent_uid', user.uid)
              .order('created_at', { ascending: false })
              .limit(60),
          ]);
          if (!active) return;
          if (mineRes.data) {
            const mine = mapAgent(mineRes.data);
            setMyAgent(mine);
            setForm({
              businessName: mine.businessName,
              agentName: mine.agentName,
              category: mine.category,
              description: mine.description,
              servicesText: (mine.services || []).join(', '),
              state: mine.state,
              city: mine.city,
              whatsapp: mine.whatsapp,
              photoURL: mine.photoURL || '',
            });
          }
          setEnquiries((enqRes.data || []).map(mapAgentEnquiry));
        }
      } catch (err) {
        if (active) setError(formatFriendlySupabaseError(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadAgents();
    return () => {
      active = false;
    };
  }, [user]);

  const showFlash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const filteredAgents = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return agents
      .filter((a) => {
        if (categoryFilter !== 'All' && a.category !== categoryFilter) return false;
        if (stateFilter !== 'All' && a.state !== stateFilter) return false;
        if (q) {
          const hay = `${a.businessName} ${a.agentName} ${a.category} ${a.description} ${a.state} ${a.city} ${(a.services || []).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const s = (x: AgentProfile) => (x.isFeatured ? 4 : 0) + (x.verified ? 2 : 0) + (x.isPremium ? 1 : 0);
        return s(b) - s(a);
      });
  }, [agents, searchText, categoryFilter, stateFilter]);

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    setError('');
    try {
      const url = await uploadImageAsset(file, `${user.uid}/${Date.now()}.jpg`, 640, 'agents');
      setForm((prev) => ({ ...prev, photoURL: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setSavingAgent(true);
    setError('');
    const services = form.servicesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    const payload = {
      business_name: form.businessName.trim().slice(0, 90),
      agent_name: form.agentName.trim().slice(0, 80) || profile.displayName,
      category: form.category,
      description: form.description.trim().slice(0, 800),
      services,
      state: form.state,
      city: form.city.trim().slice(0, 60),
      whatsapp: form.whatsapp.trim().slice(0, 20),
      photo_url: form.photoURL,
      updated_at: new Date().toISOString(),
    };

    try {
      if (myAgent) {
        const { data, error: updErr } = await supabase
          .from('agents')
          .update(payload)
          .eq('id', user.uid)
          .select('*')
          .single();
        if (updErr) throw updErr;
        const updated = mapAgent(data);
        setMyAgent(updated);
        setAgents((prev) => prev.map((a) => (a.uid === user.uid ? updated : a)));
        showFlash('Agent profile updated.');
      } else {
        const { data, error: insErr } = await supabase
          .from('agents')
          .insert({
            id: user.uid,
            ...payload,
            cover_url: '',
            verified: false,
            is_premium: false,
            is_featured: false,
            status: 'active',
            enquiries_count: 0,
          })
          .select('*')
          .single();
        if (insErr) throw insErr;
        const saved = mapAgent(data);
        setMyAgent(saved);
        setAgents((prev) => [saved, ...prev.filter((a) => a.uid !== user.uid)]);
        showFlash('Registered on Nigeria Agent Space! Apply for verification or Premium placement from your dashboard.');
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSavingAgent(false);
    }
  };

  const handleSendEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !enquiryTarget) return;
    if (enquiryTarget.uid === user.uid) {
      setError('You cannot send an enquiry to your own agent profile.');
      return;
    }
    setSendingEnquiry(true);
    setError('');
    try {
      const { error: enqErr } = await supabase.from('agent_enquiries').insert({
        agent_uid: enquiryTarget.uid,
        agent_name: enquiryTarget.businessName,
        sender_uid: user.uid,
        sender_name: profile.displayName,
        sender_phone: enquiryPhone.trim().slice(0, 20),
        message: enquiryMessage.trim().slice(0, 1000),
        status: 'new',
      });
      if (enqErr) throw enqErr;

      // Postgres trigger trg_sync_agent_enquiries increments enquiries_count automatically.
      void supabase.from('notifications').insert({
        user_id: enquiryTarget.uid,
        type: 'system',
        from_uid: user.uid,
        from_name: profile.displayName,
        from_photo: profile.photoURL || '',
        title: 'New Agent Enquiry',
        body: `${profile.displayName} enquired about ${enquiryTarget.businessName}.`,
        target_id: user.uid,
        target_tab: 'agents',
        read: false,
      });

      setAgents((prev) =>
        prev.map((a) =>
          a.uid === enquiryTarget.uid ? { ...a, enquiriesCount: (a.enquiriesCount || 0) + 1 } : a
        )
      );
      setEnquiryTarget(null);
      setEnquiryMessage('');
      setEnquiryPhone('');
      showFlash(`Enquiry sent to ${enquiryTarget.businessName}.`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSendingEnquiry(false);
    }
  };

  const handleEnquiryStatus = async (enq: AgentEnquiry, status: AgentEnquiry['status']) => {
    try {
      const { error: updErr } = await supabase
        .from('agent_enquiries')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', enq.id);
      if (updErr) throw updErr;
      setEnquiries((prev) => prev.map((x) => (x.id === enq.id ? { ...x, status } : x)));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-br from-[#18181B] via-[#2E1049] to-[#581C87] p-6 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-wider uppercase text-[#D4AF37]">Trusted Professionals</p>
            <h1 className="mt-1 font-display text-2xl font-bold">NIGERIA AGENT SPACE</h1>
            <p className="mt-1 text-sm text-[#E8DFEE] max-w-2xl">
              Connect with real estate, housing, recruitment, travel, car, event, digital marketing, and freelance agents across Nigeria.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSubTab(subTab === 'directory' ? 'dashboard' : 'directory')}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#18181B] hover:brightness-105 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Briefcase className="h-4 w-4" />
            {myAgent ? 'My Agent Dashboard' : 'Register as Agent'}
          </button>
        </div>
      </div>

      {notice && <div className="rounded-xl bg-[#581C87] px-4 py-2.5 text-xs font-medium text-white">{notice}</div>}
      {error && <div className="rounded-xl bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-[#F3ECF8] dark:bg-[#1B1522] p-1 w-fit border border-[#E8DFEE] dark:border-[#32243F]">
          <button
            type="button"
            onClick={() => setSubTab('directory')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              subTab === 'directory' ? 'bg-[#581C87] text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'
            }`}
          >
            Directory ({agents.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('dashboard')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              subTab === 'dashboard' ? 'bg-[#581C87] text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'
            }`}
          >
            My Agent Account ({enquiries.length})
          </button>
        </div>

        {subTab === 'directory' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search agents..."
                className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] px-2.5 py-1.5 text-xs"
            >
              <option value="All">All Agent Categories</option>
              {AGENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] px-2.5 py-1.5 text-xs"
            >
              <option value="All">All States</option>
              {NIGERIAN_STATES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {subTab === 'directory' ? (
        loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-48 rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] animate-pulse" />
            ))}
          </div>
        ) : filteredAgents.length === 0 ? (
          <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-12 text-center">
            <Briefcase className="mx-auto h-9 w-9 text-[#581C87] dark:text-[#D4AF37]" />
            <h2 className="mt-3 font-display text-lg font-semibold">No registered agents match yet</h2>
            <p className="mt-1 text-sm text-[#52525B] dark:text-[#B8A9C6]">
              Only real registered professionals appear here. Register your business in Agent Space to get discovered.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredAgents.map((agent) => {
              const waUrl = safeWhatsAppUrl(agent.whatsapp, `Hello ${agent.businessName}, I found your agent profile on NIGERIA SINGLE GIRLS AND BOYS.`);
              const isSelf = user?.uid === agent.uid;
              return (
                <article
                  key={agent.uid}
                  className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        src={agent.photoURL}
                        name={agent.businessName}
                        size="md"
                        tier={agent.isPremium ? 'vip' : 'free'}
                      />
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-[#18181B] dark:text-white flex items-center gap-1.5 truncate">
                          <span className="truncate">{agent.businessName}</span>
                          {agent.verified && <BadgeCheck className="h-4 w-4 text-[#D4AF37] shrink-0" />}
                        </h3>
                        <p className="text-xs text-[#581C87] dark:text-[#F9A8D4] font-medium truncate">
                          {agent.category} · {agent.agentName}
                        </p>
                        <p className="text-[11px] text-[#71717A] dark:text-[#9E8EB0] flex items-center gap-1 mt-0.5">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {agent.city ? `${agent.city}, ` : ''}{agent.state}
                        </p>
                      </div>
                    </div>
                    {agent.isFeatured && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#D4AF37] px-2 py-0.5 text-[10px] font-bold uppercase text-[#18181B] shrink-0">
                        <Crown className="h-3 w-3" /> Featured
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#52525B] dark:text-[#B8A9C6] leading-relaxed line-clamp-3">
                    {agent.description}
                  </p>

                  {agent.services && agent.services.length > 0 && (
                    <p className="text-[11px] text-[#71717A] dark:text-[#9E8EB0]">
                      Services: {agent.services.join(' · ')}
                    </p>
                  )}

                  <div className="mt-auto pt-2 flex flex-wrap items-center gap-2">
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => setEnquiryTarget(agent)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#581C87] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4C1D95] cursor-pointer"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        Send Enquiry
                      </button>
                    )}
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3.5 py-2 text-xs font-semibold text-[#111827] hover:brightness-95"
                      >
                        WhatsApp
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Registration / Edit Form */}
          <form onSubmit={handleSaveAgent} className="lg:col-span-7 rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">
                  {myAgent ? 'Manage Agent Profile' : 'Register as an Agent'}
                </h2>
                <p className="text-xs text-[#52525B] dark:text-[#B8A9C6]">
                  {myAgent
                    ? `Status: ${myAgent.status} · ${myAgent.verified ? 'Verified Agent' : 'Standard (Admin verification pending)'}`
                    : 'Create your official business profile to receive customer enquiries and WhatsApp leads.'}
                </p>
              </div>
              {myAgent && (
                <button
                  type="button"
                  onClick={() => onNavigate('premium')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-semibold text-[#18181B] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Upgrade
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Business / agency name</label>
                <input
                  required
                  maxLength={90}
                  value={form.businessName}
                  onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))}
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Agent full name</label>
                <input
                  required
                  maxLength={80}
                  value={form.agentName}
                  onChange={(e) => setForm((f) => ({ ...f, agentName: e.target.value }))}
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-2.5 py-2 text-sm"
                >
                  {AGENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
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
                  placeholder="Abuja / Lekki"
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">WhatsApp contact</label>
                <input
                  value={form.whatsapp}
                  onChange={(e) => setForm((f) => ({ ...f, whatsapp: e.target.value }))}
                  placeholder="08012345678"
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Services (comma-separated)</label>
                <input
                  value={form.servicesText}
                  onChange={(e) => setForm((f) => ({ ...f, servicesText: e.target.value }))}
                  placeholder="Rentals, Land Sales, Short-lets"
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">About your agency &amp; track record</label>
              <textarea
                required
                rows={4}
                maxLength={800}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <div>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoPick} className="hidden" />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3 py-2 text-xs font-medium cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4 text-[#581C87] dark:text-[#F9A8D4]" />
                  {uploading ? 'Uploading…' : 'Upload Logo / Photo'}
                </button>
              </div>
              <button
                type="submit"
                disabled={savingAgent || uploading}
                className="rounded-lg bg-[#581C87] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4C1D95] disabled:opacity-60 cursor-pointer"
              >
                {savingAgent ? 'Saving…' : myAgent ? 'Save Profile' : 'Register Agent'}
              </button>
            </div>
          </form>

          {/* Customer Enquiries Panel */}
          <div className="lg:col-span-5 rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">Customer Enquiries</h2>
            {enquiries.length === 0 ? (
              <p className="text-sm text-[#52525B] dark:text-[#B8A9C6]">
                No customer enquiries received yet. Enquiries submitted from the directory will appear here in real time.
              </p>
            ) : (
              <div className="space-y-3">
                {enquiries.map((enq) => (
                  <div key={enq.id} className="rounded-xl border border-[#E8DFEE] dark:border-[#32243F] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#18181B] dark:text-white">{enq.senderName}</span>
                      <span className="text-[10px] font-semibold uppercase text-[#581C87] dark:text-[#D4AF37]">
                        {enq.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#52525B] dark:text-[#B8A9C6]">{enq.message}</p>
                    <div className="flex items-center justify-between text-[11px] text-[#71717A] dark:text-[#9E8EB0]">
                      <span>{enq.senderPhone || 'No phone provided'}</span>
                      <span>{formatRelativeTime(enq.createdAt)}</span>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleEnquiryStatus(enq, 'replied')}
                        className="rounded-md bg-[#F3ECF8] dark:bg-[#2A1F36] px-2.5 py-1 text-[11px] font-medium text-[#581C87] dark:text-[#F9A8D4] cursor-pointer"
                      >
                        Mark Replied
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEnquiryStatus(enq, 'closed')}
                        className="rounded-md border border-[#E8DFEE] dark:border-[#32243F] px-2.5 py-1 text-[11px] text-[#71717A] cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Enquiry Modal */}
      {enquiryTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Enquire with {enquiryTarget.businessName}</h3>
              <button type="button" onClick={() => setEnquiryTarget(null)} className="p-1 text-[#71717A] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSendEnquiry} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Your phone / WhatsApp (optional)</label>
                <input
                  value={enquiryPhone}
                  onChange={(e) => setEnquiryPhone(e.target.value)}
                  placeholder="08012345678"
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">How can this agent help you?</label>
                <textarea
                  required
                  rows={4}
                  maxLength={1000}
                  value={enquiryMessage}
                  onChange={(e) => setEnquiryMessage(e.target.value)}
                  placeholder="Include budget, location, or timeline..."
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setEnquiryTarget(null)} className="rounded-lg px-4 py-2 text-sm text-[#52525B] cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingEnquiry}
                  className="rounded-lg bg-[#581C87] px-5 py-2 text-sm font-semibold text-white hover:bg-[#4C1D95] cursor-pointer"
                >
                  {sendingEnquiry ? 'Sending…' : 'Send Enquiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
