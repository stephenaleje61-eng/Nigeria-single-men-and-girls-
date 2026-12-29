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
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, formatFriendlyFirebaseError } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  formatNgn,
  formatRelativeTime,
  INTEREST_OPTIONS,
  NIGERIAN_STATES,
  pairId,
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
        if (isOwn && myProfile) {
          if (active) setViewedProfile(myProfile);
        } else {
          const snap = await getDoc(doc(db, 'users', viewingUid));
          if (active) setViewedProfile(snap.exists() ? (snap.data() as UserProfile) : null);
          if (snap.exists() && user && snap.data().showProfileViews !== false) {
            void updateDoc(doc(db, 'users', viewingUid), { profileViewsCount: increment(1) }).catch(() => {});
          }
        }

        const pSnap = await getDocs(
          query(collection(db, 'posts'), where('authorId', '==', viewingUid), orderBy('createdAt', 'desc'), limit(20))
        );
        if (active) setPosts(pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Post, 'id'>) })));

        if (isOwn && user) {
          const sSnap = await getDocs(query(collection(db, 'saved_posts'), where('userId', '==', user.uid), limit(20)));
          const loadedSaved: Post[] = [];
          await Promise.all(
            sSnap.docs.map(async (d) => {
              const postId = String(d.data().postId);
              const postDoc = await getDoc(doc(db, 'posts', postId)).catch(() => null);
              if (postDoc && postDoc.exists()) {
                loadedSaved.push({ id: postDoc.id, ...(postDoc.data() as Omit<Post, 'id'>) });
              }
            })
          );
          if (active) setSavedPosts(loadedSaved);
        }

        if (!isOwn && user) {
          const followSnap = await getDoc(doc(db, 'follows', `${user.uid}_${viewingUid}`)).catch(() => null);
          if (active) setIsFollowing(Boolean(followSnap?.exists()));

          const edgeSnap = await getDoc(doc(db, 'friends', pairId(user.uid, viewingUid))).catch(() => null);
          if (edgeSnap?.exists()) {
            if (active) setFriendStatus('friends');
          } else {
            const reqSnap = await getDoc(doc(db, 'friend_requests', pairId(user.uid, viewingUid))).catch(() => null);
            if (active) setFriendStatus(reqSnap?.exists() && reqSnap.data()?.status === 'pending' ? 'pending' : 'none');
          }

          const blockSnap = await getDoc(doc(db, 'blocks', `${user.uid}_${viewingUid}`)).catch(() => null);
          if (active) setIsBlocked(Boolean(blockSnap?.exists()));
        }
      } catch (err) {
        if (active) setError(formatFriendlyFirebaseError(err));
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
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: editForm.displayName.trim().slice(0, 60),
        bio: editForm.bio.trim().slice(0, 280),
        state: editForm.state,
        city: editForm.city.trim().slice(0, 60),
        interests: editForm.interests.slice(0, 10),
        isPrivate: editForm.isPrivate,
        showOnline: editForm.showOnline,
        showProfileViews: editForm.showProfileViews,
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      setEditing(false);
      setMessage('Profile updated.');
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImage = async (file: File, field: 'photoURL' | 'coverURL') => {
    if (!user) return;
    setError('');
    try {
      const maxWidth = field === 'coverURL' ? 1200 : 480;
      const url = await uploadImageAsset(file, `users/${user.uid}/${field}_${Date.now()}.jpg`, maxWidth);
      await updateDoc(doc(db, 'users', user.uid), {
        [field]: url,
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      setMessage(field === 'photoURL' ? 'Profile photo updated.' : 'Cover image updated.');
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleToggleFollow = async () => {
    if (!user || !myProfile || !viewedProfile) return;
    const followDoc = doc(db, 'follows', `${user.uid}_${viewingUid}`);
    try {
      if (isFollowing) {
        await deleteDoc(followDoc);
        await updateDoc(doc(db, 'users', viewingUid), { followersCount: increment(-1) }).catch(() => {});
        await updateDoc(doc(db, 'users', user.uid), { followingCount: increment(-1) }).catch(() => {});
        setIsFollowing(false);
      } else {
        await setDoc(followDoc, {
          followerId: user.uid,
          followingId: viewingUid,
          createdAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'users', viewingUid), { followersCount: increment(1) }).catch(() => {});
        await updateDoc(doc(db, 'users', user.uid), { followingCount: increment(1) }).catch(() => {});
        setIsFollowing(true);
        void addDoc(collection(db, 'notifications'), {
          userId: viewingUid,
          type: 'follow',
          fromUid: user.uid,
          fromName: myProfile.displayName,
          fromPhoto: myProfile.photoURL || '',
          title: `${myProfile.displayName} started following you`,
          body: '',
          targetId: user.uid,
          targetTab: 'profile',
          read: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleFriendRequest = async () => {
    if (!user || !myProfile || !viewedProfile || friendStatus !== 'none') return;
    try {
      await setDoc(doc(db, 'friend_requests', pairId(user.uid, viewingUid)), {
        fromUid: user.uid,
        toUid: viewingUid,
        fromName: myProfile.displayName,
        fromUsername: myProfile.username,
        fromPhoto: myProfile.photoURL || '',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFriendStatus('pending');
      setMessage('Friend request sent.');
      void addDoc(collection(db, 'notifications'), {
        userId: viewingUid,
        type: 'friend_request',
        fromUid: user.uid,
        fromName: myProfile.displayName,
        fromPhoto: myProfile.photoURL || '',
        title: `${myProfile.displayName} sent you a friend request`,
        body: '',
        targetId: user.uid,
        targetTab: 'friends',
        read: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleToggleBlock = async () => {
    if (!user) return;
    const blockDoc = doc(db, 'blocks', `${user.uid}_${viewingUid}`);
    try {
      if (isBlocked) {
        await deleteDoc(blockDoc);
        setIsBlocked(false);
        setMessage('User unblocked.');
      } else {
        await setDoc(blockDoc, {
          blockerId: user.uid,
          blockedId: viewingUid,
          createdAt: serverTimestamp(),
        });
        setIsBlocked(true);
        setMessage('User blocked.');
      }
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleSendGift = async (gift: (typeof VIRTUAL_GIFTS)[number]) => {
    if (!user || !myProfile || !viewedProfile) return;
    try {
      await addDoc(collection(db, 'virtual_gifts'), {
        fromUid: user.uid,
        fromName: myProfile.displayName,
        toUid: viewedProfile.uid,
        giftType: gift.id,
        giftLabel: gift.label,
        priceNgn: gift.priceNgn,
        message: giftNote.trim().slice(0, 160),
        createdAt: serverTimestamp(),
      });
      void addDoc(collection(db, 'notifications'), {
        userId: viewedProfile.uid,
        type: 'gift',
        fromUid: user.uid,
        fromName: myProfile.displayName,
        fromPhoto: myProfile.photoURL || '',
        title: `${myProfile.displayName} sent you a ${gift.label}`,
        body: giftNote.trim() || 'Non-cash virtual appreciation gift.',
        targetId: user.uid,
        targetTab: 'profile',
        read: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});
      setShowGiftModal(false);
      setGiftNote('');
      setMessage(`Gift request logged (${gift.label} · ${formatNgn(gift.priceNgn)} non-cash token).`);
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  if (loading) {
    return <div className="animate-pulse h-72 rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C]" />;
  }

  if (!viewedProfile) {
    return (
      <div className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-10 text-center">
        <Lock className="mx-auto h-7 w-7 text-[#6B8279]" />
        <h2 className="mt-3 font-display text-lg font-semibold text-[#172B24] dark:text-white">Profile unavailable</h2>
        <p className="mt-1 text-sm text-[#4A6158] dark:text-[#A3BEB3]">This account may be private or no longer exists.</p>
      </div>
    );
  }

  const displayedPosts = activeTab === 'posts' ? posts : savedPosts;

  return (
    <div className="space-y-6">
      {message && <div className="rounded-lg bg-[#087443] px-4 py-2.5 text-xs font-medium text-white">{message}</div>}
      {error && <div className="rounded-lg bg-red-600/10 border border-red-200 dark:border-red-900 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      {/* Profile Header Card */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C]">
        <div className="relative h-44 sm:h-56 bg-[#092B23]">
          {safeUrl(viewedProfile.coverURL) ? (
            <img src={safeUrl(viewedProfile.coverURL)} alt="Cover" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#092B23] via-[#087443] to-[#0B3B2E]" />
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
              <Avatar src={viewedProfile.photoURL} name={viewedProfile.displayName} size="xl" tier={viewedProfile.membershipTier} className="border-4 border-white dark:border-[#0D231C]" />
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
                    className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-[#087443] text-white border-2 border-white dark:border-[#0D231C] cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#087443] px-4 py-2 text-xs font-medium text-white hover:bg-[#065C35] cursor-pointer"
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#087443] px-3.5 py-2 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {friendStatus === 'friends' ? 'Friends' : friendStatus === 'pending' ? 'Requested' : 'Add Friend'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleFollow()}
                    className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] px-3.5 py-2 text-xs font-medium text-[#172B24] dark:text-white cursor-pointer"
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartMessage({ uid: viewedProfile.uid, displayName: viewedProfile.displayName, photoURL: viewedProfile.photoURL })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] px-3.5 py-2 text-xs font-medium text-[#172B24] dark:text-white cursor-pointer"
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
                    className="p-2 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] text-[#6B8279] hover:text-red-600 cursor-pointer"
                    aria-label={isBlocked ? 'Unblock user' : 'Block user'}
                  >
                    <Ban className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowReport(true)}
                    className="p-2 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] text-[#6B8279] hover:text-red-600 cursor-pointer"
                    aria-label="Report profile"
                  >
                    <Flag className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-4">
            <h1 className="flex flex-wrap items-center gap-2 font-display text-2xl font-bold text-[#092B23] dark:text-white">
              <span>{viewedProfile.displayName}</span>
              {viewedProfile.verified && <BadgeCheck className="h-5 w-5 text-[#087443] dark:text-[#D4AF37]" />}
              {viewedProfile.membershipTier !== 'free' && (
                <span className="text-xs font-medium text-[#D4AF37] uppercase">{viewedProfile.membershipTier}</span>
              )}
              {viewedProfile.isPrivate && <Lock className="h-4 w-4 text-[#6B8279]" />}
            </h1>
            <p className="mt-0.5 text-sm text-[#6B8279]">
              @{viewedProfile.username} · <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{viewedProfile.state}{viewedProfile.city ? `, ${viewedProfile.city}` : ''}</span>
            </p>
            {viewedProfile.bio && (
              <p className="mt-3 max-w-2xl text-sm text-[#2B423A] dark:text-[#DCE9E2] leading-relaxed">
                {viewedProfile.bio}
              </p>
            )}
            {viewedProfile.interests && viewedProfile.interests.length > 0 && (
              <p className="mt-3 text-xs text-[#4A6158] dark:text-[#A3BEB3]">
                {viewedProfile.interests.join(' · ')}
              </p>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-6 border-t border-[#EDF2EF] dark:border-[#19332A] pt-4 text-sm tabular-nums">
            <div><strong className="font-semibold text-[#092B23] dark:text-white">{viewedProfile.friendsCount || 0}</strong> <span className="text-[#6B8279] text-xs">Friends</span></div>
            <div><strong className="font-semibold text-[#092B23] dark:text-white">{viewedProfile.followersCount || 0}</strong> <span className="text-[#6B8279] text-xs">Followers</span></div>
            <div><strong className="font-semibold text-[#092B23] dark:text-white">{viewedProfile.followingCount || 0}</strong> <span className="text-[#6B8279] text-xs">Following</span></div>
            {(isOwn || viewedProfile.showProfileViews !== false) && (
              <div><strong className="font-semibold text-[#092B23] dark:text-white">{viewedProfile.profileViewsCount || 0}</strong> <span className="text-[#6B8279] text-xs">Profile views</span></div>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 rounded-lg bg-[#E9F0EC] dark:bg-[#0D231C] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className={`rounded-md px-4 py-1.5 text-xs font-medium cursor-pointer ${
            activeTab === 'posts' ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white' : 'text-[#4A6158] dark:text-[#A3BEB3]'
          }`}
        >
          Posts ({posts.length})
        </button>
        {isOwn && (
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className={`rounded-md px-4 py-1.5 text-xs font-medium cursor-pointer ${
              activeTab === 'saved' ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white' : 'text-[#4A6158] dark:text-[#A3BEB3]'
            }`}
          >
            Saved ({savedPosts.length})
          </button>
        )}
      </div>

      {/* Posts list */}
      {displayedPosts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#C6D4CC] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] p-8 text-center text-sm text-[#6B8279]">
          {activeTab === 'posts' ? 'No posts published yet.' : 'No saved posts yet.'}
        </div>
      ) : (
        <div className="space-y-4">
          {displayedPosts.map((post) => (
            <article key={post.id} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5">
              <p className="text-xs text-[#6B8279]">{post.category} · {formatRelativeTime(post.createdAt)}</p>
              <p className="mt-2 text-sm text-[#1E352D] dark:text-[#E2EFE8] whitespace-pre-wrap">{post.content}</p>
              {safeUrl(post.mediaUrl) && post.mediaType === 'image' && (
                <img src={safeUrl(post.mediaUrl)} alt="Post media" referrerPolicy="no-referrer" className="mt-3 max-h-80 w-full rounded-xl object-cover" />
              )}
              <p className="mt-3 text-xs text-[#6B8279] tabular-nums">{post.likesCount} likes · {post.commentsCount} comments</p>
            </article>
          ))}
        </div>
      )}

      {/* Edit Profile Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form onSubmit={handleSaveProfile} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#D8E2DC] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#172B24] dark:text-white">Edit Profile</h3>
              <button type="button" onClick={() => setEditing(false)} className="p-1 text-[#6B8279] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Display name</label>
              <input
                type="text"
                required
                maxLength={60}
                value={editForm.displayName}
                onChange={(e) => setEditForm((f) => ({ ...f, displayName: e.target.value }))}
                className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Bio</label>
              <textarea
                rows={3}
                maxLength={280}
                value={editForm.bio}
                onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))}
                className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">State</label>
                <select
                  value={editForm.state}
                  onChange={(e) => setEditForm((f) => ({ ...f, state: e.target.value }))}
                  className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm"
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
                  className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm"
                />
              </div>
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
                        active ? 'bg-[#087443] text-white' : 'bg-[#EEF3F0] dark:bg-[#143329] text-[#354E45] dark:text-[#BFD3CB]'
                      }`}
                    >
                      {i}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-2 border-t border-[#EDF2EF] dark:border-[#19332A] pt-3 text-xs">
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
              <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 text-xs font-medium text-[#6B8279] cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#087443] px-5 py-2 text-xs font-medium text-white cursor-pointer">
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Virtual Gift Modal */}
      {showGiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#D8E2DC] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#172B24] dark:text-white">
                Send a virtual gift to {viewedProfile.displayName}
              </h3>
              <button type="button" onClick={() => setShowGiftModal(false)} className="p-1 text-[#6B8279] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <p className="mt-1.5 text-xs text-[#6B8279]">
              Virtual gifts are non-cash appreciation tokens only and cannot be redeemed or withdrawn as money.
            </p>
            <input
              type="text"
              maxLength={160}
              value={giftNote}
              onChange={(e) => setGiftNote(e.target.value)}
              placeholder="Optional short note..."
              className="mt-4 w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-xs"
            />
            <div className="mt-4 space-y-2.5">
              {VIRTUAL_GIFTS.map((gift) => (
                <button
                  key={gift.id}
                  type="button"
                  onClick={() => void handleSendGift(gift)}
                  className="w-full flex items-center justify-between rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32] p-3.5 text-left hover:border-[#D4AF37] transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#172B24] dark:text-white">{gift.label}</p>
                    <p className="text-xs text-[#6B8279]">{gift.description}</p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#087443] dark:text-[#D4AF37] tabular-nums shrink-0 ml-3">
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
