import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Lock,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  BRAND,
  COMMUNITY_IMAGES,
  formatNgn,
  formatRelativeTime,
  HERO_IMAGE,
  MEMBERSHIP_PLANS,
} from '../lib/constants';
import type { CommunityGroup, Post, UserProfile } from '../types';
import { NGCLogo } from './NGCLogo';
import { Avatar } from './Avatar';
import { useTheme } from '../contexts/ThemeContext';
import { PWAInstallButton } from './PWAInstall';
import type { LegalDocType } from './LegalModal';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenLegal: (doc: LegalDocType) => void;
}

const COMMUNITY_SHOWCASE = [
  {
    name: 'Football & Matchday',
    category: 'Football',
    image: COMMUNITY_IMAGES.Football,
    description: 'Super Eagles debates, Premier League banter, and local viewing meetups across Lagos, Abuja, and PH.',
  },
  {
    name: 'Tech & Builders',
    category: 'Technology',
    image: COMMUNITY_IMAGES.Technology,
    description: 'Software engineers, founders, designers, and remote workers sharing jobs, products, and mentorship.',
  },
  {
    name: 'Afrobeats & Sound',
    category: 'Music',
    image: COMMUNITY_IMAGES.Music,
    description: 'Producers, DJs, and listeners discovering emerging Nigerian sounds and live sessions.',
  },
  {
    name: 'City Life & Style',
    category: 'Nigerian lifestyle',
    image: COMMUNITY_IMAGES['Nigerian lifestyle'],
    description: 'Weekend plans, travel recommendations, fashion inspiration, and rooftop networking events.',
  },
];

const BENEFITS = [
  {
    index: '01.',
    title: 'Real-time conversations without noise',
    body: 'Connect one-to-one with message requests, typing indicators, read receipts, image sharing, and voice notes built directly on live Firestore sync.',
  },
  {
    index: '02.',
    title: 'Communities organized around real Nigerian life',
    body: 'Twelve dedicated categories spanning football, music, business, fitness, fashion, tech, gaming, travel, education, and relationships.',
  },
  {
    index: '03.',
    title: 'Strictly 18+ with optional matching',
    body: 'Romantic matching stays opt-in only for verified adults. Exact GPS locations and home addresses are never exposed.',
  },
  {
    index: '04.',
    title: 'Privacy and verified security by default',
    body: 'Email addresses and dates of birth remain isolated from public profiles. Subscriptions verify server-side through Paystack and Flutterwave.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuth, onOpenLegal }) => {
  const { theme, toggleTheme } = useTheme();
  const [recentPosts, setRecentPosts] = useState<Post[]>([]);
  const [publicGroups, setPublicGroups] = useState<CommunityGroup[]>([]);
  const [featuredMembers, setFeaturedMembers] = useState<UserProfile[]>([]);

  useEffect(() => {
    const loadPublicPreview = async () => {
      try {
        const postsSnap = await getDocs(
          query(collection(db, 'posts'), orderBy('likesCount', 'desc'), limit(3))
        );
        setRecentPosts(postsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Post, 'id'>) })));
      } catch {
        setRecentPosts([]);
      }
      try {
        const groupsSnap = await getDocs(
          query(collection(db, 'groups'), where('privacy', '==', 'public'), limit(4))
        );
        setPublicGroups(groupsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityGroup, 'id'>) })));
      } catch {
        setPublicGroups([]);
      }
      try {
        const membersSnap = await getDocs(
          query(collection(db, 'users'), where('isPrivate', '==', false), where('verified', '==', true), limit(4))
        );
        setFeaturedMembers(membersSnap.docs.map((d) => d.data() as UserProfile));
      } catch {
        setFeaturedMembers([]);
      }
    };
    void loadPublicPreview();
  }, []);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] dark:bg-[#071612] text-[#172B24] dark:text-[#EDF4F0]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#DCE5DF] dark:border-[#19332A] bg-white/95 dark:bg-[#092B23]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a href="#top" className="whitespace-nowrap shrink-0">
            <NGCLogo />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#3C544B] dark:text-[#B9CFC6]">
            <button type="button" onClick={() => scrollTo('communities')} className="hover:text-[#087443] dark:hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Communities
            </button>
            <button type="button" onClick={() => scrollTo('benefits')} className="hover:text-[#087443] dark:hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Benefits
            </button>
            <button type="button" onClick={() => scrollTo('membership')} className="hover:text-[#087443] dark:hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Membership
            </button>
            <button type="button" onClick={() => scrollTo('safety')} className="hover:text-[#087443] dark:hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Safety
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#4A6158] dark:text-[#B9CFC6] hover:bg-[#EDF2EF] dark:hover:bg-[#13382D] transition-colors cursor-pointer"
              aria-label="Toggle light and dark theme"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="rounded-lg bg-[#087443] px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#065C35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Join Now
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split — balanced 2-column grid */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium tracking-wide text-[#087443] dark:text-[#D4AF37]">
                Nigeria's Social Network · Adults 18+
              </p>
              <h1
                className="mt-4 font-display font-bold tracking-tight text-[#092B23] dark:text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.65rem)', textWrap: 'balance' }}
              >
                Meet People. Make Friends. Build Connections.
              </h1>
              <p className="mt-5 max-w-xl text-base sm:text-lg text-[#425A51] dark:text-[#B9CFC6] leading-relaxed">
                {BRAND.tagline} A modern Nigerian social platform built for real friendships, vibrant communities, real-time messaging, and optional 18+ dating—without spam or fake profiles.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#087443] px-6 py-3 text-sm font-medium text-white hover:bg-[#065C35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Join Now
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTo('communities')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#C6D4CC] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] px-6 py-3 text-sm font-medium text-[#172B24] dark:text-white hover:border-[#087443] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore Communities
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-3 py-3 text-sm font-medium text-[#087443] dark:text-[#D4AF37] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign In
                </button>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#546B62] dark:text-[#98B4A8]">
                <span>Real Firebase authentication</span>
                <span aria-hidden="true">·</span>
                <span>NDPA 2023 privacy-first</span>
                <span aria-hidden="true">·</span>
                <span>Installable PWA</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] sm:min-h-[380px] overflow-hidden rounded-2xl bg-[#092B23]">
                <img
                  src={HERO_IMAGE}
                  alt="Young Nigerian friends and professionals talking over coffee in a sunlit Lagos lounge"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover lg:h-full"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#092B23]/80 via-[#092B23]/15 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 text-white">
                  <p className="text-sm font-medium">Lagos · Abuja · Port Harcourt · Enugu · Kano · Ibadan</p>
                  <p className="mt-0.5 text-xs text-white/80">
                    Connect locally across all 36 states, FCT Abuja, and the Nigerian diaspora.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width structural strip below hero split */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 border-t border-[#DCE5DF] dark:border-[#19332A] pt-7">
            <div>
              <p className="font-display text-lg font-semibold text-[#092B23] dark:text-white">37 Locations</p>
              <p className="mt-1 text-xs text-[#4A6158] dark:text-[#A3BEB3]">36 states, FCT Abuja, and Diaspora support.</p>
            </div>
            <div>
              <p className="font-display text-lg font-semibold text-[#092B23] dark:text-white">12 Categories</p>
              <p className="mt-1 text-xs text-[#4A6158] dark:text-[#A3BEB3]">Football, Music, Tech, Business, Style & more.</p>
            </div>
            <div>
              <p className="font-display text-lg font-semibold text-[#092B23] dark:text-white">Strictly 18+</p>
              <p className="mt-1 text-xs text-[#4A6158] dark:text-[#A3BEB3]">Adult-only registration and opt-in dating.</p>
            </div>
            <div className="flex items-center sm:justify-end">
              <PWAInstallButton variant="compact" />
            </div>
          </div>
        </section>

        {/* Popular Communities Showcase */}
        <section id="communities" className="border-t border-[#DCE5DF] dark:border-[#19332A] bg-white dark:bg-[#091E18] py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-bold tracking-tight text-[#092B23] dark:text-white">
                  Explore Nigerian communities
                </h2>
                <p className="mt-2 max-w-xl text-sm sm:text-base text-[#4A6158] dark:text-[#A3BEB3]">
                  Join real public or private groups built around shared interests—not algorithmic outrage.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="text-sm font-medium text-[#087443] dark:text-[#D4AF37] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Create or join a community →
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {COMMUNITY_SHOWCASE.map((item) => (
                <article key={item.name} className="group flex flex-col overflow-hidden rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-[#F4F7F5] dark:bg-[#0D231C]">
                  <div className="aspect-[4/3] overflow-hidden bg-[#092B23]">
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-xs font-medium text-[#087443] dark:text-[#D4AF37]">{item.category}</p>
                    <h3 className="mt-1 font-display text-lg font-semibold text-[#172B24] dark:text-white">
                      {item.name}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#4A6158] dark:text-[#A3BEB3] flex-1">
                      {item.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            {/* Live Public Communities from Firestore (only real data) */}
            {publicGroups.length > 0 && (
              <div className="mt-12 border-t border-[#DCE5DF] dark:border-[#1D3C32] pt-8">
                <h3 className="font-display text-lg font-semibold text-[#092B23] dark:text-white">
                  Active public groups
                </h3>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {publicGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onOpenAuth('register')}
                      className="text-left rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4 hover:border-[#087443] transition-colors cursor-pointer"
                    >
                      <p className="text-xs text-[#087443] dark:text-[#D4AF37]">{g.category}</p>
                      <p className="mt-1 font-display font-semibold text-[#172B24] dark:text-white truncate">{g.name}</p>
                      <p className="mt-1 text-xs text-[#4A6158] dark:text-[#A3BEB3] line-clamp-2">{g.description}</p>
                      <p className="mt-3 text-xs text-[#6B8279] tabular-nums">{g.membersCount} member{g.membersCount === 1 ? '' : 's'}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Trending Public Discussions (Real Firestore posts only) */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#092B23] dark:text-white">
                Trending discussions
              </h2>
              <p className="mt-2 text-sm text-[#4A6158] dark:text-[#A3BEB3]">
                Live public posts authored by verified community members. We never display invented conversations.
              </p>

              {recentPosts.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-[#C6D4CC] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] p-8">
                  <MessageSquare className="h-6 w-6 text-[#087443] dark:text-[#D4AF37]" />
                  <h3 className="mt-3 font-display text-base font-semibold text-[#172B24] dark:text-white">
                    No public discussions yet
                  </h3>
                  <p className="mt-1 text-sm text-[#4A6158] dark:text-[#A3BEB3]">
                    Be among the first members to start a real conversation on NAIJA GUYS CONNECT.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="mt-4 rounded-lg bg-[#087443] px-4 py-2 text-xs font-medium text-white hover:bg-[#065C35] cursor-pointer"
                  >
                    Start the first post
                  </button>
                </div>
              ) : (
                <div className="mt-6 divide-y divide-[#DCE5DF] dark:divide-[#1D3C32] rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C]">
                  {recentPosts.map((post) => (
                    <article key={post.id} className="p-5">
                      <div className="flex items-center gap-3">
                        <Avatar src={post.authorPhoto} name={post.authorName} size="sm" tier={post.authorTier} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#172B24] dark:text-white truncate">{post.authorName}</p>
                          <p className="text-xs text-[#6B8279]">
                            @{post.authorUsername} · {post.category} · {formatRelativeTime(post.createdAt)}
                          </p>
                        </div>
                      </div>
                      <p className="mt-3 text-sm text-[#2B423A] dark:text-[#DCE9E2] leading-relaxed line-clamp-3">
                        {post.content}
                      </p>
                      <p className="mt-3 text-xs text-[#6B8279] tabular-nums">
                        {post.likesCount} likes · {post.commentsCount} comments
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#092B23] dark:text-white">
                Featured members
              </h2>
              <p className="mt-2 text-sm text-[#4A6158] dark:text-[#A3BEB3]">
                Only approved, verified public profiles appear here. No fake testimonials or invented metrics.
              </p>

              {featuredMembers.length === 0 ? (
                <div className="mt-6 rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6">
                  <Users className="h-6 w-6 text-[#087443] dark:text-[#D4AF37]" />
                  <p className="mt-3 text-sm font-medium text-[#172B24] dark:text-white">
                    Verified members will appear here as accounts are approved by administration.
                  </p>
                  <p className="mt-1.5 text-xs text-[#4A6158] dark:text-[#A3BEB3]">
                    We intentionally keep this space empty until real verified profiles and genuine member stories exist.
                  </p>
                </div>
              ) : (
                <div className="mt-6 space-y-3">
                  {featuredMembers.map((m) => (
                    <div key={m.uid} className="flex items-center gap-3.5 rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4">
                      <Avatar src={m.photoURL} name={m.displayName} size="md" tier={m.membershipTier} />
                      <div className="min-w-0 flex-1">
                        <p className="font-display font-semibold text-sm text-[#172B24] dark:text-white truncate">
                          {m.displayName}
                        </p>
                        <p className="text-xs text-[#6B8279] truncate">
                          @{m.username} · {m.state}{m.city ? `, ${m.city}` : ''}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Platform Benefits */}
        <section id="benefits" className="border-t border-[#DCE5DF] dark:border-[#19332A] bg-white dark:bg-[#091E18] py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#092B23] dark:text-white">
              Built for genuine connection
            </h2>
            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-10">
              {BENEFITS.map((item) => (
                <div key={item.index} className="border-t border-[#DCE5DF] dark:border-[#1D3C32] pt-5">
                  <p className="font-mono text-xs font-medium text-[#087443] dark:text-[#D4AF37]">{item.index}</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-[#172B24] dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4A6158] dark:text-[#A3BEB3]">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Membership Pricing */}
        <section id="membership" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#092B23] dark:text-white">
              Simple, transparent memberships
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[#4A6158] dark:text-[#A3BEB3]">
              Start free with full social features. Upgrade anytime with server-verified Paystack or Flutterwave checkout.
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
                      ? 'border-[#D4AF37] bg-[#092B23] text-white'
                      : 'border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C]'
                  }`}
                >
                  <p className={`text-xs font-medium ${isVip ? 'text-[#D4AF37]' : 'text-[#087443] dark:text-[#D4AF37]'}`}>
                    {plan.audience}
                  </p>
                  <h3 className="mt-2 font-display text-2xl font-bold">{plan.name}</h3>
                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-semibold tabular-nums">
                      {formatNgn(plan.priceNgn)}
                    </span>
                    <span className={`text-xs ${isVip ? 'text-white/75' : 'text-[#6B8279]'}`}>
                      {plan.cadence}
                    </span>
                  </div>
                  <ul className="mt-6 space-y-2.5 flex-1">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-sm">
                        <Check className={`h-4 w-4 shrink-0 mt-0.5 ${isVip ? 'text-[#D4AF37]' : 'text-[#087443] dark:text-[#5DD49B]'}`} />
                        <span className={isVip ? 'text-white/90' : 'text-[#364F46] dark:text-[#C5D8D0]'}>{feat}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className={`mt-7 w-full rounded-lg py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                      isVip
                        ? 'bg-[#D4AF37] text-[#092B23] hover:bg-[#C39E2B]'
                        : 'bg-[#087443] text-white hover:bg-[#065C35]'
                    }`}
                  >
                    Get Started with {plan.name}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Privacy & Safety Section */}
        <section id="safety" className="border-t border-[#DCE5DF] dark:border-[#19332A] bg-[#092B23] text-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7">
                <h2 className="font-display text-3xl font-bold tracking-tight">
                  Privacy, anti-scam protection, and NDPA 2023 alignment
                </h2>
                <p className="mt-3 text-sm sm:text-base text-white/80 leading-relaxed max-w-2xl">
                  We enforce strict zero-tolerance against fraud, impersonation, romance scams, harassment, phishing, and underage accounts. Sensitive account records are split from public profiles and enforced by Firestore security rules.
                </p>
                <div className="mt-6 flex flex-wrap gap-6 text-xs text-white/85">
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                    Moderated report queue & audit logs
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <Lock className="h-4 w-4 text-[#D4AF37]" />
                    Private emails & server-verified payments
                  </span>
                </div>
              </div>
              <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="rounded-lg border border-white/25 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Read Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('guidelines')}
                  className="rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-medium text-[#092B23] hover:bg-[#C39E2B] transition-colors cursor-pointer"
                >
                  Community Guidelines
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#DCE5DF] dark:border-[#19332A] bg-white dark:bg-[#071612] py-10">
        <div className="mx-auto flex flex-col md:flex-row max-w-7xl items-start md:items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div>
            <NGCLogo />
            <p className="mt-2 text-xs text-[#6B8279]">
              © {new Date().getFullYear()} {BRAND.name}. Built for Nigerian adults 18+.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#4A6158] dark:text-[#A3BEB3]">
            <a href={`mailto:${BRAND.supportEmail}`} className="hover:text-[#087443] dark:hover:text-[#D4AF37]">
              Contact
            </a>
            <button type="button" onClick={() => onOpenLegal('help')} className="hover:text-[#087443] dark:hover:text-[#D4AF37] cursor-pointer">
              Help
            </button>
            <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-[#087443] dark:hover:text-[#D4AF37] cursor-pointer">
              Privacy Policy
            </button>
            <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-[#087443] dark:hover:text-[#D4AF37] cursor-pointer">
              Terms
            </button>
            <button type="button" onClick={() => onOpenLegal('guidelines')} className="hover:text-[#087443] dark:hover:text-[#D4AF37] cursor-pointer">
              Guidelines
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
