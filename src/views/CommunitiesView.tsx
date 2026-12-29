import React, { useEffect, useState } from 'react';
import { ArrowLeft, Flag, Lock, Plus, Send, Users, X } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, formatFriendlyFirebaseError } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { COMMUNITY_CATEGORIES, COMMUNITY_IMAGES, formatRelativeTime } from '../lib/constants';
import type { CommunityGroup, GroupMember, GroupMessage, GroupPost } from '../types';
import { ReportModal } from '../components/ReportModal';

export const CommunitiesView: React.FC = () => {
  const { user, profile } = useAuth();
  const [groups, setGroups] = useState<CommunityGroup[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [selectedGroup, setSelectedGroup] = useState<CommunityGroup | null>(null);
  const [groupTab, setGroupTab] = useState<'posts' | 'chat' | 'members'>('posts');

  const [myMembership, setMyMembership] = useState<GroupMember | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [groupPosts, setGroupPosts] = useState<GroupPost[]>([]);
  const [groupMessages, setGroupMessages] = useState<GroupMessage[]>([]);
  const [newPost, setNewPost] = useState('');
  const [newChat, setNewChat] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'Football',
    description: '',
    privacy: 'public' as 'public' | 'private',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reportTarget, setReportTarget] = useState<CommunityGroup | null>(null);

  const loadGroups = async () => {
    setLoading(true);
    try {
      const q =
        categoryFilter !== 'All'
          ? query(collection(db, 'groups'), where('category', '==', categoryFilter), limit(40))
          : query(collection(db, 'groups'), limit(40));
      const snap = await getDocs(q);
      setGroups(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityGroup, 'id'>) })));
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryFilter]);

  useEffect(() => {
    if (!selectedGroup || !user) return;
    getDoc(doc(db, 'groups', selectedGroup.id, 'members', user.uid))
      .then((snap) => setMyMembership(snap.exists() ? (snap.data() as GroupMember) : null))
      .catch(() => setMyMembership(null));

    getDocs(query(collection(db, 'groups', selectedGroup.id, 'members'), limit(50)))
      .then((snap) => setMembers(snap.docs.map((d) => d.data() as GroupMember)))
      .catch(() => {});

    getDocs(query(collection(db, 'groups', selectedGroup.id, 'posts'), where('groupId', '==', selectedGroup.id), orderBy('createdAt', 'desc'), limit(30)))
      .then((snap) => setGroupPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroupPost, 'id'>) }))))
      .catch(() => {});

    const unsubChat = onSnapshot(
      query(collection(db, 'groups', selectedGroup.id, 'messages'), where('groupId', '==', selectedGroup.id), orderBy('createdAt', 'asc'), limit(60)),
      (snap) => setGroupMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroupMessage, 'id'>) }))),
      () => {}
    );
    return unsubChat;
  }, [selectedGroup, user]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setError('');
    try {
      const coverUrl = COMMUNITY_IMAGES[form.category] || '';
      const ref = await addDoc(collection(db, 'groups'), {
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim(),
        coverUrl,
        privacy: form.privacy,
        creatorId: user.uid,
        creatorName: profile.displayName,
        adminIds: [user.uid],
        membersCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'groups', ref.id, 'members', user.uid), {
        uid: user.uid,
        displayName: profile.displayName,
        username: profile.username,
        photoURL: profile.photoURL || '',
        role: 'admin',
        status: 'approved',
        joinedAt: serverTimestamp(),
      });
      setShowCreate(false);
      setForm({ name: '', category: 'Football', description: '', privacy: 'public' });
      void loadGroups();
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleJoinGroup = async (group: CommunityGroup) => {
    if (!user || !profile) return;
    try {
      const status = group.privacy === 'private' ? 'pending' : 'approved';
      await setDoc(doc(db, 'groups', group.id, 'members', user.uid), {
        uid: user.uid,
        displayName: profile.displayName,
        username: profile.username,
        photoURL: profile.photoURL || '',
        role: 'member',
        status,
        joinedAt: serverTimestamp(),
      });
      if (status === 'approved') {
        await updateDoc(doc(db, 'groups', group.id), { membersCount: increment(1), updatedAt: serverTimestamp() });
      }
      setMyMembership({
        uid: user.uid,
        displayName: profile.displayName,
        username: profile.username,
        photoURL: profile.photoURL || '',
        role: 'member',
        status,
      });
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleApproveMember = async (member: GroupMember) => {
    if (!selectedGroup) return;
    try {
      await updateDoc(doc(db, 'groups', selectedGroup.id, 'members', member.uid), { status: 'approved' });
      await updateDoc(doc(db, 'groups', selectedGroup.id), { membersCount: increment(1), updatedAt: serverTimestamp() });
      setMembers((prev) => prev.map((m) => (m.uid === member.uid ? { ...m, status: 'approved' } : m)));
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleLeaveGroup = async () => {
    if (!selectedGroup || !user) return;
    try {
      await deleteDoc(doc(db, 'groups', selectedGroup.id, 'members', user.uid));
      await updateDoc(doc(db, 'groups', selectedGroup.id), { membersCount: increment(-1), updatedAt: serverTimestamp() });
      setMyMembership(null);
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !user || !profile || !newPost.trim()) return;
    try {
      const ref = await addDoc(collection(db, 'groups', selectedGroup.id, 'posts'), {
        groupId: selectedGroup.id,
        authorId: user.uid,
        authorName: profile.displayName,
        authorPhoto: profile.photoURL || '',
        content: newPost.trim().slice(0, 2000),
        createdAt: serverTimestamp(),
      });
      setGroupPosts((prev) => [
        { id: ref.id, groupId: selectedGroup.id, authorId: user.uid, authorName: profile.displayName, authorPhoto: profile.photoURL || '', content: newPost.trim() },
        ...prev,
      ]);
      setNewPost('');
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleSendGroupChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !user || !profile || !newChat.trim()) return;
    try {
      await addDoc(collection(db, 'groups', selectedGroup.id, 'messages'), {
        groupId: selectedGroup.id,
        senderId: user.uid,
        senderName: profile.displayName,
        text: newChat.trim().slice(0, 1000),
        createdAt: serverTimestamp(),
      });
      setNewChat('');
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  if (selectedGroup) {
    const isGroupAdmin = selectedGroup.adminIds?.includes(user?.uid || '');
    const isApproved = myMembership?.status === 'approved' || isGroupAdmin;
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setSelectedGroup(null)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#087443] dark:text-[#D4AF37] hover:underline cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to communities
        </button>

        <div className="overflow-hidden rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C]">
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#087443] dark:text-[#D4AF37]">
                {selectedGroup.category} · {selectedGroup.privacy === 'private' ? 'Private group' : 'Public group'}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#092B23] dark:text-white">{selectedGroup.name}</h1>
              <p className="mt-1.5 text-sm text-[#4A6158] dark:text-[#A3BEB3]">{selectedGroup.description}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!myMembership ? (
                <button
                  type="button"
                  onClick={() => void handleJoinGroup(selectedGroup)}
                  className="rounded-lg bg-[#087443] px-4 py-2 text-xs font-medium text-white cursor-pointer"
                >
                  {selectedGroup.privacy === 'private' ? 'Request to Join' : 'Join Community'}
                </button>
              ) : myMembership.status === 'pending' ? (
                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">Request pending</span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleLeaveGroup()}
                  className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] px-3.5 py-2 text-xs text-[#4A6158] dark:text-[#A3BEB3] cursor-pointer"
                >
                  Leave
                </button>
              )}
              <button
                type="button"
                onClick={() => setReportTarget(selectedGroup)}
                className="p-2 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] text-[#6B8279] hover:text-red-600 cursor-pointer"
                aria-label="Report community"
              >
                <Flag className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 px-6 pb-4">
            {(['posts', 'chat', 'members'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setGroupTab(t)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                  groupTab === t ? 'bg-[#087443] text-white' : 'bg-[#EEF3F0] dark:bg-[#143329] text-[#4A6158] dark:text-[#A3BEB3]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {!isApproved && selectedGroup.privacy === 'private' ? (
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-8 text-center">
            <Lock className="mx-auto h-6 w-6 text-[#6B8279]" />
            <p className="mt-2 text-sm text-[#4A6158] dark:text-[#A3BEB3]">Join approval is required to view posts and group chat.</p>
          </div>
        ) : groupTab === 'posts' ? (
          <div className="space-y-4">
            {isApproved && (
              <form onSubmit={handleCreatePost} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4 flex gap-3">
                <input
                  type="text"
                  maxLength={2000}
                  value={newPost}
                  onChange={(e) => setNewPost(e.target.value)}
                  placeholder="Share an update with this community..."
                  className="flex-1 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-[#F4F7F5] dark:bg-[#092B23] px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-lg bg-[#087443] px-4 py-2 text-xs font-medium text-white cursor-pointer">
                  Post
                </button>
              </form>
            )}
            {groupPosts.length === 0 ? (
              <p className="text-sm text-[#6B8279] py-4">No group posts yet.</p>
            ) : (
              groupPosts.map((p) => (
                <div key={p.id} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5">
                  <p className="text-xs font-semibold text-[#172B24] dark:text-white">
                    {p.authorName} <span className="font-normal text-[#6B8279]">· {formatRelativeTime(p.createdAt)}</span>
                  </p>
                  <p className="mt-2 text-sm text-[#2B423A] dark:text-[#DCE9E2] whitespace-pre-wrap">{p.content}</p>
                </div>
              ))
            )}
          </div>
        ) : groupTab === 'chat' ? (
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] overflow-hidden">
            <div className="h-80 overflow-y-auto p-4 space-y-2.5 bg-[#F8FAF8] dark:bg-[#081A15]">
              {groupMessages.length === 0 ? (
                <p className="text-xs text-[#6B8279] text-center pt-10">No group chat messages yet.</p>
              ) : (
                groupMessages.map((m) => (
                  <div key={m.id} className="rounded-xl bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32] px-3.5 py-2">
                    <p className="text-[11px] font-semibold text-[#087443] dark:text-[#D4AF37]">
                      {m.senderName} <span className="font-normal text-[#6B8279]">· {formatRelativeTime(m.createdAt)}</span>
                    </p>
                    <p className="mt-0.5 text-sm text-[#172B24] dark:text-white">{m.text}</p>
                  </div>
                ))
              )}
            </div>
            {isApproved && (
              <form onSubmit={handleSendGroupChat} className="flex items-center gap-2 p-3 border-t border-[#EDF2EF] dark:border-[#19332A]">
                <input
                  type="text"
                  maxLength={1000}
                  value={newChat}
                  onChange={(e) => setNewChat(e.target.value)}
                  placeholder="Message the group..."
                  className="flex-1 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-[#F4F7F5] dark:bg-[#092B23] px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-lg bg-[#087443] p-2.5 text-white cursor-pointer">
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] divide-y divide-[#EDF2EF] dark:divide-[#19332A]">
            {members.map((m) => (
              <div key={m.uid} className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-sm font-semibold text-[#172B24] dark:text-white">{m.displayName}</p>
                  <p className="text-xs text-[#6B8279]">@{m.username} · {m.role} · {m.status}</p>
                </div>
                {isGroupAdmin && m.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => void handleApproveMember(m)}
                    className="rounded-lg bg-[#087443] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    Approve
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {reportTarget && (
          <ReportModal
            targetType="group"
            targetId={reportTarget.id}
            targetLabel={reportTarget.name}
            onClose={() => setReportTarget(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#092B23] dark:text-white">Communities & Groups</h1>
          <p className="text-sm text-[#4A6158] dark:text-[#A3BEB3]">Join discussions across 12 Nigerian lifestyle and interest categories.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#087443] px-4 py-2.5 text-xs sm:text-sm font-medium text-white hover:bg-[#065C35] whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Create Community
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCategoryFilter('All')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${categoryFilter === 'All' ? 'bg-[#087443] text-white' : 'bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32] text-[#4A6158] dark:text-[#A3BEB3]'}`}
        >
          All
        </button>
        {COMMUNITY_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategoryFilter(c)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${categoryFilter === c ? 'bg-[#087443] text-white' : 'bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32] text-[#4A6158] dark:text-[#A3BEB3]'}`}
          >
            {c}
          </button>
        ))}
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

      {loading ? (
        <div className="animate-pulse h-48 rounded-2xl bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32]" />
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#C6D4CC] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] p-10 text-center">
          <Users className="mx-auto h-7 w-7 text-[#087443] dark:text-[#D4AF37]" />
          <h3 className="mt-3 font-display text-lg font-semibold text-[#172B24] dark:text-white">No communities in this category yet</h3>
          <p className="mt-1 text-sm text-[#4A6158] dark:text-[#A3BEB3]">Launch the first public or private group for this interest.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGroup(g)}
              className="text-left overflow-hidden rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] hover:border-[#087443] transition-colors cursor-pointer"
            >
              {g.coverUrl && (
                <div className="aspect-[16/9] bg-[#092B23] overflow-hidden">
                  <img src={g.coverUrl} alt={g.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                </div>
              )}
              <div className="p-5">
                <p className="text-xs font-medium text-[#087443] dark:text-[#D4AF37]">
                  {g.category} · {g.privacy}
                </p>
                <h3 className="mt-1 font-display text-base font-semibold text-[#172B24] dark:text-white truncate">{g.name}</h3>
                <p className="mt-1.5 text-xs text-[#4A6158] dark:text-[#A3BEB3] line-clamp-2">{g.description}</p>
                <p className="mt-3 text-xs text-[#6B8279] tabular-nums">{g.membersCount} member{g.membersCount === 1 ? '' : 's'}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form onSubmit={handleCreateGroup} className="w-full max-w-md rounded-2xl border border-[#D8E2DC] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Create a Community</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Community name</label>
              <input required minLength={3} maxLength={80} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm">
                  {COMMUNITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Privacy</label>
                <select value={form.privacy} onChange={(e) => setForm((f) => ({ ...f, privacy: e.target.value as 'public' | 'private' }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm">
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea required rows={3} maxLength={500} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="w-full rounded-lg bg-[#087443] py-2.5 text-sm font-medium text-white cursor-pointer">
              Launch Community
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
