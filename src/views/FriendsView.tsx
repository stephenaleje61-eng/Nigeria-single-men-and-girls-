import React, { useEffect, useState } from 'react';
import { Check, MessageSquare, Search, UserMinus, UserPlus, X } from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { mapFriendRequest, mapProfile } from '../lib/supabaseMappers';
import { useAuth } from '../contexts/AuthContext';
import { pairId } from '../lib/constants';
import type { FriendRequest, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';

interface FriendsViewProps {
  onViewProfile: (uid: string) => void;
  onStartMessage: (target: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'>) => void;
}

export const FriendsView: React.FC<FriendsViewProps> = ({ onViewProfile, onStartMessage }) => {
  const { user, profile } = useAuth();
  const [tab, setTab] = useState<'friends' | 'requests' | 'suggested'>('friends');
  const [search, setSearch] = useState('');

  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [suggested, setSuggested] = useState<Array<UserProfile & { sharedCount: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const [inRes, outRes, edgeRes, usersRes] = await Promise.all([
        supabase.from('friend_requests').select('*').eq('to_uid', user.uid).eq('status', 'pending').limit(40),
        supabase.from('friend_requests').select('*').eq('from_uid', user.uid).eq('status', 'pending').limit(40),
        supabase.from('friends').select('*').or(`user_id.eq.${user.uid},friend_id.eq.${user.uid}`).limit(60),
        supabase.from('profiles').select('*').eq('is_private', false).limit(40),
      ]);

      if (inRes.error) throw inRes.error;
      const inReqs = (inRes.data || []).map(mapFriendRequest);
      const outReqs = (outRes.data || []).map(mapFriendRequest);
      setIncoming(inReqs);
      setOutgoing(outReqs);

      const friendUids = new Set<string>();
      (edgeRes.data || []).forEach((row) => {
        if (row.user_id && row.user_id !== user.uid) friendUids.add(row.user_id);
        if (row.friend_id && row.friend_id !== user.uid) friendUids.add(row.friend_id);
      });

      if (friendUids.size > 0) {
        const { data: fProfiles } = await supabase
          .from('profiles')
          .select('*')
          .in('id', Array.from(friendUids));
        setFriends((fProfiles || []).map(mapProfile));
      } else {
        setFriends([]);
      }

      const myInterests = new Set(profile?.interests || []);
      const pendingUids = new Set([...inReqs.map((r) => r.fromUid), ...outReqs.map((r) => r.toUid)]);
      const allUsers = (usersRes.data || []).map(mapProfile);
      const nextSuggested = allUsers
        .filter((u) => u.uid !== user.uid && !u.isBanned && !friendUids.has(u.uid) && !pendingUids.has(u.uid))
        .map((u) => ({
          ...u,
          sharedCount: (u.interests || []).filter((i) => myInterests.has(i)).length,
        }))
        .sort((a, b) => b.sharedCount - a.sharedCount);
      setSuggested(nextSuggested);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const acceptRequest = async (req: FriendRequest) => {
    if (!user || !profile) return;
    try {
      const now = new Date().toISOString();
      const { error: upErr } = await supabase
        .from('friend_requests')
        .update({ status: 'accepted', updated_at: now })
        .eq('id', req.id);
      if (upErr) throw upErr;

      const [a, b] = [user.uid, req.fromUid].sort();
      await supabase.from('friends').upsert({ user_id: a, friend_id: b });
      void supabase.from('notifications').insert({
        user_id: req.fromUid,
        type: 'friend_accepted',
        from_uid: user.uid,
        from_name: profile.displayName,
        from_photo: profile.photoURL || '',
        title: `${profile.displayName} accepted your friend request`,
        body: 'You can now chat anytime.',
        target_id: user.uid,
        target_tab: 'friends',
        read: false,
      });
      setStatusMsg(`You and ${req.fromName} are now friends.`);
      void loadAll();
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const rejectRequest = async (req: FriendRequest) => {
    try {
      await supabase
        .from('friend_requests')
        .update({ status: 'rejected', updated_at: new Date().toISOString() })
        .eq('id', req.id);
      setIncoming((prev) => prev.filter((r) => r.id !== req.id));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const cancelRequest = async (req: FriendRequest) => {
    try {
      await supabase
        .from('friend_requests')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', req.id);
      setOutgoing((prev) => prev.filter((r) => r.id !== req.id));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const removeFriend = async (fUid: string) => {
    if (!user) return;
    try {
      const [a, b] = [user.uid, fUid].sort();
      await supabase.from('friends').delete().eq('user_id', a).eq('friend_id', b);
      setFriends((prev) => prev.filter((f) => f.uid !== fUid));
      setStatusMsg('Friend removed.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const sendRequest = async (target: UserProfile) => {
    if (!user || !profile) return;
    try {
      const reqId = pairId(user.uid, target.uid);
      const { data: existing } = await supabase
        .from('friend_requests')
        .select('status')
        .eq('id', reqId)
        .maybeSingle();
      if (existing && existing.status === 'pending') {
        setStatusMsg('A request is already pending.');
        return;
      }
      const now = new Date().toISOString();
      const { error: upErr } = await supabase.from('friend_requests').upsert({
        id: reqId,
        from_uid: user.uid,
        to_uid: target.uid,
        from_name: profile.displayName,
        from_username: profile.username,
        from_photo: profile.photoURL || '',
        status: 'pending',
        updated_at: now,
      });
      if (upErr) throw upErr;
      void supabase.from('notifications').insert({
        user_id: target.uid,
        type: 'friend_request',
        from_uid: user.uid,
        from_name: profile.displayName,
        from_photo: profile.photoURL || '',
        title: `${profile.displayName} sent you a friend request`,
        body: 'Accept or decline in Friends.',
        target_id: reqId,
        target_tab: 'friends',
        read: false,
      });
      setStatusMsg(`Friend request sent to ${target.displayName}.`);
      setSuggested((prev) => prev.filter((u) => u.uid !== target.uid));
      void loadAll();
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const q = search.trim().toLowerCase();
  const filteredFriends = friends.filter((f) => !q || f.displayName.toLowerCase().includes(q) || f.username.toLowerCase().includes(q));
  const filteredSuggested = suggested.filter((u) => !q || u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q) || u.state.toLowerCase().includes(q));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2E1049] dark:text-white">Friends & Connections</h1>
          <p className="text-sm text-[#52525B] dark:text-[#B8A9C6]">Manage friend requests and discover people with shared interests.</p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#71717A]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter people..."
            className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] pl-9 pr-3 py-2 text-xs text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
          />
        </div>
      </div>

      {statusMsg && <div className="rounded-lg bg-[#581C87] px-4 py-2 text-xs font-medium text-white">{statusMsg}</div>}
      {error && <div className="rounded-lg bg-red-50 dark:bg-red-950/40 px-4 py-2 text-xs text-red-700 dark:text-red-300">{error}</div>}

      <div className="inline-flex items-center gap-1 rounded-lg bg-[#F3ECF8] dark:bg-[#1B1522] p-1">
        <button
          type="button"
          onClick={() => setTab('friends')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${tab === 'friends' ? 'bg-white dark:bg-[#581C87] text-[#2E1049] dark:text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'}`}
        >
          Friends ({friends.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('requests')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${tab === 'requests' ? 'bg-white dark:bg-[#581C87] text-[#2E1049] dark:text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'}`}
        >
          Requests ({incoming.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('suggested')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${tab === 'suggested' ? 'bg-white dark:bg-[#581C87] text-[#2E1049] dark:text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'}`}
        >
          Suggested ({suggested.length})
        </button>
      </div>

      {loading ? (
        <div className="animate-pulse h-48 rounded-2xl bg-white dark:bg-[#1B1522] border border-[#E8DFEE] dark:border-[#32243F]" />
      ) : tab === 'friends' ? (
        filteredFriends.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] p-8 text-center text-sm text-[#71717A]">
            No friends yet. Explore suggested members to send your first friend request.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFriends.map((f) => (
              <div key={f.uid} className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4 flex flex-col justify-between gap-4">
                <button type="button" onClick={() => onViewProfile(f.uid)} className="flex items-center gap-3 text-left cursor-pointer">
                  <Avatar src={f.photoURL} name={f.displayName} size="md" tier={f.membershipTier} />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-[#18181B] dark:text-white truncate">{f.displayName}</p>
                    <p className="text-xs text-[#71717A] truncate">@{f.username} · {f.state}</p>
                  </div>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStartMessage({ uid: f.uid, displayName: f.displayName, photoURL: f.photoURL })}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#581C87] py-2 text-xs font-medium text-white cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeFriend(f.uid)}
                    className="p-2 rounded-lg border border-[#E8DFEE] dark:border-[#3E2E4E] text-[#71717A] hover:text-red-600 cursor-pointer"
                    aria-label="Remove friend"
                  >
                    <UserMinus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'requests' ? (
        <div className="space-y-6">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-white mb-3">Incoming requests</h3>
            {incoming.length === 0 ? (
              <p className="text-xs text-[#71717A]">No pending incoming requests.</p>
            ) : (
              <div className="space-y-3">
                {incoming.map((req) => (
                  <div key={req.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4">
                    <button type="button" onClick={() => onViewProfile(req.fromUid)} className="flex items-center gap-3 text-left min-w-0 cursor-pointer">
                      <Avatar src={req.fromPhoto} name={req.fromName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#18181B] dark:text-white truncate">{req.fromName}</p>
                        <p className="text-xs text-[#71717A] truncate">@{req.fromUsername}</p>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void acceptRequest(req)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#581C87] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void rejectRequest(req)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E8DFEE] dark:border-[#3E2E4E] px-3 py-1.5 text-xs text-[#52525B] dark:text-[#B8A9C6] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[#18181B] dark:text-white mb-3">Sent requests</h3>
            {outgoing.length === 0 ? (
              <p className="text-xs text-[#71717A]">No pending sent requests.</p>
            ) : (
              <div className="space-y-2.5">
                {outgoing.map((req) => (
                  <div key={req.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-3.5">
                    <span className="text-xs text-[#52525B] dark:text-[#B8A9C6]">Pending request · ID {req.toUid.slice(0, 8)}</span>
                    <button
                      type="button"
                      onClick={() => void cancelRequest(req)}
                      className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        filteredSuggested.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] p-8 text-center text-sm text-[#71717A]">
            No additional suggestions right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSuggested.map((u) => (
              <div key={u.uid} className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4 flex flex-col justify-between gap-3">
                <button type="button" onClick={() => onViewProfile(u.uid)} className="flex items-center gap-3 text-left cursor-pointer">
                  <Avatar src={u.photoURL} name={u.displayName} size="md" tier={u.membershipTier} />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-[#18181B] dark:text-white truncate">{u.displayName}</p>
                    <p className="text-xs text-[#71717A] truncate">@{u.username} · {u.state}</p>
                  </div>
                </button>
                {u.sharedCount > 0 && (
                  <p className="text-[11px] text-[#581C87] dark:text-[#D4AF37]">
                    {u.sharedCount} shared interest{u.sharedCount === 1 ? '' : 's'}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void sendRequest(u)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#581C87] py-2 text-xs font-medium text-white hover:bg-[#4C1D95] cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Send Friend Request
                </button>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
};
