import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Camera,
  Flag,
  Gift,
  Lock,
  MapPin,
  MessageSquare,
  Pencil,
  UserPlus,
  X,
} from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { mapPost, mapProfile } from '../lib/supabaseMappers';
import { useAuth } from '../contexts/AuthContext';
import {
  formatNgn,
  formatRelativeTime,
  INTEREST_OPTIONS,
  NIGERIAN_STATES,
  pairId,
  RELATIONSHIP_INTENTS,
  safeUrl,
  VIRTUAL_GIFTS,
} from '../lib/constants';
import { uploadImageAsset } from '../lib/storageUpload';
import type { Post, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { ReportModal } from '../components/ReportModal';

interface ProfileViewProps {
  targetUid?: string | null;
  onStartMessage: (target: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'>) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ targetUid, onStartMessage }) => {
  const { user, profile: myProfile, refreshProfile } = useAuth();
  const viewingUid = targetUid || user?.uid || '';
  const isOwn = Boolean(user && viewingUid === user.uid);

  const [viewedProfile, setViewedProfile] = useState<UserProfile | null>(null);
  const [liveCounts, setLiveCounts] = useState<{ friends: number; followers: number; following: number }>({
    friends: 0,
    followers: 0,
    following: 0,
  });
  const [posts, setPosts] = useState<Post[]>([]);
  const [savedPosts, setSavedPosts] = useState<Post[]>([]);
  const [activeTab, setActiveTab] = useState<'posts' | 'saved'>('posts');
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [friendStatus, setFriendStatus] = useState<'none' | 'pending' | 'friends'>('none');
  const [isBlocked, setIsBlocked] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    displayName: '',
    bio: '',
    state: 'Lagos',
    city: '',
    relationshipIntent: '' as UserProfile['relationshipIntent'],
    interests: [] as string[],
    isPrivate: false,
    showOnline: true,
    showProfileViews: true,
  });
  const [saving, setSaving] = useState(false);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [giftNote, setGiftNote] = useState('');
  const [showReport, setShowReport] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!viewingUid) return;
    let active = true;

    const load = async () => {
      setLoading(true);
      setError('');
      try {
        let loadedProfile: UserProfile | null = null;
        if (isOwn && myProfile) {
          loadedProfile = myProfile;
          if (active) setViewedProfile(myProfile);
        } else {
          const { data: profRow, error: profErr } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', viewingUid)
            .maybeSingle();
          if (profErr) throw profErr;
          loadedProfile = profRow ? mapProfile(profRow) : null;
          if (active) setViewedProfile(loadedProfile);
        }

        const [pRes, followersRes, followingRes, friendsRes] = await Promise.all([
          supabase
            .from('posts')
            .select('*')
            .eq('author_id', viewingUid)
            .order('created_at', { ascending: false })
            .limit(20),
          supabase
            .from('follows')
            .select('follower_id', { count: 'exact', head: true })
            .eq('following_id', viewingUid),
          supabase
            .from('follows')
            .select('following_id', { count: 'exact', head: true })
            .eq('follower_id', viewingUid),
          isOwn || user
            ? supabase
                .from('friends')
                .select('user_id', { count: 'exact', head: true })
                .or(`user_id.eq.${viewingUid},friend_id.eq.${viewingUid}`)
            : Promise.resolve({ count: null }),
        ]);

        if (!active) return;
        setPosts((pRes.data || []).map(mapPost));
        setLiveCounts({
          friends: friendsRes.count ?? loadedProfile?.friendsCount ?? 0,
          followers: followersRes.count ?? loadedProfile?.followersCount ?? 0,
          following: followingRes.count ?? loadedProfile?.followingCount ?? 0,
        });

        if (isOwn && user) {
          const { data: savedRows } = await supabase
            .from('saved_posts')
            .select('post_id')
            .eq('user_id', user.uid)
            .order('created_at', { ascending: false })
            .limit(20);
          const ids = (savedRows || []).map((r) => r.post_id).filter(Boolean);
          if (ids.length > 0) {
            const { data: postRows } = await supabase
              .from('posts')
              .select('*')
              .in('id', ids);
            if (active) setSavedPosts((postRows || []).map(mapPost));
          } else if (active) {
            setSavedPosts([]);
          }
        }

        if (!isOwn && user) {
          const [a, b] = [user.uid, viewingUid].sort();
          const [followRes, friendRes, reqRes, blockRes] = await Promise.all([
            supabase
              .from('follows')
              .select('follower_id')
              .eq('follower_id', user.uid)
              .eq('following_id', viewingUid)
              .maybeSingle(),
            supabase
              .from('friends')
              .select('user_id')
              .eq('user_id', a)
              .eq('friend_id', b)
              .maybeSingle(),
            supabase
              .from('friend_requests')
              .select('status')
              .eq('id', pairId(user.uid, viewingUid))
              .maybeSingle(),
            supabase
              .from('blocks')
              .select('blocker_id')
              .eq('blocker_id', user.uid)
              .eq('blocked_id', viewingUid)
              .maybeSingle(),
          ]);
          if (!active) return;
          setIsFollowing(Boolean(followRes.data));
          if (friendRes.data) {
            setFriendStatus('friends');
          } else {
            setFriendStatus(reqRes.data?.status === 'pending' ? 'pending' : 'none');
          }
          setIsBlocked(Boolean(blockRes.data));
        }
      } catch (err) {
        if (active) setError(formatFriendlySupabaseError(err));
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => { active = false; };
  }, [viewingUid, isOwn, myProfile, user]);

  const openEdit = () => {
    if (!viewedProfile) return;
    setEditForm({
      displayName: viewedProfile.displayName,
      bio: viewedProfile.bio || '',
      state: viewedProfile.state || 'Lagos',
      city: viewedProfile.city || '',
      relationshipIntent: viewedProfile.relationshipIntent || '',
      interests: viewedProfile.interests || [],
      isPrivate: Boolean(viewedProfile.isPrivate),
      showOnline: viewedProfile.showOnline !== false,
      showProfileViews: viewedProfile.showProfileViews !== false,
    });
    setEditing(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setError('');
    try {
      const { error: updErr } = await supabase
        .from('profiles')
        .update({
          display_name: editForm.displayName.trim().slice(0, 60),
          bio: editForm.bio.trim().slice(0, 280),
          state: editForm.state,
          city: editForm.city.trim().slice(0, 60),
          relationship_intent: editForm.relationshipIntent || '',
          interests: editForm.interests.slice(0, 10),
          is_private: editForm.isPrivate,
          show_online: editForm.showOnline,
          show_profile_views: editForm.showProfileViews,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.uid);
      if (updErr) throw updErr;
      await refreshProfile();
      setEditing(false);
      setMessage('Profile updated.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImage = async (file: File, field: 'photoURL' | 'coverURL') => {
    if (!user) return;
    setError('');
    try {
      const maxWidth = field === 'coverURL' ? 1200 : 480;
      const url = await uploadImageAsset(file, `${user.uid}/${field}_${Date.now()}.jpg`, maxWidth, 'avatars');
      const column = field === 'photoURL' ? 'photo_url' : 'cover_url';
      const { error: updErr } = await supabase
        .from('profiles')
        .update({ [column]: url, updated_at: new Date().toISOString() })
        .eq('id', user.uid);
      if (updErr) throw updErr;
      await refreshProfile();
      setMessage(field === 'photoURL' ? 'Profile photo updated.' : 'Cover image updated.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleToggleFollow = async () => {
    if (!user || !myProfile || !viewedProfile) return;
    try {
      if (isFollowing) {
        const { error: delErr } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', user.uid)
          .eq('following_id', viewingUid);
        if (delErr) throw delErr;
        setIsFollowing(false);
        setLiveCounts((prev) => ({ ...prev, followers: Math.max(0, prev.followers - 1) }));
      } else {
        const { error: insErr } = await supabase
          .from('follows')
          .upsert({ follower_id: user.uid, following_id: viewingUid });
        if (insErr) throw insErr;
        setIsFollowing(true);
        setLiveCounts((prev) => ({ ...prev, followers: prev.followers + 1 }));
        void supabase.from('notifications').insert({
          user_id: viewingUid,
          type: 'follow',
          from_uid: user.uid,
          from_name: myProfile.displayName,
          from_photo: myProfile.photoURL || '',
          title: `${myProfile.displayName} started following you`,
          body: '',
          target_id: user.uid,
          target_tab: 'profile',
          read: false,
        });
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleFriendRequest = async () => {
    if (!user || !myProfile || !viewedProfile || friendStatus !== 'none') return;
    try {
      const { error: reqErr } = await supabase.from('friend_requests').upsert({
        id: pairId(user.uid, viewingUid),
        from_uid: user.uid,
        to_uid: viewingUid,
        from_name: myProfile.displayName,
        from_username: myProfile.username,
        from_photo: myProfile.photoURL || '',
        status: 'pending',
        updated_at: new Date().toISOString(),
      });
      if (reqErr) throw reqErr;
      setFriendStatus('pending');
      setMessage('Friend request sent.');
      void supabase.from('notifications').insert({
        user_id: viewingUid,
        type: 'friend_request',
        from_uid: user.uid,
        from_name: myProfile.displayName,
        from_photo: myProfile.photoURL || '',
        title: `${myProfile.displayName} sent you a friend request`,
        body: '',
        target_id: user.uid,
        target_tab: 'friends',
        read: false,
      });
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleToggleBlock = async () => {
    if (!user) return;
    try {
      if (isBlocked) {
        const { error: delErr } = await supabase
          .from('blocks')
          .delete()
          .eq('blocker_id', user.uid)
          .eq('blocked_id', viewingUid);
        if (delErr) throw delErr;
        setIsBlocked(false);
        setMessage('User unblocked.');
      } else {
        const { error: insErr } = await supabase
          .from('blocks')
          .upsert({ blocker_id: user.uid, blocked_id: viewingUid });
        if (insErr) throw insErr;
        setIsBlocked(true);
        setMessage('User blocked.');
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleSendGift = async (gift: (typeof VIRTUAL_GIFTS)[number]) => {
    if (!user || !myProfile || !viewedProfile) return;
    try {
      const { error: giftErr } = await supabase.from('virtual_gifts').insert({
        to_uid: viewedProfile.uid,
        from_uid: user.uid,
        from_name: myProfile.displayName,
        gift_id: gift.id,
        gift_label: gift.label,
        price_ngn: gift.priceNgn,
        note: giftNote.trim().slice(0, 160),
      });
      if (giftErr) throw giftErr;

      void supabase.from('notifications').insert({
        user_id: viewedProfile.uid,
        type: 'gift',
        from_uid: user.uid,
        from_name: myProfile.displayName,
        from_photo: myProfile.photoURL || '',
        title: `${myProfile.displayName} sent you a ${gift.label}`,
        body: giftNote.trim() || 'Non-cash virtual appreciation gift.',
        target_id: user.uid,
        target_tab: 'profile',
        read: false,
      });
      setShowGiftModal(false);
      setGiftNote('');
      setMessage(`Gift request logged (${gift.label} · ${formatNgn(gift.priceNgn)} non-cash token).`);
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  if (loading) {
    return <div className="animate-pulse h-72 rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522]" />;
  }

  if (!viewedProfile) {
    return (
      <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-10 text-center">
        <Lock className="mx-auto h-7 w-7 text-[#71717A]" />
        <h2 className="mt-3 font-display text-lg font-semibold text-[#18181B] dark:text-white">Profile unavailable</h2>
        <p className="mt-1 text-sm text-[#52525B] dark:text-[#B8A9C6]">This account may be private or no longer exists.</p>
      </div>
    );
  }

  const displayedPosts = activeTab === 'posts' ? posts : savedPosts;

  return (
    <div className="space-y-6">
      {message && <div className="rounded-lg bg-[#581C87] px-4 py-2.5 text-xs font-medium text-white">{message}</div>}
      {error && <div className="rounded-lg bg-red-600/10 border border-red-200 dark:border-red-900 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      {/* Profile Header Card */}
      <div className="overflow-hidden rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522]">
        <div className="relative h-44 sm:h-56 bg-[#2E1049]">
          {safeUrl(viewedProfile.coverURL) ? (
            <img src={safeUrl(viewedProfile.coverURL)} alt="Cover" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#2E1049] via-[#581C87] to-[#831843]" />
          )}
          {isOwn && (
            <>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadImage(file, 'coverURL');
                }}
              />
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-white hover:bg-black/75 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                Change cover
              </button>
            </>
          )}
        </div>

        <div className="px-5 sm:px-7 pb-6">
          <div className="relative -mt-12 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="relative w-fit">
              <Avatar src={viewedProfile.photoURL} name={viewedProfile.displayName} size="xl" tier={viewedProfile.membershipTier} className="border-4 border-white dark:border-[#1B1522]" />
              {isOwn && (
                <>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUploadImage(file, 'photoURL');
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    aria-label="Change profile picture"
                    className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-[#581C87] text-white border-2 border-white dark:border-[#1B1522] cursor-pointer"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isOwn ? (
                <button
                  type="button"
                  onClick={openEdit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#581C87] px-4 py-2 text-xs font-medium text-white hover:bg-[#4C1D95] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Profile
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleFriendRequest()}
                    disabled={friendStatus !== 'none'}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#581C87] px-3.5 py-2 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {friendStatus === 'friends' ? 'Friends' : friendStatus === 'pending' ? 'Requested' : 'Add Friend'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleFollow()}
                    className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3.5 py-2 text-xs font-medium text-[#18181B] dark:text-white cursor-pointer"
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartMessage({ uid: viewedProfile.uid, displayName: viewedProfile.displayName, photoURL: viewedProfile.photoURL })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3.5 py-2 text-xs font-medium text-[#18181B] dark:text-white cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGiftModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/50 px-3 py-2 text-xs font-medium text-[#9A7A16] dark:text-[#D4AF37] cursor-pointer"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    Gift
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleBlock()}
                    className="p-2 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] text-[#71717A] hover:text-red-600 cursor-pointer"
                    aria-label={isBlocked ? 'Unblock user' : 'Block user'}
                  >
                    <Ban className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowReport(true)}
                    className="p-2 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] text-[#71717A] hover:text-red-600 cursor-pointer"
                    aria-label="Report profile"
                  >
                    <Flag className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-4">
            <h1 className="flex flex-wrap items-center gap-2 font-display text-2xl font-bold text-[#2E1049] dark:text-white">
              <span>{viewedProfile.displayName}</span>
              {viewedProfile.verified && <BadgeCheck className="h-5 w-5 text-[#581C87] dark:text-[#D4AF37]" />}
              {viewedProfile.membershipTier !== 'free' && (
                <span className="text-xs font-medium text-[#D4AF37] uppercase">{viewedProfile.membershipTier}</span>
              )}
              {viewedProfile.isPrivate && <Lock className="h-4 w-4 text-[#71717A]" />}
            </h1>
            <p className="mt-0.5 text-sm text-[#71717A]">
              @{viewedProfile.username} · <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{viewedProfile.state}{viewedProfile.city ? `, ${viewedProfile.city}` : ''}</span>
            </p>
            {viewedProfile.relationshipIntent && (
              <p className="mt-2 text-xs font-semibold text-[#DB2777] dark:text-[#F9A8D4]">
                Looking for: {viewedProfile.relationshipIntent}
              </p>
            )}
            {viewedProfile.bio && (
              <p className="mt-3 max-w-2xl text-sm text-[#18181B] dark:text-[#E8DFEE] leading-relaxed">
                {viewedProfile.bio}
              </p>
            )}
            {viewedProfile.interests && viewedProfile.interests.length > 0 && (
              <p className="mt-3 text-xs text-[#52525B] dark:text-[#B8A9C6]">
                {viewedProfile.interests.join(' · ')}
              </p>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-6 border-t border-[#F2EBF6] dark:border-[#2A1F36] pt-4 text-sm tabular-nums">
            <div><strong className="font-semibold text-[#2E1049] dark:text-white">{liveCounts.friends}</strong> <span className="text-[#71717A] text-xs">Friends</span></div>
            <div><strong className="font-semibold text-[#2E1049] dark:text-white">{liveCounts.followers}</strong> <span className="text-[#71717A] text-xs">Followers</span></div>
            <div><strong className="font-semibold text-[#2E1049] dark:text-white">{liveCounts.following}</strong> <span className="text-[#71717A] text-xs">Following</span></div>
            {(isOwn || viewedProfile.showProfileViews !== false) && (
              <div><strong className="font-semibold text-[#2E1049] dark:text-white">{viewedProfile.profileViewsCount || 0}</strong> <span className="text-[#71717A] text-xs">Profile views</span></div>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 rounded-lg bg-[#F3ECF8] dark:bg-[#1B1522] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className={`rounded-md px-4 py-1.5 text-xs font-medium cursor-pointer ${
            activeTab === 'posts' ? 'bg-white dark:bg-[#581C87] text-[#2E1049] dark:text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'
          }`}
        >
          Posts ({posts.length})
        </button>
        {isOwn && (
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className={`rounded-md px-4 py-1.5 text-xs font-medium cursor-pointer ${
              activeTab === 'saved' ? 'bg-white dark:bg-[#581C87] text-[#2E1049] dark:text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'
            }`}
          >
            Saved ({savedPosts.length})
          </button>
        )}
      </div>

      {/* Posts list */}
      {displayedPosts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] p-8 text-center text-sm text-[#71717A]">
          {activeTab === 'posts' ? 'No posts published yet.' : 'No saved posts yet.'}
        </div>
      ) : (
        <div className="space-y-4">
          {displayedPosts.map((post) => (
            <article key={post.id} className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5">
              <p className="text-xs text-[#71717A]">{post.category} · {formatRelativeTime(post.createdAt)}</p>
              <p className="mt-2 text-sm text-[#18181B] dark:text-[#E8DFEE] whitespace-pre-wrap">{post.content}</p>
              {safeUrl(post.mediaUrl) && post.mediaType === 'image' && (
                <img src={safeUrl(post.mediaUrl)} alt="Post media" referrerPolicy="no-referrer" className="mt-3 max-h-80 w-full rounded-xl object-cover" />
              )}
              <p className="mt-3 text-xs text-[#71717A] tabular-nums">{post.likesCount} likes · {post.commentsCount} comments</p>
            </article>
          ))}
        </div>
      )}

      {/* Edit Profile Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form onSubmit={handleSaveProfile} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#18181B] dark:text-white">Edit Profile</h3>
              <button type="button" onClick={() => setEditing(false)} className="p-1 text-[#71717A] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Display name</label>
              <input
                type="text"
                required
                maxLength={60}
                value={editForm.displayName}
                onChange={(e) => setEditForm((f) => ({ ...f, displayName: e.target.value }))}
                className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Bio</label>
              <textarea
                rows={3}
                maxLength={280}
                value={editForm.bio}
                onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))}
                className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">State</label>
                <select
                  value={editForm.state}
                  onChange={(e) => setEditForm((f) => ({ ...f, state: e.target.value }))}
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm"
                >
                  {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">City</label>
                <input
                  type="text"
                  maxLength={60}
                  value={editForm.city}
                  onChange={(e) => setEditForm((f) => ({ ...f, city: e.target.value }))}
                  className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#110D16] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Looking for</label>
              <select
                value={editForm.relationshipIntent || ''}
                onChange={(e) => setEditForm((f) => ({ ...f, relationshipIntent: e.target.value as UserProfile['relationshipIntent'] }))}
                className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#110D16] px-3 py-2 text-sm"
              >
                <option value="">Not specified</option>
                {RELATIONSHIP_INTENTS.map((goal) => (
                  <option key={goal} value={goal}>{goal}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5">Interests ({editForm.interests.length}/10)</label>
              <div className="flex flex-wrap gap-1.5">
                {INTEREST_OPTIONS.map((i) => {
                  const active = editForm.interests.includes(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setEditForm((f) => ({
                        ...f,
                        interests: active ? f.interests.filter((x) => x !== i) : f.interests.length < 10 ? [...f.interests, i] : f.interests,
                      }))}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        active ? 'bg-[#581C87] text-white' : 'bg-[#F3ECF8] dark:bg-[#2A1F36] text-[#3F3F46] dark:text-[#D5C9E0]'
                      }`}
                    >
                      {i}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-2 border-t border-[#F2EBF6] dark:border-[#2A1F36] pt-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editForm.isPrivate} onChange={(e) => setEditForm((f) => ({ ...f, isPrivate: e.target.checked }))} />
                <span>Private account (hide from public discovery)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editForm.showOnline} onChange={(e) => setEditForm((f) => ({ ...f, showOnline: e.target.checked }))} />
                <span>Show online status to connections</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editForm.showProfileViews} onChange={(e) => setEditForm((f) => ({ ...f, showProfileViews: e.target.checked }))} />
                <span>Allow profile views counter</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 text-xs font-medium text-[#71717A] cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#581C87] px-5 py-2 text-xs font-medium text-white cursor-pointer">
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Virtual Gift Modal */}
      {showGiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#18181B] dark:text-white">
                Send a virtual gift to {viewedProfile.displayName}
              </h3>
              <button type="button" onClick={() => setShowGiftModal(false)} className="p-1 text-[#71717A] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <p className="mt-1.5 text-xs text-[#71717A]">
              Virtual gifts are non-cash appreciation tokens only and cannot be redeemed or withdrawn as money.
            </p>
            <input
              type="text"
              maxLength={160}
              value={giftNote}
              onChange={(e) => setGiftNote(e.target.value)}
              placeholder="Optional short note..."
              className="mt-4 w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-xs"
            />
            <div className="mt-4 space-y-2.5">
              {VIRTUAL_GIFTS.map((gift) => (
                <button
                  key={gift.id}
                  type="button"
                  onClick={() => void handleSendGift(gift)}
                  className="w-full flex items-center justify-between rounded-xl border border-[#E8DFEE] dark:border-[#32243F] p-3.5 text-left hover:border-[#D4AF37] transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#18181B] dark:text-white">{gift.label}</p>
                    <p className="text-xs text-[#71717A]">{gift.description}</p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#581C87] dark:text-[#D4AF37] tabular-nums shrink-0 ml-3">
                    {formatNgn(gift.priceNgn)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showReport && (
        <ReportModal
          targetType="user"
          targetId={viewedProfile.uid}
          targetLabel={`@${viewedProfile.username}`}
          onClose={() => setShowReport(false)}
        />
      )}
    </div>
  );
};
