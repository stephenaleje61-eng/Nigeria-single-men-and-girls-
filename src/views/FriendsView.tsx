import React, { useEffect, useState } from 'react';
import { Check, MessageSquare, Search, UserMinus, UserPlus, X } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, formatFriendlyFirebaseError } from '../lib/firebase';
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
      const [inSnap, outSnap, edgeSnap, usersSnap] = await Promise.all([
        getDocs(query(collection(db, 'friend_requests'), where('toUid', '==', user.uid), where('status', '==', 'pending'), limit(40))),
        getDocs(query(collection(db, 'friend_requests'), where('fromUid', '==', user.uid), where('status', '==', 'pending'), limit(40))),
        getDocs(query(collection(db, 'friends'), where('uids', 'array-contains', user.uid), limit(60))),
        getDocs(query(collection(db, 'users'), where('isPrivate', '==', false), limit(40))),
      ]);

      const inReqs = inSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }));
      const outReqs = outSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }));
      setIncoming(inReqs);
      setOutgoing(outReqs);

      const friendUids = new Set<string>();
      edgeSnap.docs.forEach((d) => {
        const uids = (d.data().uids as string[]) || [];
        uids.forEach((id) => {
          if (id !== user.uid) friendUids.add(id);
        });
      });

      const friendProfiles: UserProfile[] = [];
      await Promise.all(
        Array.from(friendUids).map(async (fUid) => {
          const uDoc = await getDoc(doc(db, 'users', fUid)).catch(() => null);
          if (uDoc?.exists()) friendProfiles.push(uDoc.data() as UserProfile);
        })
      );
      setFriends(friendProfiles);

      const myInterests = new Set(profile?.interests || []);
      const pendingUids = new Set([...inReqs.map((r) => r.fromUid), ...outReqs.map((r) => r.toUid)]);
      const allUsers = usersSnap.docs.map((d) => d.data() as UserProfile);
      const nextSuggested = allUsers
        .filter((u) => u.uid !== user.uid && !u.isBanned && !friendUids.has(u.uid) && !pendingUids.has(u.uid))
        .map((u) => ({
          ...u,
          sharedCount: (u.interests || []).filter((i) => myInterests.has(i)).length,
        }))
        .sort((a, b) => b.sharedCount - a.sharedCount);
      setSuggested(nextSuggested);
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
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
      await updateDoc(doc(db, 'friend_requests', req.id), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'friends', pairId(user.uid, req.fromUid)), {
        uids: [user.uid, req.fromUid].sort(),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', user.uid), { friendsCount: increment(1) }).catch(() => {});
      await updateDoc(doc(db, 'users', req.fromUid), { friendsCount: increment(1) }).catch(() => {});
      void addDoc(collection(db, 'notifications'), {
        userId: req.fromUid,
        type: 'friend_accepted',
        fromUid: user.uid,
        fromName: profile.displayName,
        fromPhoto: profile.photoURL || '',
        title: `${profile.displayName} accepted your friend request`,
        body: 'You can now chat anytime.',
        targetId: user.uid,
        targetTab: 'friends',
        read: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});
      setStatusMsg(`You and ${req.fromName} are now friends.`);
      void loadAll();
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const rejectRequest = async (req: FriendRequest) => {
    try {
      await updateDoc(doc(db, 'friend_requests', req.id), { status: 'rejected', updatedAt: serverTimestamp() });
      setIncoming((prev) => prev.filter((r) => r.id !== req.id));
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const cancelRequest = async (req: FriendRequest) => {
    try {
      await updateDoc(doc(db, 'friend_requests', req.id), { status: 'cancelled', updatedAt: serverTimestamp() });
      setOutgoing((prev) => prev.filter((r) => r.id !== req.id));
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const removeFriend = async (fUid: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'friends', pairId(user.uid, fUid)));
      await updateDoc(doc(db, 'users', user.uid), { friendsCount: increment(-1) }).catch(() => {});
      await updateDoc(doc(db, 'users', fUid), { friendsCount: increment(-1) }).catch(() => {});
      setFriends((prev) => prev.filter((f) => f.uid !== fUid));
      setStatusMsg('Friend removed.');
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const sendRequest = async (target: UserProfile) => {
    if (!user || !profile) return;
    try {
      const reqId = pairId(user.uid, target.uid);
      const existing = await getDoc(doc(db, 'friend_requests', reqId));
      if (existing.exists() && existing.data()?.status === 'pending') {
        setStatusMsg('A request is already pending.');
        return;
      }
      await setDoc(doc(db, 'friend_requests', reqId), {
        fromUid: user.uid,
        toUid: target.uid,
        fromName: profile.displayName,
        fromUsername: profile.username,
        fromPhoto: profile.photoURL || '',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(`Friend request sent to ${target.displayName}.`);
      setSuggested((prev) => prev.filter((u) => u.uid !== target.uid));
      void loadAll();
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const q = search.trim().toLowerCase();
  const filteredFriends = friends.filter((f) => !q || f.displayName.toLowerCase().includes(q) || f.username.toLowerCase().includes(q));
  const filteredSuggested = suggested.filter((u) => !q || u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q) || u.state.toLowerCase().includes(q));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#092B23] dark:text-white">Friends & Connections</h1>
          <p className="text-sm text-[#4A6158] dark:text-[#A3BEB3]">Manage friend requests and discover people with shared interests.</p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B8279]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter people..."
            className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] pl-9 pr-3 py-2 text-xs text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
          />
        </div>
      </div>

      {statusMsg && <div className="rounded-lg bg-[#087443] px-4 py-2 text-xs font-medium text-white">{statusMsg}</div>}
      {error && <div className="rounded-lg bg-red-50 dark:bg-red-950/40 px-4 py-2 text-xs text-red-700 dark:text-red-300">{error}</div>}

      <div className="inline-flex items-center gap-1 rounded-lg bg-[#E9F0EC] dark:bg-[#0D231C] p-1">
        <button
          type="button"
          onClick={() => setTab('friends')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${tab === 'friends' ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white' : 'text-[#4A6158] dark:text-[#A3BEB3]'}`}
        >
          Friends ({friends.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('requests')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${tab === 'requests' ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white' : 'text-[#4A6158] dark:text-[#A3BEB3]'}`}
        >
          Requests ({incoming.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('suggested')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${tab === 'suggested' ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white' : 'text-[#4A6158] dark:text-[#A3BEB3]'}`}
        >
          Suggested ({suggested.length})
        </button>
      </div>

      {loading ? (
        <div className="animate-pulse h-48 rounded-2xl bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32]" />
      ) : tab === 'friends' ? (
        filteredFriends.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#C6D4CC] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] p-8 text-center text-sm text-[#6B8279]">
            No friends yet. Explore suggested members to send your first friend request.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFriends.map((f) => (
              <div key={f.uid} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4 flex flex-col justify-between gap-4">
                <button type="button" onClick={() => onViewProfile(f.uid)} className="flex items-center gap-3 text-left cursor-pointer">
                  <Avatar src={f.photoURL} name={f.displayName} size="md" tier={f.membershipTier} />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-[#172B24] dark:text-white truncate">{f.displayName}</p>
                    <p className="text-xs text-[#6B8279] truncate">@{f.username} · {f.state}</p>
                  </div>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStartMessage({ uid: f.uid, displayName: f.displayName, photoURL: f.photoURL })}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#087443] py-2 text-xs font-medium text-white cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeFriend(f.uid)}
                    className="p-2 rounded-lg border border-[#DCE5DF] dark:border-[#244A3D] text-[#6B8279] hover:text-red-600 cursor-pointer"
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
            <h3 className="font-display text-sm font-semibold text-[#172B24] dark:text-white mb-3">Incoming requests</h3>
            {incoming.length === 0 ? (
              <p className="text-xs text-[#6B8279]">No pending incoming requests.</p>
            ) : (
              <div className="space-y-3">
                {incoming.map((req) => (
                  <div key={req.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4">
                    <button type="button" onClick={() => onViewProfile(req.fromUid)} className="flex items-center gap-3 text-left min-w-0 cursor-pointer">
                      <Avatar src={req.fromPhoto} name={req.fromName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#172B24] dark:text-white truncate">{req.fromName}</p>
                        <p className="text-xs text-[#6B8279] truncate">@{req.fromUsername}</p>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void acceptRequest(req)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#087443] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void rejectRequest(req)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DF] dark:border-[#244A3D] px-3 py-1.5 text-xs text-[#4A6158] dark:text-[#A3BEB3] cursor-pointer"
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
            <h3 className="font-display text-sm font-semibold text-[#172B24] dark:text-white mb-3">Sent requests</h3>
            {outgoing.length === 0 ? (
              <p className="text-xs text-[#6B8279]">No pending sent requests.</p>
            ) : (
              <div className="space-y-2.5">
                {outgoing.map((req) => (
                  <div key={req.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-3.5">
                    <span className="text-xs text-[#4A6158] dark:text-[#A3BEB3]">Pending request · ID {req.toUid.slice(0, 8)}</span>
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
          <div className="rounded-2xl border border-dashed border-[#C6D4CC] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] p-8 text-center text-sm text-[#6B8279]">
            No additional suggestions right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSuggested.map((u) => (
              <div key={u.uid} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4 flex flex-col justify-between gap-3">
                <button type="button" onClick={() => onViewProfile(u.uid)} className="flex items-center gap-3 text-left cursor-pointer">
                  <Avatar src={u.photoURL} name={u.displayName} size="md" tier={u.membershipTier} />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-[#172B24] dark:text-white truncate">{u.displayName}</p>
                    <p className="text-xs text-[#6B8279] truncate">@{u.username} · {u.state}</p>
                  </div>
                </button>
                {u.sharedCount > 0 && (
                  <p className="text-[11px] text-[#087443] dark:text-[#D4AF37]">
                    {u.sharedCount} shared interest{u.sharedCount === 1 ? '' : 's'}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void sendRequest(u)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#087443] py-2 text-xs font-medium text-white hover:bg-[#065C35] cursor-pointer"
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
