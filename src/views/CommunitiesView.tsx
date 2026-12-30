import React, { useEffect, useState } from 'react';
import { ArrowLeft, Flag, Lock, Plus, Send, Users, X } from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { mapGroup, mapGroupMember, mapGroupMessage, mapGroupPost } from '../lib/supabaseMappers';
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
      let query = supabase.from('groups').select('*').limit(40);
      if (categoryFilter !== 'All') {
        query = query.eq('category', categoryFilter);
      }
      const { data, error: gErr } = await query;
      if (gErr) throw gErr;
      setGroups((data || []).map(mapGroup));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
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
    const gid = selectedGroup.id;

    supabase
      .from('group_members')
      .select('*')
      .eq('group_id', gid)
      .eq('user_id', user.uid)
      .maybeSingle()
      .then(({ data }) => setMyMembership(data ? mapGroupMember(data) : null));

    supabase
      .from('group_members')
      .select('*')
      .eq('group_id', gid)
      .limit(50)
      .then(({ data }) => setMembers((data || []).map(mapGroupMember)));

    supabase
      .from('group_posts')
      .select('*')
      .eq('group_id', gid)
      .order('created_at', { ascending: false })
      .limit(30)
      .then(({ data }) => setGroupPosts((data || []).map(mapGroupPost)));

    const fetchMsgs = () => {
      supabase
        .from('group_messages')
        .select('*')
        .eq('group_id', gid)
        .order('created_at', { ascending: true })
        .limit(60)
        .then(({ data }) => setGroupMessages((data || []).map(mapGroupMessage)));
    };
    fetchMsgs();

    const channel = supabase
      .channel(`gmsg-${gid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_messages', filter: `group_id=eq.${gid}` },
        fetchMsgs
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [selectedGroup, user]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setError('');
    try {
      const coverUrl = COMMUNITY_IMAGES[form.category] || '';
      const { data: created, error: cErr } = await supabase
        .from('groups')
        .insert({
          name: form.name.trim(),
          category: form.category,
          description: form.description.trim(),
          cover_url: coverUrl,
          privacy: form.privacy,
          creator_id: user.uid,
          creator_name: profile.displayName,
          admin_ids: [user.uid],
          members_count: 1,
        })
        .select('*')
        .single();
      if (cErr) throw cErr;

      if (created) {
        await supabase.from('group_members').insert({
          group_id: created.id,
          user_id: user.uid,
          display_name: profile.displayName,
          username: profile.username,
          photo_url: profile.photoURL || '',
          role: 'admin',
          status: 'approved',
        });
      }
      setShowCreate(false);
      setForm({ name: '', category: 'Football', description: '', privacy: 'public' });
      void loadGroups();
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleJoinGroup = async (group: CommunityGroup) => {
    if (!user || !profile) return;
    try {
      const status = group.privacy === 'private' ? 'pending' : 'approved';
      const { error: jErr } = await supabase.from('group_members').upsert({
        group_id: group.id,
        user_id: user.uid,
        display_name: profile.displayName,
        username: profile.username,
        photo_url: profile.photoURL || '',
        role: 'member',
        status,
      });
      if (jErr) throw jErr;

      if (status === 'approved') {
        await supabase
          .from('groups')
          .update({ members_count: group.membersCount + 1, updated_at: new Date().toISOString() })
          .eq('id', group.id);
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
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleApproveMember = async (member: GroupMember) => {
    if (!selectedGroup) return;
    try {
      await supabase
        .from('group_members')
        .update({ status: 'approved' })
        .eq('group_id', selectedGroup.id)
        .eq('user_id', member.uid);
      await supabase
        .from('groups')
        .update({ members_count: selectedGroup.membersCount + 1, updated_at: new Date().toISOString() })
        .eq('id', selectedGroup.id);
      setMembers((prev) => prev.map((m) => (m.uid === member.uid ? { ...m, status: 'approved' } : m)));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleLeaveGroup = async () => {
    if (!selectedGroup || !user) return;
    try {
      await supabase
        .from('group_members')
        .delete()
        .eq('group_id', selectedGroup.id)
        .eq('user_id', user.uid);
      await supabase
        .from('groups')
        .update({ members_count: Math.max(0, selectedGroup.membersCount - 1), updated_at: new Date().toISOString() })
        .eq('id', selectedGroup.id);
      setMyMembership(null);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !user || !profile || !newPost.trim()) return;
    try {
      const { data, error: pErr } = await supabase
        .from('group_posts')
        .insert({
          group_id: selectedGroup.id,
          author_id: user.uid,
          author_name: profile.displayName,
          author_photo: profile.photoURL || '',
          content: newPost.trim().slice(0, 1500),
        })
        .select('*')
        .single();
      if (pErr) throw pErr;
      if (data) setGroupPosts((prev) => [mapGroupPost(data), ...prev]);
      setNewPost('');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleSendGroupChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !user || !profile || !newChat.trim()) return;
    try {
      const { error: mErr } = await supabase.from('group_messages').insert({
        group_id: selectedGroup.id,
        sender_id: user.uid,
        sender_name: profile.displayName,
        text: newChat.trim().slice(0, 1000),
      });
      if (mErr) throw mErr;
      setNewChat('');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#581C87] dark:text-[#D4AF37] hover:underline cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to communities
        </button>

        <div className="overflow-hidden rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522]">
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#581C87] dark:text-[#D4AF37]">
                {selectedGroup.category} · {selectedGroup.privacy === 'private' ? 'Private group' : 'Public group'}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#2E1049] dark:text-white">{selectedGroup.name}</h1>
              <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#B8A9C6]">{selectedGroup.description}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!myMembership ? (
                <button
                  type="button"
                  onClick={() => void handleJoinGroup(selectedGroup)}
                  className="rounded-lg bg-[#581C87] px-4 py-2 text-xs font-medium text-white cursor-pointer"
                >
                  {selectedGroup.privacy === 'private' ? 'Request to Join' : 'Join Community'}
                </button>
              ) : myMembership.status === 'pending' ? (
                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">Request pending</span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleLeaveGroup()}
                  className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3.5 py-2 text-xs text-[#52525B] dark:text-[#B8A9C6] cursor-pointer"
                >
                  Leave
                </button>
              )}
              <button
                type="button"
                onClick={() => setReportTarget(selectedGroup)}
                className="p-2 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] text-[#71717A] hover:text-red-600 cursor-pointer"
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
                  groupTab === t ? 'bg-[#581C87] text-white' : 'bg-[#F3ECF8] dark:bg-[#2A1F36] text-[#52525B] dark:text-[#B8A9C6]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {!isApproved && selectedGroup.privacy === 'private' ? (
          <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-8 text-center">
            <Lock className="mx-auto h-6 w-6 text-[#71717A]" />
            <p className="mt-2 text-sm text-[#52525B] dark:text-[#B8A9C6]">Join approval is required to view posts and group chat.</p>
          </div>
        ) : groupTab === 'posts' ? (
          <div className="space-y-4">
            {isApproved && (
              <form onSubmit={handleCreatePost} className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4 flex gap-3">
                <input
                  type="text"
                  maxLength={1500}
                  value={newPost}
                  onChange={(e) => setNewPost(e.target.value)}
                  placeholder="Share an update with this community..."
                  className="flex-1 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#2E1049] px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-lg bg-[#581C87] px-4 py-2 text-xs font-medium text-white cursor-pointer">
                  Post
                </button>
              </form>
            )}
            {groupPosts.length === 0 ? (
              <p className="text-sm text-[#71717A] py-4">No group posts yet.</p>
            ) : (
              groupPosts.map((p) => (
                <div key={p.id} className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5">
                  <p className="text-xs font-semibold text-[#18181B] dark:text-white">
                    {p.authorName} <span className="font-normal text-[#71717A]">· {formatRelativeTime(p.createdAt)}</span>
                  </p>
                  <p className="mt-2 text-sm text-[#3F3F46] dark:text-[#E8DFEE] whitespace-pre-wrap">{p.content}</p>
                </div>
              ))
            )}
          </div>
        ) : groupTab === 'chat' ? (
          <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] overflow-hidden">
            <div className="h-80 overflow-y-auto p-4 space-y-2.5 bg-[#FDF2F8] dark:bg-[#110D16]">
              {groupMessages.length === 0 ? (
                <p className="text-xs text-[#71717A] text-center pt-10">No group chat messages yet.</p>
              ) : (
                groupMessages.map((m) => (
                  <div key={m.id} className="rounded-xl bg-white dark:bg-[#1B1522] border border-[#E8DFEE] dark:border-[#32243F] px-3.5 py-2">
                    <p className="text-[11px] font-semibold text-[#581C87] dark:text-[#D4AF37]">
                      {m.senderName} <span className="font-normal text-[#71717A]">· {formatRelativeTime(m.createdAt)}</span>
                    </p>
                    <p className="mt-0.5 text-sm text-[#18181B] dark:text-white">{m.text}</p>
                  </div>
                ))
              )}
            </div>
            {isApproved && (
              <form onSubmit={handleSendGroupChat} className="flex items-center gap-2 p-3 border-t border-[#F2EBF6] dark:border-[#2A1F36]">
                <input
                  type="text"
                  maxLength={1000}
                  value={newChat}
                  onChange={(e) => setNewChat(e.target.value)}
                  placeholder="Message the group..."
                  className="flex-1 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#2E1049] px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-lg bg-[#581C87] p-2.5 text-white cursor-pointer">
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] divide-y divide-[#F2EBF6] dark:divide-[#2A1F36]">
            {members.map((m) => (
              <div key={m.uid} className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-sm font-semibold text-[#18181B] dark:text-white">{m.displayName}</p>
                  <p className="text-xs text-[#71717A]">@{m.username} · {m.role} · {m.status}</p>
                </div>
                {isGroupAdmin && m.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => void handleApproveMember(m)}
                    className="rounded-lg bg-[#581C87] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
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
          <h1 className="font-display text-2xl font-bold text-[#2E1049] dark:text-white">Communities & Groups</h1>
          <p className="text-sm text-[#52525B] dark:text-[#B8A9C6]">Join discussions across 12 Nigerian lifestyle and interest categories.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#581C87] px-4 py-2.5 text-xs sm:text-sm font-medium text-white hover:bg-[#4C1D95] whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Create Community
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCategoryFilter('All')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${categoryFilter === 'All' ? 'bg-[#581C87] text-white' : 'bg-white dark:bg-[#1B1522] border border-[#E8DFEE] dark:border-[#32243F] text-[#52525B] dark:text-[#B8A9C6]'}`}
        >
          All
        </button>
        {COMMUNITY_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategoryFilter(c)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${categoryFilter === c ? 'bg-[#581C87] text-white' : 'bg-white dark:bg-[#1B1522] border border-[#E8DFEE] dark:border-[#32243F] text-[#52525B] dark:text-[#B8A9C6]'}`}
          >
            {c}
          </button>
        ))}
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

      {loading ? (
        <div className="animate-pulse h-48 rounded-2xl bg-white dark:bg-[#1B1522] border border-[#E8DFEE] dark:border-[#32243F]" />
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] p-10 text-center">
          <Users className="mx-auto h-7 w-7 text-[#581C87] dark:text-[#D4AF37]" />
          <h3 className="mt-3 font-display text-lg font-semibold text-[#18181B] dark:text-white">No communities in this category yet</h3>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#B8A9C6]">Launch the first public or private group for this interest.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGroup(g)}
              className="text-left overflow-hidden rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] hover:border-[#581C87] transition-colors cursor-pointer"
            >
              {g.coverUrl && (
                <div className="aspect-[16/9] bg-[#2E1049] overflow-hidden">
                  <img src={g.coverUrl} alt={g.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                </div>
              )}
              <div className="p-5">
                <p className="text-xs font-medium text-[#581C87] dark:text-[#D4AF37]">
                  {g.category} · {g.privacy}
                </p>
                <h3 className="mt-1 font-display text-base font-semibold text-[#18181B] dark:text-white truncate">{g.name}</h3>
                <p className="mt-1.5 text-xs text-[#52525B] dark:text-[#B8A9C6] line-clamp-2">{g.description}</p>
                <p className="mt-3 text-xs text-[#71717A] tabular-nums">{g.membersCount} member{g.membersCount === 1 ? '' : 's'}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form onSubmit={handleCreateGroup} className="w-full max-w-md rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Create a Community</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Community name</label>
              <input required minLength={3} maxLength={80} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm">
                  {COMMUNITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Privacy</label>
                <select value={form.privacy} onChange={(e) => setForm((f) => ({ ...f, privacy: e.target.value as 'public' | 'private' }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm">
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea required rows={3} maxLength={500} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="w-full rounded-lg bg-[#581C87] py-2.5 text-sm font-medium text-white cursor-pointer">
              Launch Community
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
