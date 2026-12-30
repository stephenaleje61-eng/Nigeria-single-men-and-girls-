import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Briefcase,
  Crown,
  Heart,
  Megaphone,
  MessageSquare,
  Settings,
  ShoppingBag,
  User,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Avatar } from '../components/Avatar';
import type { NavTab } from '../types';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { user, profile } = useAuth();
  const [counts, setCounts] = useState({
    friends: 0,
    matches: 0,
    messages: 0,
    products: 0,
    hasAgent: false,
    agentEnquiries: 0,
    unreadNotifs: 0,
  });

  useEffect(() => {
    if (!user) return;
    let active = true;
    const loadCounts = async () => {
      try {
        const [fRes, mRes, cRes, pRes, nRes, aRes, eRes] = await Promise.all([
          supabase
            .from('friends')
            .select('user_id', { count: 'exact', head: true })
            .or(`user_id.eq.${user.uid},friend_id.eq.${user.uid}`),
          supabase
            .from('matches')
            .select('id', { count: 'exact', head: true })
            .contains('user_ids', [user.uid]),
          supabase
            .from('conversations')
            .select('id', { count: 'exact', head: true })
            .contains('participant_ids', [user.uid]),
          supabase
            .from('marketplace_listings')
            .select('id', { count: 'exact', head: true })
            .eq('seller_id', user.uid),
          supabase
            .from('notifications')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', user.uid)
            .eq('read', false),
          supabase.from('agents').select('id').eq('id', user.uid).maybeSingle(),
          supabase
            .from('agent_enquiries')
            .select('id', { count: 'exact', head: true })
            .eq('agent_uid', user.uid)
            .eq('status', 'new'),
        ]);
        if (!active) return;
        setCounts({
          friends: fRes.count ?? profile?.friendsCount ?? 0,
          matches: mRes.count ?? 0,
          messages: cRes.count ?? 0,
          products: pRes.count ?? 0,
          hasAgent: Boolean(aRes.data),
          agentEnquiries: eRes.count ?? 0,
          unreadNotifs: nRes.count ?? 0,
        });
      } catch {
        // leave default zero counts safely
      }
    };
    void loadCounts();
    return () => {
      active = false;
    };
  }, [user, profile?.friendsCount]);

  const cards: Array<{
    key: NavTab;
    title: string;
    stat: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'profile',
      title: 'My Profile',
      stat: profile?.verified ? 'Verified' : profile?.membershipTier.toUpperCase() || 'FREE',
      desc: 'Edit bio, photos, relationship goal & privacy.',
      icon: User,
    },
    {
      key: 'friends',
      title: 'My Friends',
      stat: String(counts.friends),
      desc: 'Manage friend requests and accepted connections.',
      icon: Users,
    },
    {
      key: 'matches',
      title: 'My Matches',
      stat: String(counts.matches),
      desc: 'Mutual 18+ likes and dating preferences.',
      icon: Heart,
    },
    {
      key: 'messages',
      title: 'My Messages',
      stat: String(counts.messages),
      desc: 'Private real-time chats, photos & voice notes.',
      icon: MessageSquare,
    },
    {
      key: 'market',
      title: 'My Products',
      stat: String(counts.products),
      desc: 'Manage items listed in Nigeria Single Market.',
      icon: ShoppingBag,
    },
    {
      key: 'agents',
      title: 'My Agent Account',
      stat: counts.hasAgent ? `${counts.agentEnquiries} new` : 'Not registered',
      desc: counts.hasAgent ? 'View customer enquiries & business profile.' : 'Register as a verified Nigerian agent.',
      icon: Briefcase,
    },
    {
      key: 'notifications',
      title: 'My Notifications',
      stat: `${counts.unreadNotifs} unread`,
      desc: 'Likes, requests, matches, messages & updates.',
      icon: Bell,
    },
    {
      key: 'settings',
      title: 'My Settings',
      stat: profile?.isPrivate ? 'Private' : 'Public',
      desc: 'Account security, theme, alerts & deletion.',
      icon: Settings,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-br from-[#2E1049] via-[#581C87] to-[#18181B] p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <Avatar src={profile?.photoURL} name={profile?.displayName || 'Member'} size="lg" tier={profile?.membershipTier} />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold truncate">
              Welcome, {profile?.displayName}
            </h1>
            <p className="text-xs text-[#F9A8D4] mt-0.5">
              @{profile?.username} · {profile?.state} · {profile?.membershipTier.toUpperCase()} member
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('premium')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#18181B] hover:brightness-105 cursor-pointer"
          >
            <Crown className="h-3.5 w-3.5" />
            Upgrade / Feature
          </button>
          <button
            type="button"
            onClick={() => onNavigate('advertise')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
          >
            <Megaphone className="h-3.5 w-3.5 text-[#F9A8D4]" />
            Advertise
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => onNavigate(c.key)}
              className="group text-left rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5 hover:border-[#581C87] dark:hover:border-[#D4AF37] transition-colors flex flex-col gap-3 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3ECF8] dark:bg-[#2A1F36] text-[#581C87] dark:text-[#F9A8D4]">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="font-mono text-sm font-bold text-[#581C87] dark:text-[#D4AF37] tabular-nums">
                  {c.stat}
                </span>
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-[#18181B] dark:text-white flex items-center justify-between">
                  <span>{c.title}</span>
                  <ArrowRight className="h-4 w-4 text-[#71717A] group-hover:translate-x-0.5 transition-transform" />
                </h2>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6] leading-relaxed">
                  {c.desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
