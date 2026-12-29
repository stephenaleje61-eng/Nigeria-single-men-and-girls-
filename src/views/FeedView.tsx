import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  ExternalLink,
  Flag,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Pencil,
  Send,
  Share2,
  Trash2,
  Video,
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
  startAfter,
  updateDoc,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, formatFriendlyFirebaseError, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { COMMUNITY_CATEGORIES, formatRelativeTime, safeUrl } from '../lib/constants';
import { uploadImageAsset } from '../lib/storageUpload';
import type { Advertisement, Post, PostComment, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { ReportModal } from '../components/ReportModal';

interface FeedViewProps {
  onViewProfile: (uid: string) => void;
  onStartMessage: (targetUser: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'>) => void;
}

const PAGE_SIZE = 10;

export const FeedView: React.FC<FeedViewProps> = ({ onViewProfile, onStartMessage }) => {
  const { user, profile, isAdmin } = useAuth();
  const [sortBy, setSortBy] = useState<'latest' | 'trending'>('latest');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [posts, setPosts] = useState<Post[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [composerText, setComposerText] = useState('');
  const [composerCategory, setComposerCategory] = useState<string>('Nigerian lifestyle');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string>('');
  const [videoUrl, setVideoUrl] = useState('');
  const [showVideoInput, setShowVideoInput] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, PostComment[]>>({});
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);

  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [reportTarget, setReportTarget] = useState<{ id: string; label: string } | null>(null);
  const [approvedAds, setApprovedAds] = useState<Advertisement[]>([]);
  const [suggestions, setSuggestions] = useState<UserProfile[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const fetchPosts = async (reset = true) => {
    if (reset) setLoading(true);
    else setLoadingMore(true);
    setError('');

    try {
      const sortField = sortBy === 'trending' ? 'likesCount' : 'createdAt';
      const constraints = [
        orderBy(sortField, 'desc'),
        limit(PAGE_SIZE),
      ];
      const baseQuery =
        selectedCategory !== 'All'
          ? query(collection(db, 'posts'), where('category', '==', selectedCategory), ...constraints)
          : query(collection(db, 'posts'), ...constraints);
      const q = !reset && lastDoc ? query(baseQuery, startAfter(lastDoc)) : baseQuery;

      const snap = await getDocs(q);
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Post, 'id'>) }));

      if (reset) {
        setPosts(items);
      } else {
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...items.filter((i) => !seen.has(i.id))];
        });
      }
      setLastDoc(snap.docs[snap.docs.length - 1] || null);
      setHasMore(snap.docs.length === PAGE_SIZE);

      // Load liked state for fetched posts
      if (user && items.length > 0) {
        const nextLiked = new Set(reset ? [] : likedIds);
        await Promise.all(
          items.map(async (post) => {
            try {
              const likeSnap = await getDoc(doc(db, 'posts', post.id, 'likes', user.uid));
              if (likeSnap.exists()) nextLiked.add(post.id);
            } catch {
              // ignore
            }
          })
        );
        setLikedIds(nextLiked);
      }
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void fetchPosts(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortBy, selectedCategory, user?.uid]);

  useEffect(() => {
    if (!user) return;
    getDocs(query(collection(db, 'saved_posts'), where('userId', '==', user.uid), limit(50)))
      .then((snap) => setSavedIds(new Set(snap.docs.map((d) => String(d.data().postId)))))
      .catch(() => {});

    getDocs(query(collection(db, 'advertisements'), where('status', '==', 'approved'), limit(3)))
      .then((snap) => setApprovedAds(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Advertisement, 'id'>) }))))
      .catch(() => {});

    getDocs(query(collection(db, 'users'), where('isPrivate', '==', false), limit(8)))
      .then((snap) => {
        const list = snap.docs
          .map((d) => d.data() as UserProfile)
          .filter((u) => u.uid !== user.uid && !u.isBanned);
        setSuggestions(list.slice(0, 4));
      })
      .catch(() => {});
  }, [user]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Only JPEG, PNG, or WebP images are supported.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image size must be under 5 MB.');
      return;
    }
    setError('');
    setMediaFile(file);
    setShowVideoInput(false);
    setVideoUrl('');
    setMediaPreview(URL.createObjectURL(file));
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    const text = composerText.trim();
    const cleanedVideo = safeUrl(videoUrl);
    if (!text && !mediaFile && !cleanedVideo) {
      setError('Write something or attach an image/video link.');
      return;
    }

    setPosting(true);
    setError('');
    try {
      let mediaUrl = '';
      let mediaType: Post['mediaType'] = 'none';

      if (mediaFile) {
        mediaUrl = await uploadImageAsset(mediaFile, `posts/${user.uid}/${Date.now()}_${mediaFile.name}`);
        mediaType = 'image';
      } else if (cleanedVideo) {
        mediaUrl = cleanedVideo;
        mediaType = 'video';
      }

      const ref = await addDoc(collection(db, 'posts'), {
        authorId: user.uid,
        authorName: profile.displayName,
        authorUsername: profile.username,
        authorPhoto: profile.photoURL || '',
        authorVerified: profile.verified || false,
        authorTier: profile.membershipTier || 'free',
        content: text.slice(0, 2000),
        mediaUrl,
        mediaType,
        category: composerCategory,
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        isSponsored: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setPosts((prev) => [
        {
          id: ref.id,
          authorId: user.uid,
          authorName: profile.displayName,
          authorUsername: profile.username,
          authorPhoto: profile.photoURL || '',
          authorVerified: profile.verified || false,
          authorTier: profile.membershipTier || 'free',
          content: text.slice(0, 2000),
          mediaUrl,
          mediaType,
          category: composerCategory,
          likesCount: 0,
          commentsCount: 0,
          sharesCount: 0,
          isSponsored: false,
        },
        ...prev,
      ]);

      setComposerText('');
      setMediaFile(null);
      setMediaPreview('');
      setVideoUrl('');
      setShowVideoInput(false);
      showToast('Post published');
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    } finally {
      setPosting(false);
    }
  };

  const toggleLike = async (post: Post) => {
    if (!user || !profile) return;
    const isLiked = likedIds.has(post.id);
    const nextLiked = new Set(likedIds);
    if (isLiked) nextLiked.delete(post.id);
    else nextLiked.add(post.id);
    setLikedIds(nextLiked);

    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, likesCount: Math.max(0, p.likesCount + (isLiked ? -1 : 1)) } : p))
    );

    try {
      const likeRef = doc(db, 'posts', post.id, 'likes', user.uid);
      if (isLiked) {
        await deleteDoc(likeRef);
        await updateDoc(doc(db, 'posts', post.id), { likesCount: increment(-1), updatedAt: serverTimestamp() });
      } else {
        await setDoc(likeRef, { uid: user.uid, createdAt: serverTimestamp() });
        await updateDoc(doc(db, 'posts', post.id), { likesCount: increment(1), updatedAt: serverTimestamp() });
        if (post.authorId !== user.uid) {
          void addDoc(collection(db, 'notifications'), {
            userId: post.authorId,
            type: 'like',
            fromUid: user.uid,
            fromName: profile.displayName,
            fromPhoto: profile.photoURL || '',
            title: `${profile.displayName} liked your post`,
            body: post.content.slice(0, 90),
            targetId: post.id,
            targetTab: 'home',
            read: false,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/likes`);
    }
  };

  const toggleSave = async (postId: string) => {
    if (!user) return;
    const saveId = `${user.uid}_${postId}`;
    const alreadySaved = savedIds.has(postId);
    const next = new Set(savedIds);
    if (alreadySaved) next.delete(postId);
    else next.add(postId);
    setSavedIds(next);
    try {
      if (alreadySaved) {
        await deleteDoc(doc(db, 'saved_posts', saveId));
        showToast('Removed from saved');
      } else {
        await setDoc(doc(db, 'saved_posts', saveId), {
          userId: user.uid,
          postId,
          createdAt: serverTimestamp(),
        });
        showToast('Post saved');
      }
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleShare = async (post: Post) => {
    try {
      const shareText = `${post.authorName} on NAIJA GUYS CONNECT: "${post.content.slice(0, 120)}"`;
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
      }
      await updateDoc(doc(db, 'posts', post.id), { sharesCount: increment(1), updatedAt: serverTimestamp() });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, sharesCount: p.sharesCount + 1 } : p)));
      showToast('Link & post excerpt copied');
    } catch {
      showToast('Post ready to share');
    }
  };

  const loadComments = async (postId: string) => {
    if (openCommentsPostId === postId) {
      setOpenCommentsPostId(null);
      return;
    }
    setOpenCommentsPostId(postId);
    setReplyTo(null);
    try {
      const snap = await getDocs(
        query(collection(db, 'posts', postId, 'comments'), where('postId', '==', postId), orderBy('createdAt', 'asc'), limit(40))
      );
      setComments((prev) => ({
        ...prev,
        [postId]: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostComment, 'id'>) })),
      }));
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const submitComment = async (post: Post) => {
    if (!user || !profile || !commentText.trim()) return;
    const text = commentText.trim().slice(0, 1000);
    setCommentText('');
    try {
      const ref = await addDoc(collection(db, 'posts', post.id, 'comments'), {
        postId: post.id,
        authorId: user.uid,
        authorName: profile.displayName,
        authorUsername: profile.username,
        authorPhoto: profile.photoURL || '',
        content: text,
        parentId: replyTo?.id || '',
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'posts', post.id), { commentsCount: increment(1), updatedAt: serverTimestamp() });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, commentsCount: p.commentsCount + 1 } : p)));
      setComments((prev) => ({
        ...prev,
        [post.id]: [
          ...(prev[post.id] || []),
          {
            id: ref.id,
            postId: post.id,
            authorId: user.uid,
            authorName: profile.displayName,
            authorUsername: profile.username,
            authorPhoto: profile.photoURL || '',
            content: text,
            parentId: replyTo?.id || '',
          },
        ],
      }));
      setReplyTo(null);
      if (post.authorId !== user.uid) {
        void addDoc(collection(db, 'notifications'), {
          userId: post.authorId,
          type: 'comment',
          fromUid: user.uid,
          fromName: profile.displayName,
          fromPhoto: profile.photoURL || '',
          title: `${profile.displayName} commented on your post`,
          body: text.slice(0, 90),
          targetId: post.id,
          targetTab: 'home',
          read: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleSaveEdit = async (postId: string) => {
    if (!editingText.trim()) return;
    try {
      await updateDoc(doc(db, 'posts', postId), {
        content: editingText.trim().slice(0, 2000),
        updatedAt: serverTimestamp(),
      });
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, content: editingText.trim() } : p)));
      setEditingPostId(null);
      showToast('Post updated');
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'posts', postId));
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      showToast('Post deleted');
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const recordAdClick = async (ad: Advertisement) => {
    try {
      await updateDoc(doc(db, 'advertisements', ad.id), { clicks: increment(1) });
    } catch {
      // ignore
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Main feed column */}
      <div className="lg:col-span-8 space-y-5">
        {toast && (
          <div className="rounded-lg bg-[#092B23] text-white px-4 py-2.5 text-xs font-medium flex items-center justify-between">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast('')} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleCreatePost}
          className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <Avatar src={profile?.photoURL} name={profile?.displayName || 'Member'} size="md" tier={profile?.membershipTier} />
            <div className="flex-1 min-w-0">
              <textarea
                rows={3}
                maxLength={2000}
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                placeholder="Share a thought, matchday take, opportunity, or update with Nigeria..."
                className="w-full resize-none bg-transparent text-sm sm:text-base text-[#172B24] dark:text-white placeholder:text-[#7A9188] focus:outline-none"
              />
              {mediaPreview && (
                <div className="relative mt-2 overflow-hidden rounded-xl border border-[#DCE5DF] dark:border-[#1D3C32]">
                  <img src={mediaPreview} alt="Upload preview" className="max-h-72 w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => { setMediaFile(null); setMediaPreview(''); }}
                    className="absolute top-2 right-2 rounded-full bg-black/65 p-1.5 text-white cursor-pointer"
                    aria-label="Remove image"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              {showVideoInput && (
                <div className="mt-2">
                  <input
                    type="url"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="Paste direct HTTPS short video (.mp4 / .webm) URL"
                    className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-[#F4F7F5] dark:bg-[#092B23] px-3 py-2 text-xs text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
                  />
                </div>
              )}
            </div>
          </div>

          {error && <p className="mt-3 text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EDF2EF] dark:border-[#19332A] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} className="hidden" />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#364F46] dark:text-[#C5D8D0] hover:bg-[#F4F7F5] dark:hover:bg-[#143329] cursor-pointer"
              >
                <ImageIcon className="h-4 w-4 text-[#087443] dark:text-[#5DD49B]" />
                Photo
              </button>
              <button
                type="button"
                onClick={() => { setShowVideoInput((v) => !v); setMediaFile(null); setMediaPreview(''); }}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#364F46] dark:text-[#C5D8D0] hover:bg-[#F4F7F5] dark:hover:bg-[#143329] cursor-pointer"
              >
                <Video className="h-4 w-4 text-[#D4AF37]" />
                Video URL
              </button>
              <select
                value={composerCategory}
                onChange={(e) => setComposerCategory(e.target.value)}
                aria-label="Post category"
                className="rounded-lg border border-[#DCE5DF] dark:border-[#244A3D] bg-[#F4F7F5] dark:bg-[#092B23] px-2.5 py-1.5 text-xs text-[#172B24] dark:text-white focus:outline-none"
              >
                {COMMUNITY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={posting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087443] px-5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#065C35] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              {posting ? 'Posting…' : 'Post'}
            </button>
          </div>
        </form>

        {/* Sort & Category Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#E9F0EC] dark:bg-[#0D231C] p-1 w-fit">
            <button
              type="button"
              onClick={() => setSortBy('latest')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                sortBy === 'latest'
                  ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white shadow-xs'
                  : 'text-[#4A6158] dark:text-[#A3BEB3]'
              }`}
            >
              Latest
            </button>
            <button
              type="button"
              onClick={() => setSortBy('trending')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                sortBy === 'trending'
                  ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white shadow-xs'
                  : 'text-[#4A6158] dark:text-[#A3BEB3]'
              }`}
            >
              Trending
            </button>
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter posts by category"
            className="rounded-lg border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] px-3 py-1.5 text-xs font-medium text-[#172B24] dark:text-white focus:outline-none"
          >
            <option value="All">All categories</option>
            {COMMUNITY_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {/* Feed Posts */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-[#E1EAE5] dark:bg-[#193A2F]" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3.5 w-32 rounded bg-[#E1EAE5] dark:bg-[#193A2F]" />
                    <div className="h-2.5 w-24 rounded bg-[#E1EAE5] dark:bg-[#193A2F]" />
                  </div>
                </div>
                <div className="h-4 w-full rounded bg-[#E1EAE5] dark:bg-[#193A2F]" />
                <div className="h-4 w-3/4 rounded bg-[#E1EAE5] dark:bg-[#193A2F]" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#C6D4CC] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] p-10 text-center">
            <h3 className="font-display text-lg font-semibold text-[#172B24] dark:text-white">
              No posts in this feed yet
            </h3>
            <p className="mt-1.5 text-sm text-[#4A6158] dark:text-[#A3BEB3]">
              Start the conversation above or switch categories to see other discussions.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => {
              const isMine = user?.uid === post.authorId;
              const isLiked = likedIds.has(post.id);
              const isSaved = savedIds.has(post.id);
              const validMedia = safeUrl(post.mediaUrl);
              const postComments = comments[post.id] || [];

              return (
                <article
                  key={post.id}
                  className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onViewProfile(post.authorId)}
                      className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
                    >
                      <Avatar src={post.authorPhoto} name={post.authorName} size="md" tier={post.authorTier} />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 font-display text-sm font-semibold text-[#172B24] dark:text-white truncate">
                          <span className="truncate">{post.authorName}</span>
                          {post.authorVerified && <BadgeCheck className="h-4 w-4 text-[#087443] dark:text-[#D4AF37] shrink-0" />}
                          {post.authorTier === 'vip' && (
                            <span className="text-[11px] font-medium text-[#D4AF37]">VIP</span>
                          )}
                        </p>
                        <p className="text-xs text-[#6B8279] truncate">
                          @{post.authorUsername} · {post.category} · {formatRelativeTime(post.createdAt)}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {isMine && (
                        <button
                          type="button"
                          onClick={() => { setEditingPostId(post.id); setEditingText(post.content); }}
                          className="p-2 text-[#6B8279] hover:text-[#087443] cursor-pointer"
                          aria-label="Edit post"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {(isMine || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => void handleDeletePost(post.id)}
                          className="p-2 text-[#6B8279] hover:text-red-600 cursor-pointer"
                          aria-label="Delete post"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                      {!isMine && (
                        <button
                          type="button"
                          onClick={() => setReportTarget({ id: post.id, label: `Post by @${post.authorUsername}` })}
                          className="p-2 text-[#6B8279] hover:text-red-600 cursor-pointer"
                          aria-label="Report post"
                        >
                          <Flag className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {editingPostId === post.id ? (
                    <div className="mt-3 space-y-2">
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        className="w-full rounded-lg border border-[#087443] bg-[#F4F7F5] dark:bg-[#092B23] p-3 text-sm text-[#172B24] dark:text-white focus:outline-none"
                      />
                      <div className="flex items-center gap-2 justify-end">
                        <button type="button" onClick={() => setEditingPostId(null)} className="px-3 py-1.5 text-xs text-[#6B8279] cursor-pointer">
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(post.id)}
                          className="rounded-lg bg-[#087443] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    post.content && (
                      <p className="mt-3.5 text-sm sm:text-[15px] leading-relaxed text-[#1E352D] dark:text-[#E2EFE8] whitespace-pre-wrap break-words">
                        {post.content}
                      </p>
                    )
                  )}

                  {validMedia && post.mediaType === 'image' && (
                    <div className="mt-3.5 overflow-hidden rounded-xl border border-[#E3ECE7] dark:border-[#1D3C32] bg-[#092B23]">
                      <img src={validMedia} alt={`Media by ${post.authorName}`} referrerPolicy="no-referrer" className="w-full max-h-[460px] object-cover" />
                    </div>
                  )}

                  {validMedia && post.mediaType === 'video' && (
                    <div className="mt-3.5 overflow-hidden rounded-xl border border-[#E3ECE7] dark:border-[#1D3C32] bg-black">
                      <video src={validMedia} controls preload="metadata" className="w-full max-h-[420px]" />
                    </div>
                  )}

                  {/* Actions */}
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#EDF2EF] dark:border-[#19332A] pt-3">
                    <div className="flex items-center gap-1 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => void toggleLike(post)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          isLiked
                            ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30'
                            : 'text-[#4A6158] dark:text-[#A3BEB3] hover:bg-[#F4F7F5] dark:hover:bg-[#143329]'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">{post.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void loadComments(post.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#4A6158] dark:text-[#A3BEB3] hover:bg-[#F4F7F5] dark:hover:bg-[#143329] transition-colors cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span className="tabular-nums">{post.commentsCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleShare(post)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#4A6158] dark:text-[#A3BEB3] hover:bg-[#F4F7F5] dark:hover:bg-[#143329] transition-colors cursor-pointer"
                      >
                        <Share2 className="h-4 w-4" />
                        <span className="tabular-nums">{post.sharesCount}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void toggleSave(post.id)}
                      className={`p-2 rounded-lg transition-colors cursor-pointer ${
                        isSaved
                          ? 'text-[#087443] dark:text-[#D4AF37]'
                          : 'text-[#6B8279] hover:bg-[#F4F7F5] dark:hover:bg-[#143329]'
                      }`}
                      aria-label={isSaved ? 'Remove saved post' : 'Save post'}
                    >
                      <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  {/* Comments Drawer */}
                  {openCommentsPostId === post.id && (
                    <div className="mt-4 border-t border-[#EDF2EF] dark:border-[#19332A] pt-4 space-y-3">
                      {postComments.length === 0 ? (
                        <p className="text-xs text-[#6B8279]">No comments yet. Start the discussion.</p>
                      ) : (
                        <div className="space-y-3">
                          {postComments.map((c) => (
                            <div key={c.id} className={`flex items-start gap-2.5 ${c.parentId ? 'pl-7' : ''}`}>
                              <Avatar src={c.authorPhoto} name={c.authorName} size="xs" />
                              <div className="flex-1 min-w-0 rounded-xl bg-[#F4F7F5] dark:bg-[#092B23] px-3 py-2">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-[#172B24] dark:text-white truncate">{c.authorName}</p>
                                  <span className="text-[11px] text-[#6B8279] shrink-0">{formatRelativeTime(c.createdAt)}</span>
                                </div>
                                <p className="mt-0.5 text-xs text-[#2B423A] dark:text-[#DCE9E2] break-words">{c.content}</p>
                                {!c.parentId && (
                                  <button
                                    type="button"
                                    onClick={() => setReplyTo(c)}
                                    className="mt-1 text-[11px] font-medium text-[#087443] dark:text-[#D4AF37] hover:underline cursor-pointer"
                                  >
                                    Reply
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={commentText}
                          maxLength={1000}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder={replyTo ? `Replying to ${replyTo.authorName}…` : 'Write a comment…'}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              void submitComment(post);
                            }
                          }}
                          className="flex-1 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-[#F4F7F5] dark:bg-[#092B23] px-3 py-2 text-xs text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
                        />
                        {replyTo && (
                          <button type="button" onClick={() => setReplyTo(null)} className="text-xs text-[#6B8279] cursor-pointer">
                            <X className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void submitComment(post)}
                          className="rounded-lg bg-[#087443] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#065C35] cursor-pointer"
                        >
                          Reply
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}

            {hasMore && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void fetchPosts(false)}
                className="w-full rounded-xl border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] py-3 text-sm font-medium text-[#087443] dark:text-[#D4AF37] hover:bg-[#F4F7F5] dark:hover:bg-[#143329] transition-colors cursor-pointer"
              >
                {loadingMore ? 'Loading more…' : 'Load more posts'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right sidebar: Suggested real members + clearly labeled sponsored ads */}
      <aside className="lg:col-span-4 space-y-5">
        <div className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5">
          <h3 className="font-display text-base font-semibold text-[#092B23] dark:text-white">
            People to connect with
          </h3>
          {suggestions.length === 0 ? (
            <p className="mt-2 text-xs text-[#6B8279] leading-relaxed">
              Real public member profiles will appear here as adults join NAIJA GUYS CONNECT.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#EDF2EF] dark:divide-[#19332A]">
              {suggestions.map((m) => (
                <div key={m.uid} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => onViewProfile(m.uid)}
                    className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                  >
                    <Avatar src={m.photoURL} name={m.displayName} size="sm" tier={m.membershipTier} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#172B24] dark:text-white truncate">{m.displayName}</p>
                      <p className="text-[11px] text-[#6B8279] truncate">@{m.username} · {m.state}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartMessage({ uid: m.uid, displayName: m.displayName, photoURL: m.photoURL })}
                    className="rounded-lg bg-[#E9F0EC] dark:bg-[#143329] px-2.5 py-1.5 text-[11px] font-medium text-[#087443] dark:text-[#D4AF37] hover:bg-[#DCE7E1] dark:hover:bg-[#1E4739] cursor-pointer whitespace-nowrap"
                  >
                    Message
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {approvedAds.length > 0 && (
          <div className="space-y-4">
            {approvedAds.map((ad) => (
              <div key={ad.id} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5">
                <p className="text-[11px] font-medium text-[#6B8279]">Sponsored · {ad.businessName}</p>
                {safeUrl(ad.bannerUrl) && (
                  <img
                    src={safeUrl(ad.bannerUrl)}
                    alt={ad.title}
                    referrerPolicy="no-referrer"
                    className="mt-2.5 h-32 w-full rounded-lg object-cover"
                  />
                )}
                <h4 className="mt-3 font-display text-sm font-semibold text-[#172B24] dark:text-white">{ad.title}</h4>
                <p className="mt-1 text-xs text-[#4A6158] dark:text-[#A3BEB3] line-clamp-2">{ad.description}</p>
                {safeUrl(ad.targetUrl) && (
                  <a
                    href={safeUrl(ad.targetUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void recordAdClick(ad)}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#087443] dark:text-[#D4AF37] hover:underline"
                  >
                    Visit link
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </aside>

      {reportTarget && (
        <ReportModal
          targetType="post"
          targetId={reportTarget.id}
          targetLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};
