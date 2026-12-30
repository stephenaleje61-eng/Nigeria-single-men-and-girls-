import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  Heart,
  Lock,
  MessageSquare,
  Moon,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sun,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { mapGroup, mapPost, mapProduct, mapProfile } from '../lib/supabaseMappers';
import {
  BRAND,
  COMMUNITY_IMAGES,
  formatNgn,
  formatRelativeTime,
  HERO_IMAGE,
  MEMBERSHIP_PLANS,
} from '../lib/constants';
import type { CommunityGroup, MarketProduct, Post, UserProfile } from '../types';
import { NGCLogo } from './NGCLogo';
import { Avatar } from './Avatar';
import { useTheme } from '../contexts/ThemeContext';
import { DownloadAppSection, PWAInstallButton } from './PWAInstall';
import type { LegalDocType } from './LegalModal';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenLegal: (doc: LegalDocType) => void;
}

const COMMUNITY_SHOWCASE = [
  {
    name: 'Relationships & Dating',
    category: 'Relationships',
    image: COMMUNITY_IMAGES['Nigerian lifestyle'],
    description: 'Real conversations about serious relationships, marriage readiness, and building lasting trust.',
  },
  {
    name: 'Tech & Entrepreneurs',
    category: 'Technology',
    image: COMMUNITY_IMAGES.Technology,
    description: 'Founders, developers, traders, and creators sharing opportunities, gigs, and mentorship.',
  },
  {
    name: 'Afrobeats & Lifestyle',
    category: 'Music',
    image: COMMUNITY_IMAGES.Music,
    description: 'Music, events, fashion, nightlife, and weekend hangouts across Lagos, Abuja, and Port Harcourt.',
  },
  {
    name: 'Sports & Matchday',
    category: 'Football',
    image: COMMUNITY_IMAGES.Football,
    description: 'Super Eagles banter, viewing meetups, fitness groups, and city-wide tournaments.',
  },
];

const BENEFITS = [
  {
    index: '01.',
    title: 'Discover Singles & 18+ Dating',
    body: 'Browse verified adult men and women across Nigeria by age, state, city, and relationship goal—whether marriage, serious dating, or friendship.',
  },
  {
    index: '02.',
    title: 'NIGERIA SINGLE MARKET',
    body: 'Buy and sell fashion, electronics, cars, beauty, food, property, jobs, and services safely with WhatsApp contact and admin-reviewed listings.',
  },
  {
    index: '03.',
    title: 'NIGERIA AGENT SPACE',
    body: 'Find real estate, accommodation, recruitment, travel, car, event, digital marketing, and freelance agents—or register your own agency.',
  },
  {
    index: '04.',
    title: 'Private Messaging & Real Security',
    body: 'Real-time 1:1 chats with photos and voice notes, NDPA 2023 privacy separation, anti-scam moderation, and Paystack / Flutterwave payments.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuth, onOpenLegal }) => {
  const { theme, toggleTheme } = useTheme();
  const [recentPosts, setRecentPosts] = useState<Post[]>([]);
  const [publicGroups, setPublicGroups] = useState<CommunityGroup[]>([]);
  const [featuredMembers, setFeaturedMembers] = useState<UserProfile[]>([]);
  const [marketPreview, setMarketPreview] = useState<MarketProduct[]>([]);

  useEffect(() => {
    const loadPublicPreview = async () => {
      const [postsRes, groupsRes, membersRes, mktRes] = await Promise.all([
        supabase.from('posts').select('*').order('likes_count', { ascending: false }).limit(3),
        supabase.from('groups').select('*').eq('privacy', 'public').limit(4),
        supabase.from('profiles').select('*').eq('is_private', false).eq('verified', true).limit(4),
        supabase.from('marketplace_listings').select('*').eq('status', 'approved').limit(4),
      ]);
      setRecentPosts(postsRes.data ? postsRes.data.map(mapPost) : []);
      setPublicGroups(groupsRes.data ? groupsRes.data.map(mapGroup) : []);
      setFeaturedMembers(membersRes.data ? membersRes.data.map(mapProfile) : []);
      setMarketPreview(mktRes.data ? mktRes.data.map(mapProduct) : []);
    };
    void loadPublicPreview();
  }, []);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FAF7FB] dark:bg-[#110D16] text-[#18181B] dark:text-[#F4EFF8]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E8DFEE] dark:border-[#2A1F36] bg-white/95 dark:bg-[#181220]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <a href="#top" className="whitespace-nowrap shrink-0">
            <NGCLogo />
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#52525B] dark:text-[#B8A9C6]">
            <button type="button" onClick={() => scrollTo('pillars')} className="hover:text-[#581C87] dark:hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Features
            </button>
            <button type="button" onClick={() => scrollTo('communities')} className="hover:text-[#581C87] dark:hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Groups
            </button>
            <button type="button" onClick={() => scrollTo('membership')} className="hover:text-[#581C87] dark:hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Membership
            </button>
            <button type="button" onClick={() => scrollTo('download-app')} className="hover:text-[#581C87] dark:hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Download App
            </button>
            <button type="button" onClick={() => scrollTo('safety')} className="hover:text-[#581C87] dark:hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Safety
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#52525B] dark:text-[#B8A9C6] hover:bg-[#F3ECF8] dark:hover:bg-[#2A1F36] transition-colors cursor-pointer"
              aria-label="Toggle light and dark theme"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex px-3 py-2 text-xs sm:text-sm font-medium text-[#581C87] dark:text-[#F9A8D4] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="rounded-lg bg-[#581C87] px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#4C1D95] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Join Free
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#DB2777] dark:text-[#F9A8D4]">
                Nigeria&apos;s Premier 18+ Community · Trade · Dating
              </p>
              <h1
                className="mt-4 font-display font-bold tracking-tight text-[#2E1049] dark:text-white leading-[1.06]"
                style={{ fontSize: 'clamp(2.2rem, 4.2vw, 3.6rem)', textWrap: 'balance' }}
              >
                Meet. Connect. Chat. Date. Trade. Grow.
              </h1>
              <p className="mt-5 max-w-xl text-base sm:text-lg text-[#52525B] dark:text-[#B8A9C6] leading-relaxed">
                Welcome to <strong>{BRAND.name}</strong> — one trusted Nigerian platform where 18+ singles build real relationships, trade in <strong>Nigeria Single Market</strong>, and connect with verified professionals in <strong>Nigeria Agent Space</strong>.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#581C87] px-6 py-3 text-sm font-semibold text-white hover:bg-[#4C1D95] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Create Free Account
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTo('pillars')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] px-6 py-3 text-sm font-medium text-[#18181B] dark:text-white hover:border-[#581C87] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore Platform
                </button>
                <PWAInstallButton variant="hero" label="Download App" />
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#71717A] dark:text-[#9E8EB0]">
                <span>Strictly 18+ adults</span>
                <span aria-hidden="true">·</span>
                <span>Zero fake profiles or stats</span>
                <span aria-hidden="true">·</span>
                <span>Installable PWA</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] sm:min-h-[390px] overflow-hidden rounded-2xl bg-[#2E1049]">
                <img
                  src={HERO_IMAGE}
                  alt="Nigerian adults connecting, smiling, and networking together in Lagos"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#2E1049]/85 via-[#2E1049]/20 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 text-white">
                  <p className="text-sm font-semibold text-[#F9A8D4]">
                    Lagos · Abuja · Port Harcourt · Enugu · Kano · Ibadan
                  </p>
                  <p className="mt-0.5 text-xs text-white/85">
                    Real singles, trusted sellers, and verified agents across all 36 states, FCT Abuja, and the Diaspora.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-pillar summary strip */}
          <div id="pillars" className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 border-t border-[#E8DFEE] dark:border-[#2A1F36] pt-8">
            <div className="flex items-start gap-3">
              <Heart className="h-5 w-5 text-[#DB2777] dark:text-[#F9A8D4] shrink-0 mt-0.5" />
              <div>
                <p className="font-display text-base font-bold text-[#2E1049] dark:text-white">Discover Singles</p>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6]">18+ men & women for serious dating, marriage, and friendship.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShoppingBag className="h-5 w-5 text-[#581C87] dark:text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <p className="font-display text-base font-bold text-[#2E1049] dark:text-white">Single Market</p>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6]">10 Naira trading categories with WhatsApp seller contact.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Briefcase className="h-5 w-5 text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <p className="font-display text-base font-bold text-[#2E1049] dark:text-white">Agent Space</p>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6]">Real estate, travel, cars, jobs, events & digital agents.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Smartphone className="h-5 w-5 text-[#581C87] dark:text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <p className="font-display text-base font-bold text-[#2E1049] dark:text-white">Download App</p>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6] mb-2.5">Install on Android, iPhone, iPad, or desktop.</p>
                <PWAInstallButton variant="compact" label="Download App" />
              </div>
            </div>
          </div>
        </section>

        {/* Live Market Preview (only if approved real listings exist) */}
        {marketPreview.length > 0 && (
          <section className="border-t border-[#E8DFEE] dark:border-[#2A1F36] bg-white dark:bg-[#15101C] py-14">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">Live Listings</p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#2E1049] dark:text-white">
                    Nigeria Single Market
                  </h2>
                </div>
                <button type="button" onClick={() => onOpenAuth('register')} className="text-sm font-semibold text-[#581C87] dark:text-[#F9A8D4] hover:underline whitespace-nowrap cursor-pointer">
                  Browse Market →
                </button>
              </div>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {marketPreview.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="text-left rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-[#FAF7FB] dark:bg-[#1B1522] p-4 hover:border-[#581C87] transition cursor-pointer"
                  >
                    <p className="text-[11px] font-medium text-[#581C87] dark:text-[#F9A8D4]">{item.category}</p>
                    <p className="mt-1 font-display font-bold text-sm text-[#18181B] dark:text-white truncate">{item.title}</p>
                    <p className="mt-2 font-mono text-base font-bold text-[#2E1049] dark:text-[#D4AF37] tabular-nums">{formatNgn(item.priceNgn)}</p>
                    <p className="mt-1 text-xs text-[#71717A]">{item.state}</p>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Communities Showcase */}
        <section id="communities" className="border-t border-[#E8DFEE] dark:border-[#2A1F36] bg-white dark:bg-[#15101C] py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-bold tracking-tight text-[#2E1049] dark:text-white">
                  Vibrant Nigerian groups
                </h2>
                <p className="mt-2 max-w-xl text-sm sm:text-base text-[#52525B] dark:text-[#B8A9C6]">
                  Join real communities built around love, business, tech, lifestyle, and city meetups.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="text-sm font-medium text-[#581C87] dark:text-[#D4AF37] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Groups →
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {COMMUNITY_SHOWCASE.map((item) => (
                <article key={item.name} className="group flex flex-col overflow-hidden rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-[#FAF7FB] dark:bg-[#1B1522]">
                  <div className="aspect-[4/3] overflow-hidden bg-[#2E1049]">
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-xs font-semibold text-[#DB2777] dark:text-[#F9A8D4]">{item.category}</p>
                    <h3 className="mt-1 font-display text-lg font-semibold text-[#18181B] dark:text-white">
                      {item.name}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#52525B] dark:text-[#B8A9C6] flex-1">
                      {item.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            {publicGroups.length > 0 && (
              <div className="mt-12 border-t border-[#E8DFEE] dark:border-[#32243F] pt-8">
                <h3 className="font-display text-lg font-semibold text-[#2E1049] dark:text-white">Active public groups</h3>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {publicGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onOpenAuth('register')}
                      className="text-left rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4 hover:border-[#581C87] transition-colors cursor-pointer"
                    >
                      <p className="text-xs text-[#581C87] dark:text-[#D4AF37]">{g.category}</p>
                      <p className="mt-1 font-display font-semibold text-[#18181B] dark:text-white truncate">{g.name}</p>
                      <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6] line-clamp-2">{g.description}</p>
                      <p className="mt-3 text-xs text-[#71717A] tabular-nums">{g.membersCount} member{g.membersCount === 1 ? '' : 's'}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Live Discussions & Verified Members */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#2E1049] dark:text-white">
                Trending discussions
              </h2>
              <p className="mt-2 text-sm text-[#52525B] dark:text-[#B8A9C6]">
                Real posts authored by registered members. We never invent fake conversations or fake engagement.
              </p>

              {recentPosts.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] p-8">
                  <MessageSquare className="h-6 w-6 text-[#581C87] dark:text-[#F9A8D4]" />
                  <h3 className="mt-3 font-display text-base font-semibold text-[#18181B] dark:text-white">
                    No public discussions yet
                  </h3>
                  <p className="mt-1 text-sm text-[#52525B] dark:text-[#B8A9C6]">
                    Be among the first members to start a real conversation on {BRAND.name}.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="mt-4 rounded-lg bg-[#581C87] px-4 py-2 text-xs font-medium text-white hover:bg-[#4C1D95] cursor-pointer"
                  >
                    Start the first post
                  </button>
                </div>
              ) : (
                <div className="mt-6 divide-y divide-[#E8DFEE] dark:divide-[#32243F] rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522]">
                  {recentPosts.map((post) => (
                    <article key={post.id} className="p-5">
                      <div className="flex items-center gap-3">
                        <Avatar src={post.authorPhoto} name={post.authorName} size="sm" tier={post.authorTier} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#18181B] dark:text-white truncate">{post.authorName}</p>
                          <p className="text-xs text-[#71717A]">
                            @{post.authorUsername} · {post.category} · {formatRelativeTime(post.createdAt)}
                          </p>
                        </div>
                      </div>
                      <p className="mt-3 text-sm text-[#3F3F46] dark:text-[#E8DFEE] leading-relaxed line-clamp-3">
                        {post.content}
                      </p>
                      <p className="mt-3 text-xs text-[#71717A] tabular-nums">
                        {post.likesCount} likes · {post.commentsCount} comments
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#2E1049] dark:text-white">
                Verified members
              </h2>
              <p className="mt-2 text-sm text-[#52525B] dark:text-[#B8A9C6]">
                Only approved public profiles appear here. Zero fake testimonials or invented user counts.
              </p>

              {featuredMembers.length === 0 ? (
                <div className="mt-6 rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6">
                  <Users className="h-6 w-6 text-[#581C87] dark:text-[#D4AF37]" />
                  <p className="mt-3 text-sm font-medium text-[#18181B] dark:text-white">
                    Verified members will appear here as accounts are approved by administration.
                  </p>
                  <p className="mt-1.5 text-xs text-[#52525B] dark:text-[#B8A9C6]">
                    We keep this space clean until real verified members join.
                  </p>
                </div>
              ) : (
                <div className="mt-6 space-y-3">
                  {featuredMembers.map((m) => (
                    <div key={m.uid} className="flex items-center gap-3.5 rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4">
                      <Avatar src={m.photoURL} name={m.displayName} size="md" tier={m.membershipTier} />
                      <div className="min-w-0 flex-1">
                        <p className="font-display font-semibold text-sm text-[#18181B] dark:text-white truncate">{m.displayName}</p>
                        <p className="text-xs text-[#71717A] truncate">@{m.username} · {m.state}{m.city ? `, ${m.city}` : ''}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Platform Benefits */}
        <section id="benefits" className="border-t border-[#E8DFEE] dark:border-[#2A1F36] bg-white dark:bg-[#15101C] py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#2E1049] dark:text-white">
              Everything you need in one Nigerian platform
            </h2>
            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-10">
              {BENEFITS.map((item) => (
                <div key={item.index} className="border-t border-[#E8DFEE] dark:border-[#32243F] pt-5">
                  <p className="font-mono text-xs font-semibold text-[#DB2777] dark:text-[#D4AF37]">{item.index}</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-[#18181B] dark:text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#52525B] dark:text-[#B8A9C6]">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Membership Pricing */}
        <section id="membership" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#2E1049] dark:text-white">
              Memberships & promotion plans
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[#52525B] dark:text-[#B8A9C6]">
              Start free with full access to singles, market, and agent directories. Upgrade anytime with Paystack or Flutterwave.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {MEMBERSHIP_PLANS.map((plan) => {
              const isVip = plan.id === 'vip_monthly';
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col rounded-2xl border p-6 sm:p-7 ${
                    isVip
                      ? 'border-[#D4AF37] bg-gradient-to-br from-[#2E1049] to-[#581C87] text-white'
                      : 'border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522]'
                  }`}
                >
                  <p className={`text-xs font-medium ${isVip ? 'text-[#F9A8D4]' : 'text-[#581C87] dark:text-[#D4AF37]'}`}>
                    {plan.audience}
                  </p>
                  <h3 className="mt-2 font-display text-2xl font-bold">{plan.name}</h3>
                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-semibold tabular-nums">{formatNgn(plan.priceNgn)}</span>
                    <span className={`text-xs ${isVip ? 'text-white/75' : 'text-[#71717A]'}`}>{plan.cadence}</span>
                  </div>
                  <ul className="mt-6 space-y-2.5 flex-1">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-sm">
                        <Check className={`h-4 w-4 shrink-0 mt-0.5 ${isVip ? 'text-[#D4AF37]' : 'text-[#581C87] dark:text-[#F9A8D4]'}`} />
                        <span className={isVip ? 'text-white/90' : 'text-[#3F3F46] dark:text-[#D5C9E0]'}>{feat}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className={`mt-7 w-full rounded-lg py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                      isVip ? 'bg-[#D4AF37] text-[#18181B] hover:brightness-105' : 'bg-[#581C87] text-white hover:bg-[#4C1D95]'
                    }`}
                  >
                    Get Started with {plan.name}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Download App */}
        <DownloadAppSection />

        {/* Privacy & Safety */}
        <section id="safety" className="border-t border-[#E8DFEE] dark:border-[#2A1F36] bg-[#2E1049] text-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7">
                <h2 className="font-display text-3xl font-bold tracking-tight">
                  Safety, privacy, and zero tolerance for fraud
                </h2>
                <p className="mt-3 text-sm sm:text-base text-white/80 leading-relaxed max-w-2xl">
                  We protect members against romance scams, fake product listings, impersonation, spam, and underage access. Private emails and dates of birth are separated from public profiles and protected by Supabase Row Level Security.
                </p>
                <div className="mt-6 flex flex-wrap gap-6 text-xs text-white/85">
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                    Admin-reviewed listings & reports
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <Lock className="h-4 w-4 text-[#F9A8D4]" />
                    Private contact data & verified checkout
                  </span>
                </div>
              </div>
              <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="rounded-lg border border-white/25 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('guidelines')}
                  className="rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#18181B] hover:brightness-105 transition-colors cursor-pointer"
                >
                  Community Guidelines
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E8DFEE] dark:border-[#2A1F36] bg-white dark:bg-[#110D16] py-10">
        <div className="mx-auto flex flex-col md:flex-row max-w-7xl items-start md:items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div>
            <NGCLogo />
            <p className="mt-2 text-xs text-[#71717A] dark:text-[#9E8EB0]">
              © {new Date().getFullYear()} {BRAND.name}. {BRAND.tagline}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#52525B] dark:text-[#B8A9C6]">
            <button type="button" onClick={() => scrollTo('download-app')} className="hover:text-[#581C87] dark:hover:text-[#D4AF37] cursor-pointer">Download App</button>
            <a href={`mailto:${BRAND.supportEmail}`} className="hover:text-[#581C87] dark:hover:text-[#D4AF37]">Contact</a>
            <button type="button" onClick={() => onOpenLegal('help')} className="hover:text-[#581C87] dark:hover:text-[#D4AF37] cursor-pointer">Help</button>
            <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-[#581C87] dark:hover:text-[#D4AF37] cursor-pointer">Privacy Policy</button>
            <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-[#581C87] dark:hover:text-[#D4AF37] cursor-pointer">Terms</button>
            <button type="button" onClick={() => onOpenLegal('guidelines')} className="hover:text-[#581C87] dark:hover:text-[#D4AF37] cursor-pointer">Guidelines</button>
          </div>
        </div>
      </footer>
    </div>
  );
};
