import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Crown,
  Heart,
  MapPin,
  MessageSquare,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { mapProfile } from '../lib/supabaseMappers';
import { useAuth } from '../contexts/AuthContext';
import { NIGERIAN_STATES, RELATIONSHIP_INTENTS, pairId } from '../lib/constants';
import { Avatar } from '../components/Avatar';
import type { NavTab, UserProfile } from '../types';

interface DiscoverSinglesViewProps {
  onViewProfile: (uid: string) => void;
  onStartMessage: (target: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'>) => void;
  onNavigate: (tab: NavTab) => void;
}

export const DiscoverSinglesView: React.FC<DiscoverSinglesViewProps> = ({
  onViewProfile,
  onStartMessage,
  onNavigate,
}) => {
  const { user, profile } = useAuth();
  const [singles, setSingles] = useState<UserProfile[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [requestedIds, setRequestedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [searchText, setSearchText] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'female' | 'male'>('all');
  const [stateFilter, setStateFilter] = useState('All');
  const [cityFilter, setCityFilter] = useState('');
  const [intentFilter, setIntentFilter] = useState('All');
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(65);
  const [onlineOnly, setOnlineOnly] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSingles = async () => {
      setLoading(true);
      setError('');
      try {
        const { data, error: pErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('is_private', false)
          .limit(120);
        if (pErr) throw pErr;
        if (!active) return;
        const rows = (data || []).map(mapProfile).filter((u) => !u.isBanned && u.uid !== user?.uid);
        setSingles(rows);

        if (user) {
          const [fRes, rRes, sRes] = await Promise.all([
            supabase.from('follows').select('following_id').eq('follower_id', user.uid).limit(200),
            supabase.from('friend_requests').select('to_uid, status').eq('from_uid', user.uid).limit(200),
            supabase.from('dating_swipes').select('to_uid, action').eq('from_uid', user.uid).limit(200),
          ]);
          if (!active) return;
          setFollowingIds(new Set((fRes.data || []).map((d) => String(d.following_id))));
          setRequestedIds(
            new Set(
              (rRes.data || [])
                .filter((d) => d.status === 'pending' || d.status === 'accepted')
                .map((d) => String(d.to_uid))
            )
          );
          setLikedIds(
            new Set((sRes.data || []).filter((d) => d.action === 'like').map((d) => String(d.to_uid)))
          );
        }
      } catch (err) {
        if (active) setError(formatFriendlySupabaseError(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadSingles();
    return () => {
      active = false;
    };
  }, [user]);

  const showFlash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3200);
  };

  const filteredSingles = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const cityQ = cityFilter.trim().toLowerCase();
    return singles
      .filter((u) => {
        if (genderFilter !== 'all' && u.gender !== genderFilter) return false;
        if (stateFilter !== 'All' && u.state !== stateFilter) return false;
        if (cityQ && !(u.city || '').toLowerCase().includes(cityQ)) return false;
        if (intentFilter !== 'All' && (u.relationshipIntent || '') !== intentFilter) return false;
        if (onlineOnly && !(u.isOnline && u.showOnline !== false)) return false;
        if (typeof u.age === 'number') {
          if (u.age < minAge || u.age > maxAge) return false;
        }
        if (q) {
          const hay = `${u.displayName} ${u.username} ${u.bio || ''} ${u.state || ''} ${u.city || ''} ${u.relationshipIntent || ''} ${(u.interests || []).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const score = (x: UserProfile) =>
          (x.isFeatured ? 10 : 0) +
          (x.membershipTier === 'vip' ? 5 : x.membershipTier === 'premium' ? 3 : 0) +
          (x.isOnline && x.showOnline !== false ? 2 : 0) +
          (x.verified ? 1 : 0);
        return score(b) - score(a);
      });
  }, [singles, searchText, genderFilter, stateFilter, cityFilter, intentFilter, minAge, maxAge, onlineOnly]);

  const handleFollow = async (target: UserProfile) => {
    if (!user || !profile) return;
    const already = followingIds.has(target.uid);
    try {
      if (already) {
        await supabase.from('follows').delete().eq('follower_id', user.uid).eq('following_id', target.uid);
        setFollowingIds((prev) => {
          const next = new Set(prev);
          next.delete(target.uid);
          return next;
        });
        showFlash(`Unfollowed @${target.username}`);
      } else {
        await supabase.from('follows').upsert({ follower_id: user.uid, following_id: target.uid });
        void supabase.from('notifications').insert({
          user_id: target.uid,
          type: 'follow',
          from_uid: user.uid,
          from_name: profile.displayName,
          from_photo: profile.photoURL || '',
          title: 'New follower',
          body: `${profile.displayName} started following you.`,
          target_id: user.uid,
          target_tab: 'profile',
          read: false,
        });
        setFollowingIds((prev) => new Set(prev).add(target.uid));
        showFlash(`Following @${target.username}`);
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleLikeSingle = async (target: UserProfile) => {
    if (!user || !profile || likedIds.has(target.uid)) return;
    try {
      await supabase.from('dating_swipes').upsert({
        from_uid: user.uid,
        to_uid: target.uid,
        action: 'like',
      });
      void supabase.from('notifications').insert({
        user_id: target.uid,
        type: 'like',
        from_uid: user.uid,
        from_name: profile.displayName,
        from_photo: profile.photoURL || '',
        title: 'Someone liked your profile',
        body: `${profile.displayName} liked you on Discover Singles.`,
        target_id: user.uid,
        target_tab: 'matches',
        read: false,
      });
      setLikedIds((prev) => new Set(prev).add(target.uid));
      showFlash(`Liked ${target.displayName}`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleFriendRequest = async (target: UserProfile) => {
    if (!user || !profile || requestedIds.has(target.uid)) return;
    try {
      const reqId = pairId(user.uid, target.uid);
      await supabase.from('friend_requests').upsert({
        id: reqId,
        from_uid: user.uid,
        to_uid: target.uid,
        from_name: profile.displayName,
        from_username: profile.username,
        from_photo: profile.photoURL || '',
        status: 'pending',
        updated_at: new Date().toISOString(),
      });
      void supabase.from('notifications').insert({
        user_id: target.uid,
        type: 'friend_request',
        from_uid: user.uid,
        from_name: profile.displayName,
        from_photo: profile.photoURL || '',
        title: 'New friend request',
        body: `${profile.displayName} sent you a friend request.`,
        target_id: user.uid,
        target_tab: 'friends',
        read: false,
      });
      setRequestedIds((prev) => new Set(prev).add(target.uid));
      showFlash(`Friend request sent to ${target.displayName}`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-br from-[#2E1049] via-[#581C87] to-[#4C1D95] p-6 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-wider uppercase text-[#F9A8D4]">18+ Verified Adults Only</p>
            <h1 className="mt-1 font-display text-2xl font-bold">Discover Singles Across Nigeria</h1>
            <p className="mt-1 text-sm text-[#E8DFEE] max-w-2xl">
              Meet real men and women looking for serious relationships, marriage, dating, or genuine friendships.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('premium')}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#18181B] hover:brightness-105 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            Feature My Profile
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#581C87] px-4 py-2.5 text-xs font-medium text-white">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="h-4 w-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search name, city, bio, or interest..."
              className="w-full rounded-xl border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] pl-9 pr-3 py-2.5 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
            />
          </div>
          <select
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value as 'all' | 'female' | 'male')}
            className="md:col-span-2 rounded-xl border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2.5 text-sm text-[#18181B] dark:text-white"
          >
            <option value="all">All Genders</option>
            <option value="female">Women</option>
            <option value="male">Men</option>
          </select>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="md:col-span-2 rounded-xl border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2.5 text-sm text-[#18181B] dark:text-white"
          >
            <option value="All">All States</option>
            {NIGERIAN_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            placeholder="City (optional)"
            className="md:col-span-3 rounded-xl border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#110D16] px-3 py-2.5 text-sm text-[#18181B] dark:text-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <select
            value={intentFilter}
            onChange={(e) => setIntentFilter(e.target.value)}
            className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#110D16] px-3 py-1.5 text-xs font-medium text-[#18181B] dark:text-white"
          >
            <option value="All">Any relationship goal</option>
            {RELATIONSHIP_INTENTS.map((goal) => (
              <option key={goal} value={goal}>
                {goal}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 text-xs text-[#52525B] dark:text-[#B8A9C6] tabular-nums">
            <span>Age</span>
            <input
              type="number"
              min={18}
              max={99}
              value={minAge}
              onChange={(e) => setMinAge(Math.max(18, Number(e.target.value) || 18))}
              className="w-16 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#110D16] px-2 py-1 text-xs text-[#18181B] dark:text-white"
              aria-label="Minimum age"
            />
            <span>to</span>
            <input
              type="number"
              min={18}
              max={110}
              value={maxAge}
              onChange={(e) => setMaxAge(Math.max(minAge, Number(e.target.value) || 65))}
              className="w-16 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#110D16] px-2 py-1 text-xs text-[#18181B] dark:text-white"
              aria-label="Maximum age"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#52525B] dark:text-[#B8A9C6] cursor-pointer ml-auto">
            <input
              type="checkbox"
              checked={onlineOnly}
              onChange={(e) => setOnlineOnly(e.target.checked)}
              className="accent-[#581C87]"
            />
            Online now only
          </label>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-64 rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] animate-pulse" />
          ))}
        </div>
      ) : filteredSingles.length === 0 ? (
        <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-12 text-center">
          <Users className="mx-auto h-9 w-9 text-[#581C87] dark:text-[#F9A8D4]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-[#18181B] dark:text-white">
            No matching profiles yet
          </h2>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#B8A9C6] max-w-md mx-auto">
            Try widening your filters. All profiles shown here are real registered 18+ members.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSingles.map((person) => {
            const isOnline = Boolean(person.isOnline && person.showOnline !== false);
            const isFollowing = followingIds.has(person.uid);
            const isLiked = likedIds.has(person.uid);
            const isRequested = requestedIds.has(person.uid);

            return (
              <article
                key={person.uid}
                className="flex flex-col rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] overflow-hidden"
              >
                <div className="h-20 bg-gradient-to-r from-[#2E1049] via-[#581C87] to-[#831843] relative">
                  {person.isFeatured && (
                    <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#D4AF37] px-2 py-0.5 text-[10px] font-bold uppercase text-[#18181B]">
                      <Crown className="h-3 w-3" /> Featured
                    </span>
                  )}
                </div>

                <div className="px-4 pb-4 flex-1 flex flex-col">
                  <div className="-mt-9 flex items-end justify-between">
                    <div className="relative">
                      <Avatar
                        src={person.photoURL}
                        name={person.displayName}
                        size="lg"
                        tier={person.membershipTier}
                      />
                      {isOnline && (
                        <span
                          title="Online now"
                          className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#1B1522]"
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewProfile(person.uid)}
                      className="text-xs font-medium text-[#581C87] dark:text-[#F9A8D4] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      View profile
                    </button>
                  </div>

                  <div className="mt-3">
                    <h3 className="font-display text-base font-bold text-[#18181B] dark:text-white flex items-center gap-1.5">
                      <span className="truncate">{person.displayName}</span>
                      {typeof person.age === 'number' && (
                        <span className="font-normal text-[#52525B] dark:text-[#B8A9C6] tabular-nums">
                          {person.age}
                        </span>
                      )}
                      {person.verified && <BadgeCheck className="h-4 w-4 text-[#D4AF37] shrink-0" />}
                    </h3>
                    <p className="text-xs text-[#71717A] dark:text-[#9E8EB0] flex items-center gap-1 mt-0.5">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {person.city ? `${person.city}, ` : ''}{person.state}
                      </span>
                    </p>
                  </div>

                  {person.relationshipIntent && (
                    <p className="mt-2 text-xs font-medium text-[#DB2777] dark:text-[#F9A8D4]">
                      Looking for: {person.relationshipIntent}
                    </p>
                  )}

                  <p className="mt-2 text-xs text-[#52525B] dark:text-[#B8A9C6] line-clamp-2 leading-relaxed">
                    {person.bio || 'No biography added yet.'}
                  </p>

                  <div className="mt-auto pt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleLikeSingle(person)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                        isLiked
                          ? 'bg-[#FDF2F8] dark:bg-[#3A1A2E] text-[#DB2777] dark:text-[#F9A8D4]'
                          : 'bg-[#581C87] text-white hover:bg-[#4C1D95]'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${isLiked ? 'fill-current' : ''}`} />
                      {isLiked ? 'Liked' : 'Like'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartMessage({ uid: person.uid, displayName: person.displayName, photoURL: person.photoURL })}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] py-2 text-xs font-medium text-[#18181B] dark:text-white hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36] whitespace-nowrap cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleFollow(person)}
                      className={`rounded-lg py-1.5 text-[11px] font-medium transition whitespace-nowrap cursor-pointer ${
                        isFollowing
                          ? 'bg-[#F3ECF8] dark:bg-[#2A1F36] text-[#581C87] dark:text-[#F9A8D4]'
                          : 'border border-[#E8DFEE] dark:border-[#32243F] text-[#52525B] dark:text-[#B8A9C6]'
                      }`}
                    >
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleFriendRequest(person)}
                      disabled={isRequested}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#E8DFEE] dark:border-[#32243F] py-1.5 text-[11px] font-medium text-[#52525B] dark:text-[#B8A9C6] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      <UserPlus className="h-3 w-3" />
                      {isRequested ? 'Requested' : 'Add Friend'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
