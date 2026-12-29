import React, { useEffect, useState } from 'react';
import { Calendar, Plus, Search, Users, X } from 'lucide-react';
import { addDoc, collection, getDocs, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore';
import { db, formatFriendlyFirebaseError } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { COMMUNITY_CATEGORIES, formatRelativeTime, NIGERIAN_STATES } from '../lib/constants';
import type { CommunityEvent, CommunityGroup, Post, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';

interface ExploreViewProps {
  onViewProfile: (uid: string) => void;
  onOpenCommunities: () => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({ onViewProfile, onOpenCommunities }) => {
  const { user, profile } = useAuth();
  const [section, setSection] = useState<'people' | 'communities' | 'trending' | 'events'>('people');
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [people, setPeople] = useState<UserProfile[]>([]);
  const [groups, setGroups] = useState<CommunityGroup[]>([]);
  const [trendingPosts, setTrendingPosts] = useState<Post[]>([]);
  const [events, setEvents] = useState<CommunityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEventModal, setShowEventModal] = useState(false);
  const [eventForm, setEventForm] = useState({
    title: '',
    description: '',
    location: '',
    state: 'Lagos',
    category: 'Nigerian lifestyle',
    eventDate: '',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        if (section === 'people') {
          const base =
            stateFilter !== 'All'
              ? query(collection(db, 'users'), where('isPrivate', '==', false), where('state', '==', stateFilter), limit(30))
              : query(collection(db, 'users'), where('isPrivate', '==', false), limit(30));
          const snap = await getDocs(base);
          setPeople(snap.docs.map((d) => d.data() as UserProfile).filter((u) => !u.isBanned));
        } else if (section === 'communities') {
          const base =
            categoryFilter !== 'All'
              ? query(collection(db, 'groups'), where('privacy', '==', 'public'), where('category', '==', categoryFilter), limit(30))
              : query(collection(db, 'groups'), where('privacy', '==', 'public'), limit(30));
          const snap = await getDocs(base);
          setGroups(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityGroup, 'id'>) })));
        } else if (section === 'trending') {
          const snap = await getDocs(query(collection(db, 'posts'), orderBy('likesCount', 'desc'), limit(20)));
          setTrendingPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Post, 'id'>) })));
        } else {
          const base =
            stateFilter !== 'All'
              ? query(collection(db, 'events'), where('state', '==', stateFilter), limit(25))
              : query(collection(db, 'events'), limit(25));
          const snap = await getDocs(base);
          setEvents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityEvent, 'id'>) })));
        }
      } catch (err) {
        setError(formatFriendlyFirebaseError(err));
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [section, stateFilter, categoryFilter]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    try {
      const ref = await addDoc(collection(db, 'events'), {
        ...eventForm,
        hostId: user.uid,
        hostName: profile.displayName,
        createdAt: serverTimestamp(),
      });
      setEvents((prev) => [{ id: ref.id, ...eventForm, hostId: user.uid, hostName: profile.displayName }, ...prev]);
      setShowEventModal(false);
      setEventForm({ title: '', description: '', location: '', state: 'Lagos', category: 'Nigerian lifestyle', eventDate: '' });
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const q = search.trim().toLowerCase();

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#092B23] dark:text-white">Explore & Discover</h1>
          <p className="text-sm text-[#4A6158] dark:text-[#A3BEB3]">Find real people, communities, trending threads, and local events across Nigeria.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B8279]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search usernames, interests..."
              className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] pl-9 pr-3 py-2 text-xs text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
            />
          </div>
          {(section === 'people' || section === 'events') && (
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] px-3 py-2 text-xs"
            >
              <option value="All">All states</option>
              {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          {section === 'communities' && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] px-3 py-2 text-xs"
            >
              <option value="All">All categories</option>
              {COMMUNITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-[#E9F0EC] dark:bg-[#0D231C] p-1">
          {(['people', 'communities', 'trending', 'events'] as const).map((tabKey) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setSection(tabKey)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                section === tabKey ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white' : 'text-[#4A6158] dark:text-[#A3BEB3]'
              }`}
            >
              {tabKey}
            </button>
          ))}
        </div>

        {section === 'events' && (
          <button
            type="button"
            onClick={() => setShowEventModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087443] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Post Event
          </button>
        )}
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

      {loading ? (
        <div className="animate-pulse h-48 rounded-2xl bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32]" />
      ) : section === 'people' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {people
            .filter(
              (u) =>
                !q ||
                u.displayName.toLowerCase().includes(q) ||
                u.username.toLowerCase().includes(q) ||
                (u.interests || []).some((i) => i.toLowerCase().includes(q))
            )
            .map((u) => (
              <button
                key={u.uid}
                type="button"
                onClick={() => onViewProfile(u.uid)}
                className="text-left rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4 hover:border-[#087443] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Avatar src={u.photoURL} name={u.displayName} size="md" tier={u.membershipTier} />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-[#172B24] dark:text-white truncate">{u.displayName}</p>
                    <p className="text-xs text-[#6B8279] truncate">@{u.username} · {u.state}</p>
                  </div>
                </div>
                {u.bio && <p className="mt-2.5 text-xs text-[#4A6158] dark:text-[#A3BEB3] line-clamp-2">{u.bio}</p>}
                {u.interests?.length > 0 && (
                  <p className="mt-2 text-[11px] text-[#087443] dark:text-[#D4AF37] truncate">{u.interests.slice(0, 3).join(' · ')}</p>
                )}
              </button>
            ))}
          {people.length === 0 && (
            <p className="col-span-full text-sm text-[#6B8279] py-6">No matching public members found yet.</p>
          )}
        </div>
      ) : section === 'communities' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups
            .filter((g) => !q || g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q))
            .map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={onOpenCommunities}
                className="text-left rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5 hover:border-[#087443] transition-colors cursor-pointer"
              >
                <p className="text-xs font-medium text-[#087443] dark:text-[#D4AF37]">{g.category}</p>
                <h3 className="mt-1 font-display text-base font-semibold text-[#172B24] dark:text-white">{g.name}</h3>
                <p className="mt-1.5 text-xs text-[#4A6158] dark:text-[#A3BEB3] line-clamp-2">{g.description}</p>
                <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#6B8279] tabular-nums">
                  <Users className="h-3.5 w-3.5" />
                  {g.membersCount} member{g.membersCount === 1 ? '' : 's'}
                </p>
              </button>
            ))}
          {groups.length === 0 && (
            <p className="col-span-full text-sm text-[#6B8279] py-6">No public communities created yet. Open Communities to launch the first one.</p>
          )}
        </div>
      ) : section === 'trending' ? (
        <div className="space-y-3">
          {trendingPosts
            .filter((p) => !q || p.content.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
            .map((p) => (
              <div key={p.id} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5">
                <p className="text-xs text-[#6B8279]">{p.authorName} · {p.category} · {formatRelativeTime(p.createdAt)}</p>
                <p className="mt-2 text-sm text-[#1E352D] dark:text-[#E2EFE8]">{p.content}</p>
                <p className="mt-2.5 text-xs text-[#087443] dark:text-[#D4AF37] tabular-nums">{p.likesCount} likes · {p.commentsCount} comments</p>
              </div>
            ))}
          {trendingPosts.length === 0 && <p className="text-sm text-[#6B8279] py-6">No trending posts yet.</p>}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {events
            .filter((e) => !q || e.title.toLowerCase().includes(q) || e.location.toLowerCase().includes(q))
            .map((ev) => (
              <div key={ev.id} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5">
                <p className="text-xs font-medium text-[#087443] dark:text-[#D4AF37]">{ev.category} · {ev.state}</p>
                <h3 className="mt-1 font-display text-base font-semibold text-[#172B24] dark:text-white">{ev.title}</h3>
                <p className="mt-1.5 text-xs text-[#4A6158] dark:text-[#A3BEB3]">{ev.description}</p>
                <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#6B8279]">
                  <Calendar className="h-3.5 w-3.5" />
                  {ev.eventDate} · {ev.location} · Hosted by {ev.hostName}
                </p>
              </div>
            ))}
          {events.length === 0 && <p className="col-span-full text-sm text-[#6B8279] py-6">No community events posted yet.</p>}
        </div>
      )}

      {showEventModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form onSubmit={handleCreateEvent} className="w-full max-w-md rounded-2xl border border-[#D8E2DC] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Post a Community Event</h3>
              <button type="button" onClick={() => setShowEventModal(false)} className="cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <input required maxLength={80} value={eventForm.title} onChange={(e) => setEventForm((f) => ({ ...f, title: e.target.value }))} placeholder="Event title" className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
            <textarea required rows={3} maxLength={400} value={eventForm.description} onChange={(e) => setEventForm((f) => ({ ...f, description: e.target.value }))} placeholder="What should attendees expect?" className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
            <input required maxLength={100} value={eventForm.location} onChange={(e) => setEventForm((f) => ({ ...f, location: e.target.value }))} placeholder="Venue / City" className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <select value={eventForm.state} onChange={(e) => setEventForm((f) => ({ ...f, state: e.target.value }))} className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm">
                {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input type="date" required value={eventForm.eventDate} onChange={(e) => setEventForm((f) => ({ ...f, eventDate: e.target.value }))} className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
            </div>
            <select value={eventForm.category} onChange={(e) => setEventForm((f) => ({ ...f, category: e.target.value }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm">
              {COMMUNITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <button type="submit" className="w-full rounded-lg bg-[#087443] py-2.5 text-sm font-medium text-white cursor-pointer">
              Publish Event
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
