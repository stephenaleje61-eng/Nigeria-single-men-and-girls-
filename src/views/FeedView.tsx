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
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { mapAd, mapComment, mapPost, mapProfile } from '../lib/supabaseMappers';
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
  const [pageOffset, setPageOffset] = useState(0);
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

    const from = reset ? 0 : pageOffset;
    const to = from + PAGE_SIZE - 1;
    try {
      const sortCol = sortBy === 'trending' ? 'likes_count' : 'created_at';
      let query = supabase
        .from('posts')
        .select('*')
        .order(sortCol, { ascending: false })
        .range(from, to);

      if (selectedCategory !== 'All') {
        query = query.eq('category', selectedCategory);
      }

      const { data, error: fetchErr } = await query;
      if (fetchErr) throw fetchErr;
      const items = (data || []).map(mapPost);

      if (reset) {
        setPosts(items);
        setPageOffset(items.length);
      } else {
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...items.filter((i) => !seen.has(i.id))];
        });
        setPageOffset(from + items.length);
      }
      setHasMore(items.length === PAGE_SIZE);

      if (user && items.length > 0) {
        const postIds = items.map((p) => p.id);
        const { data: likeRows } = await supabase
          .from('likes')
          .select('post_id')
          .eq('user_id', user.uid)
          .in('post_id', postIds);
        const nextLiked = new Set(reset ? [] : likedIds);
        (likeRows || []).forEach((r) => nextLiked.add(String(r.post_id)));
        setLikedIds(nextLiked);
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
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
    supabase
      .from('saved_posts')
      .select('post_id')
      .eq('user_id', user.uid)
      .limit(50)
      .then(({ data }) => setSavedIds(new Set((data || []).map((d) => String(d.post_id)))));

    supabase
      .from('advertisements')
      .select('*')
      .eq('status', 'approved')
      .limit(3)
      .then(({ data }) => setApprovedAds((data || []).map(mapAd)));

    supabase
      .from('profiles')
      .select('*')
      .eq('is_private', false)
      .limit(8)
      .then(({ data }) => {
        const list = (data || [])
          .map(mapProfile)
          .filter((u) => u.uid !== user.uid && !u.isBanned);
        setSuggestions(list.slice(0, 4));
      });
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
        mediaUrl = await uploadImageAsset(mediaFile, `${user.uid}/${Date.now()}_${mediaFile.name}`, 1000, 'posts');
        mediaType = 'image';
      } else if (cleanedVideo) {
        mediaUrl = cleanedVideo;
        mediaType = 'video';
      }

      const { data, error: insertErr } = await supabase
        .from('posts')
        .insert({
          author_id: user.uid,
          author_name: profile.displayName,
          author_username: profile.username,
          author_photo: profile.photoURL || '',
          author_verified: profile.verified || false,
          author_tier: profile.membershipTier || 'free',
          content: text.slice(0, 2000),
          media_url: mediaUrl,
          media_type: mediaType,
          category: composerCategory,
        })
        .select('*')
        .single();

      if (insertErr) throw insertErr;
      if (data) setPosts((prev) => [mapPost(data), ...prev]);

      setComposerText('');
      setMediaFile(null);
      setMediaPreview('');
      setVideoUrl('');
      setShowVideoInput(false);
      showToast('Post published');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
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
      if (isLiked) {
        const { error: delErr } = await supabase
          .from('likes')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', user.uid);
        if (delErr) throw delErr;
      } else {
        const { error: insErr } = await supabase
          .from('likes')
          .insert({ post_id: post.id, user_id: user.uid });
        if (insErr) throw insErr;
        if (post.authorId !== user.uid) {
          void supabase.from('notifications').insert({
            user_id: post.authorId,
            type: 'like',
            from_uid: user.uid,
            from_name: profile.displayName,
            from_photo: profile.photoURL || '',
            title: `${profile.displayName} liked your post`,
            body: post.content.slice(0, 90),
            target_id: post.id,
            target_tab: 'home',
            read: false,
          });
        }
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const toggleSave = async (postId: string) => {
    if (!user) return;
    const alreadySaved = savedIds.has(postId);
    const next = new Set(savedIds);
    if (alreadySaved) next.delete(postId);
    else next.add(postId);
    setSavedIds(next);
    try {
      if (alreadySaved) {
        await supabase.from('saved_posts').delete().eq('user_id', user.uid).eq('post_id', postId);
        showToast('Removed from saved');
      } else {
        await supabase.from('saved_posts').insert({ user_id: user.uid, post_id: postId });
        showToast('Post saved');
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleShare = async (post: Post) => {
    try {
      const shareText = `${post.authorName} on NIGERIA SINGLE GIRLS AND BOYS: "${post.content.slice(0, 120)}"`;
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
      }
      await supabase
        .from('posts')
        .update({ shares_count: post.sharesCount + 1, updated_at: new Date().toISOString() })
        .eq('id', post.id);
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
      const { data, error: cErr } = await supabase
        .from('comments')
        .select('*')
        .eq('post_id', postId)
        .order('created_at', { ascending: true })
        .limit(50);
      if (cErr) throw cErr;
      setComments((prev) => ({
        ...prev,
        [postId]: (data || []).map(mapComment),
      }));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const submitComment = async (post: Post) => {
    if (!user || !profile || !commentText.trim()) return;
    const text = commentText.trim().slice(0, 1000);
    setCommentText('');
    try {
      const { data, error: insErr } = await supabase
        .from('comments')
        .insert({
          post_id: post.id,
          author_id: user.uid,
          author_name: profile.displayName,
          author_username: profile.username,
          author_photo: profile.photoURL || '',
          content: text,
          parent_id: replyTo?.id || '',
        })
        .select('*')
        .single();
      if (insErr) throw insErr;

      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, commentsCount: p.commentsCount + 1 } : p)));
      if (data) {
        setComments((prev) => ({
          ...prev,
          [post.id]: [...(prev[post.id] || []), mapComment(data)],
        }));
      }
      setReplyTo(null);
      if (post.authorId !== user.uid) {
        void supabase.from('notifications').insert({
          user_id: post.authorId,
          type: 'comment',
          from_uid: user.uid,
          from_name: profile.displayName,
          from_photo: profile.photoURL || '',
          title: `${profile.displayName} commented on your post`,
          body: text.slice(0, 90),
          target_id: post.id,
          target_tab: 'home',
          read: false,
        });
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleSaveEdit = async (postId: string) => {
    if (!editingText.trim()) return;
    try {
      const { error: upErr } = await supabase
        .from('posts')
        .update({ content: editingText.trim().slice(0, 2000), updated_at: new Date().toISOString() })
        .eq('id', postId);
      if (upErr) throw upErr;
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, content: editingText.trim() } : p)));
      setEditingPostId(null);
      showToast('Post updated');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      const { error: delErr } = await supabase.from('posts').delete().eq('id', postId);
      if (delErr) throw delErr;
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      showToast('Post deleted');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const recordAdClick = async (ad: Advertisement) => {
    try {
      await supabase.from('advertisements').update({ clicks: ad.clicks + 1 }).eq('id', ad.id);
    } catch {
      // ignore
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 space-y-5">
        {toast && (
          <div className="rounded-lg bg-[#2E1049] text-white px-4 py-2.5 text-xs font-medium flex items-center justify-between">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast('')} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
          </div>
        )}

        <form
          onSubmit={handleCreatePost}
          className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4 sm:p-5"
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
                className="w-full resize-none bg-transparent text-sm sm:text-base text-[#18181B] dark:text-white placeholder:text-[#71717A] focus:outline-none"
              />
              {mediaPreview && (
                <div className="relative mt-2 overflow-hidden rounded-xl border border-[#E8DFEE] dark:border-[#32243F]">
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
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#2E1049] px-3 py-2 text-xs text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                  />
                </div>
              )}
            </div>
          </div>

          {error && <p className="mt-3 text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F2EBF6] dark:border-[#2A1F36] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} className="hidden" />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#3F3F46] dark:text-[#D5C9E0] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36] cursor-pointer"
              >
                <ImageIcon className="h-4 w-4 text-[#581C87] dark:text-[#F9A8D4]" />
                Photo
              </button>
              <button
                type="button"
                onClick={() => { setShowVideoInput((v) => !v); setMediaFile(null); setMediaPreview(''); }}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#3F3F46] dark:text-[#D5C9E0] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36] cursor-pointer"
              >
                <Video className="h-4 w-4 text-[#D4AF37]" />
                Video URL
              </button>
              <select
                value={composerCategory}
                onChange={(e) => setComposerCategory(e.target.value)}
                aria-label="Post category"
                className="rounded-lg border border-[#E8DFEE] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#2E1049] px-2.5 py-1.5 text-xs text-[#18181B] dark:text-white focus:outline-none"
              >
                {COMMUNITY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={posting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#581C87] px-5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#4C1D95] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              {posting ? 'Posting…' : 'Post'}
            </button>
          </div>
        </form>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#F3ECF8] dark:bg-[#1B1522] p-1 w-fit">
            <button
              type="button"
              onClick={() => setSortBy('latest')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                sortBy === 'latest'
                  ? 'bg-white dark:bg-[#581C87] text-[#2E1049] dark:text-white shadow-xs'
                  : 'text-[#52525B] dark:text-[#B8A9C6]'
              }`}
            >
              Latest
            </button>
            <button
              type="button"
              onClick={() => setSortBy('trending')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                sortBy === 'trending'
                  ? 'bg-white dark:bg-[#581C87] text-[#2E1049] dark:text-white shadow-xs'
                  : 'text-[#52525B] dark:text-[#B8A9C6]'
              }`}
            >
              Trending
            </button>
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter posts by category"
            className="rounded-lg border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] px-3 py-1.5 text-xs font-medium text-[#18181B] dark:text-white focus:outline-none"
          >
            <option value="All">All categories</option>
            {COMMUNITY_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-[#E8DFEE] dark:bg-[#2E1049]" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3.5 w-32 rounded bg-[#E8DFEE] dark:bg-[#2E1049]" />
                    <div className="h-2.5 w-24 rounded bg-[#E8DFEE] dark:bg-[#2E1049]" />
                  </div>
                </div>
                <div className="h-4 w-full rounded bg-[#E8DFEE] dark:bg-[#2E1049]" />
                <div className="h-4 w-3/4 rounded bg-[#E8DFEE] dark:bg-[#2E1049]" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] p-10 text-center">
            <h3 className="font-display text-lg font-semibold text-[#18181B] dark:text-white">
              No posts in this feed yet
            </h3>
            <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#B8A9C6]">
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
                  className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onViewProfile(post.authorId)}
                      className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
                    >
                      <Avatar src={post.authorPhoto} name={post.authorName} size="md" tier={post.authorTier} />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 font-display text-sm font-semibold text-[#18181B] dark:text-white truncate">
                          <span className="truncate">{post.authorName}</span>
                          {post.authorVerified && <BadgeCheck className="h-4 w-4 text-[#581C87] dark:text-[#D4AF37] shrink-0" />}
                          {post.authorTier === 'vip' && (
                            <span className="text-[11px] font-medium text-[#D4AF37]">VIP</span>
                          )}
                        </p>
                        <p className="text-xs text-[#71717A] truncate">
                          @{post.authorUsername} · {post.category} · {formatRelativeTime(post.createdAt)}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {isMine && (
                        <button
                          type="button"
                          onClick={() => { setEditingPostId(post.id); setEditingText(post.content); }}
                          className="p-2 text-[#71717A] hover:text-[#581C87] cursor-pointer"
                          aria-label="Edit post"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {(isMine || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => void handleDeletePost(post.id)}
                          className="p-2 text-[#71717A] hover:text-red-600 cursor-pointer"
                          aria-label="Delete post"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                      {!isMine && (
                        <button
                          type="button"
                          onClick={() => setReportTarget({ id: post.id, label: `Post by @${post.authorUsername}` })}
                          className="p-2 text-[#71717A] hover:text-red-600 cursor-pointer"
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
                        className="w-full rounded-lg border border-[#581C87] bg-[#FAF7FB] dark:bg-[#2E1049] p-3 text-sm text-[#18181B] dark:text-white focus:outline-none"
                      />
                      <div className="flex items-center gap-2 justify-end">
                        <button type="button" onClick={() => setEditingPostId(null)} className="px-3 py-1.5 text-xs text-[#71717A] cursor-pointer">
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(post.id)}
                          className="rounded-lg bg-[#581C87] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    post.content && (
                      <p className="mt-3.5 text-sm sm:text-[15px] leading-relaxed text-[#18181B] dark:text-[#E8DFEE] whitespace-pre-wrap break-words">
                        {post.content}
                      </p>
                    )
                  )}

                  {validMedia && post.mediaType === 'image' && (
                    <div className="mt-3.5 overflow-hidden rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-[#2E1049]">
                      <img src={validMedia} alt={`Media by ${post.authorName}`} referrerPolicy="no-referrer" className="w-full max-h-[460px] object-cover" />
                    </div>
                  )}

                  {validMedia && post.mediaType === 'video' && (
                    <div className="mt-3.5 overflow-hidden rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-black">
                      <video src={validMedia} controls preload="metadata" className="w-full max-h-[420px]" />
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F2EBF6] dark:border-[#2A1F36] pt-3">
                    <div className="flex items-center gap-1 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => void toggleLike(post)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          isLiked
                            ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30'
                            : 'text-[#52525B] dark:text-[#B8A9C6] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36]'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">{post.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void loadComments(post.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#52525B] dark:text-[#B8A9C6] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36] transition-colors cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span className="tabular-nums">{post.commentsCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleShare(post)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#52525B] dark:text-[#B8A9C6] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36] transition-colors cursor-pointer"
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
                          ? 'text-[#581C87] dark:text-[#D4AF37]'
                          : 'text-[#71717A] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36]'
                      }`}
                      aria-label={isSaved ? 'Remove saved post' : 'Save post'}
                    >
                      <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  {openCommentsPostId === post.id && (
                    <div className="mt-4 border-t border-[#F2EBF6] dark:border-[#2A1F36] pt-4 space-y-3">
                      {postComments.length === 0 ? (
                        <p className="text-xs text-[#71717A]">No comments yet. Start the discussion.</p>
                      ) : (
                        <div className="space-y-3">
                          {postComments.map((c) => (
                            <div key={c.id} className={`flex items-start gap-2.5 ${c.parentId ? 'pl-7' : ''}`}>
                              <Avatar src={c.authorPhoto} name={c.authorName} size="xs" />
                              <div className="flex-1 min-w-0 rounded-xl bg-[#FAF7FB] dark:bg-[#2E1049] px-3 py-2">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-[#18181B] dark:text-white truncate">{c.authorName}</p>
                                  <span className="text-[11px] text-[#71717A] shrink-0">{formatRelativeTime(c.createdAt)}</span>
                                </div>
                                <p className="mt-0.5 text-xs text-[#3F3F46] dark:text-[#E8DFEE] break-words">{c.content}</p>
                                {!c.parentId && (
                                  <button
                                    type="button"
                                    onClick={() => setReplyTo(c)}
                                    className="mt-1 text-[11px] font-medium text-[#581C87] dark:text-[#D4AF37] hover:underline cursor-pointer"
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
                          className="flex-1 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#2E1049] px-3 py-2 text-xs text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                        />
                        {replyTo && (
                          <button type="button" onClick={() => setReplyTo(null)} className="text-xs text-[#71717A] cursor-pointer">
                            <X className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void submitComment(post)}
                          className="rounded-lg bg-[#581C87] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#4C1D95] cursor-pointer"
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
                className="w-full rounded-xl border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] py-3 text-sm font-medium text-[#581C87] dark:text-[#D4AF37] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36] transition-colors cursor-pointer"
              >
                {loadingMore ? 'Loading more…' : 'Load more posts'}
              </button>
            )}
          </div>
        )}
      </div>

      <aside className="lg:col-span-4 space-y-5">
        <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5">
          <h3 className="font-display text-base font-semibold text-[#2E1049] dark:text-white">
            People to connect with
          </h3>
          {suggestions.length === 0 ? (
            <p className="mt-2 text-xs text-[#71717A] leading-relaxed">
              Real public member profiles will appear here as adults join NIGERIA SINGLE GIRLS AND BOYS.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#F2EBF6] dark:divide-[#2A1F36]">
              {suggestions.map((m) => (
                <div key={m.uid} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => onViewProfile(m.uid)}
                    className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                  >
                    <Avatar src={m.photoURL} name={m.displayName} size="sm" tier={m.membershipTier} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#18181B] dark:text-white truncate">{m.displayName}</p>
                      <p className="text-[11px] text-[#71717A] truncate">@{m.username} · {m.state}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartMessage({ uid: m.uid, displayName: m.displayName, photoURL: m.photoURL })}
                    className="rounded-lg bg-[#F3ECF8] dark:bg-[#2A1F36] px-2.5 py-1.5 text-[11px] font-medium text-[#581C87] dark:text-[#D4AF37] hover:bg-[#EADFF2] dark:hover:bg-[#382748] cursor-pointer whitespace-nowrap"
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
              <div key={ad.id} className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5">
                <p className="text-[11px] font-medium text-[#71717A]">Sponsored · {ad.businessName}</p>
                {safeUrl(ad.bannerUrl) && (
                  <img
                    src={safeUrl(ad.bannerUrl)}
                    alt={ad.title}
                    referrerPolicy="no-referrer"
                    className="mt-2.5 h-32 w-full rounded-lg object-cover"
                  />
                )}
                <h4 className="mt-3 font-display text-sm font-semibold text-[#18181B] dark:text-white">{ad.title}</h4>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6] line-clamp-2">{ad.description}</p>
                {safeUrl(ad.targetUrl) && (
                  <a
                    href={safeUrl(ad.targetUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void recordAdClick(ad)}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#581C87] dark:text-[#D4AF37] hover:underline"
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
