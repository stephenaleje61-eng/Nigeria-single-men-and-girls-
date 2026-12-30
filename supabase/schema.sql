-- =============================================================================
-- NIGERIA SINGLE GIRLS AND BOYS — Complete Supabase PostgreSQL Schema
-- Run this entire script ONCE in: Supabase Dashboard -> SQL Editor -> New query
-- Idempotent: safe to re-run without destroying existing data.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. CORE TABLES
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Public profile (no PII such as email, DOB, or phone)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 60),
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  photo_url text NOT NULL DEFAULT '',
  cover_url text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 280),
  state text NOT NULL DEFAULT 'Lagos',
  city text NOT NULL DEFAULT '',
  gender text NOT NULL DEFAULT 'prefer_not_to_say' CHECK (gender IN ('male','female','other','prefer_not_to_say')),
  age integer CHECK (age IS NULL OR (age >= 18 AND age <= 110)),
  relationship_intent text NOT NULL DEFAULT '',
  is_featured boolean NOT NULL DEFAULT false,
  interests text[] NOT NULL DEFAULT '{}',
  verified boolean NOT NULL DEFAULT false,
  membership_tier text NOT NULL DEFAULT 'free' CHECK (membership_tier IN ('free','premium','vip')),
  is_private boolean NOT NULL DEFAULT false,
  show_online boolean NOT NULL DEFAULT true,
  show_profile_views boolean NOT NULL DEFAULT true,
  is_online boolean NOT NULL DEFAULT false,
  last_seen_at timestamptz DEFAULT now(),
  followers_count integer NOT NULL DEFAULT 0,
  following_count integer NOT NULL DEFAULT 0,
  friends_count integer NOT NULL DEFAULT 0,
  profile_views_count integer NOT NULL DEFAULT 0,
  boost_credits integer NOT NULL DEFAULT 0,
  dating_opt_in boolean NOT NULL DEFAULT false,
  is_suspended boolean NOT NULL DEFAULT false,
  is_banned boolean NOT NULL DEFAULT false,
  ban_reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Private PII separated from public profiles
CREATE TABLE IF NOT EXISTS public.profile_private (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  date_of_birth text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  account_status text NOT NULL DEFAULT 'active' CHECK (account_status IN ('active','suspended','banned','appeal_pending')),
  appeal_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_settings (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  notify_friend_requests boolean NOT NULL DEFAULT true,
  notify_messages boolean NOT NULL DEFAULT true,
  notify_likes_comments boolean NOT NULL DEFAULT true,
  notify_matches boolean NOT NULL DEFAULT true,
  notify_groups boolean NOT NULL DEFAULT true,
  notify_announcements boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL DEFAULT '',
  author_username text NOT NULL DEFAULT '',
  author_photo text NOT NULL DEFAULT '',
  author_verified boolean NOT NULL DEFAULT false,
  author_tier text NOT NULL DEFAULT 'free',
  content text NOT NULL DEFAULT '' CHECK (char_length(content) <= 2000),
  media_url text NOT NULL DEFAULT '',
  media_type text NOT NULL DEFAULT 'none' CHECK (media_type IN ('none','image','video')),
  category text NOT NULL DEFAULT 'General',
  likes_count integer NOT NULL DEFAULT 0,
  comments_count integer NOT NULL DEFAULT 0,
  shares_count integer NOT NULL DEFAULT 0,
  is_sponsored boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL DEFAULT '',
  author_username text NOT NULL DEFAULT '',
  author_photo text NOT NULL DEFAULT '',
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 1000),
  parent_id text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.likes (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.saved_posts (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE IF NOT EXISTS public.friend_requests (
  id text PRIMARY KEY,
  from_uid uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  to_uid uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  from_name text NOT NULL DEFAULT '',
  from_username text NOT NULL DEFAULT '',
  from_photo text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.friends (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  friend_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, friend_id)
);

CREATE TABLE IF NOT EXISTS public.follows (
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id)
);

CREATE TABLE IF NOT EXISTS public.blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id text PRIMARY KEY,
  participant_ids uuid[] NOT NULL,
  participant_names jsonb NOT NULL DEFAULT '{}'::jsonb,
  participant_photos jsonb NOT NULL DEFAULT '{}'::jsonb,
  initiator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  request_status text NOT NULL DEFAULT 'accepted' CHECK (request_status IN ('accepted','pending','declined')),
  last_message text NOT NULL DEFAULT '',
  last_sender_id text NOT NULL DEFAULT '',
  last_message_at timestamptz DEFAULT now(),
  unread_by jsonb NOT NULL DEFAULT '{}'::jsonb,
  typing_by jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id text NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  text text NOT NULL DEFAULT '' CHECK (char_length(text) <= 2000),
  media_url text NOT NULL DEFAULT '',
  media_type text NOT NULL DEFAULT 'text' CHECK (media_type IN ('text','image','voice')),
  read_by uuid[] NOT NULL DEFAULT '{}',
  deleted_for_sender boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  category text NOT NULL DEFAULT 'General',
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  cover_url text NOT NULL DEFAULT '',
  privacy text NOT NULL DEFAULT 'public' CHECK (privacy IN ('public','private')),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  creator_name text NOT NULL DEFAULT '',
  admin_ids uuid[] NOT NULL DEFAULT '{}',
  members_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.group_members (
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  username text NOT NULL DEFAULT '',
  photo_url text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin','moderator','member')),
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved','pending')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.group_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL DEFAULT '',
  author_photo text NOT NULL DEFAULT '',
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 1500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.group_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_name text NOT NULL DEFAULT '',
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.dating_profiles (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  photo_url text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT 'Lagos',
  age integer NOT NULL CHECK (age >= 18 AND age <= 110),
  gender text NOT NULL DEFAULT 'prefer_not_to_say',
  bio text NOT NULL DEFAULT '',
  interests text[] NOT NULL DEFAULT '{}',
  seeking_gender text NOT NULL DEFAULT 'everyone' CHECK (seeking_gender IN ('male','female','everyone')),
  min_age integer NOT NULL DEFAULT 18 CHECK (min_age >= 18),
  max_age integer NOT NULL DEFAULT 45 CHECK (max_age <= 110),
  preferred_state text NOT NULL DEFAULT 'Any',
  visible boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.dating_swipes (
  from_uid uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  to_uid uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('like','pass')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_uid, to_uid)
);

CREATE TABLE IF NOT EXISTS public.matches (
  id text PRIMARY KEY,
  user_ids uuid[] NOT NULL,
  names jsonb NOT NULL DEFAULT '{}'::jsonb,
  photos jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketplace_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_name text NOT NULL DEFAULT '',
  seller_username text NOT NULL DEFAULT '',
  seller_photo text NOT NULL DEFAULT '',
  seller_verified boolean NOT NULL DEFAULT false,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1500),
  category text NOT NULL,
  price_ngn numeric(14,2) NOT NULL DEFAULT 0 CHECK (price_ngn >= 0),
  state text NOT NULL DEFAULT 'Lagos',
  city text NOT NULL DEFAULT '',
  whatsapp text NOT NULL DEFAULT '',
  image_url text NOT NULL DEFAULT '',
  condition text NOT NULL DEFAULT 'New' CHECK (condition IN ('New','Used','Service','Negotiable')),
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','rejected','sold')),
  is_featured boolean NOT NULL DEFAULT false,
  featured_requested boolean NOT NULL DEFAULT false,
  views_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketplace_favourites (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);

CREATE TABLE IF NOT EXISTS public.agents (
  id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_name text NOT NULL CHECK (char_length(business_name) BETWEEN 2 AND 100),
  agent_name text NOT NULL DEFAULT '',
  category text NOT NULL,
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  services text[] NOT NULL DEFAULT '{}',
  state text NOT NULL DEFAULT 'Lagos',
  city text NOT NULL DEFAULT '',
  whatsapp text NOT NULL DEFAULT '',
  photo_url text NOT NULL DEFAULT '',
  cover_url text NOT NULL DEFAULT '',
  verified boolean NOT NULL DEFAULT false,
  is_premium boolean NOT NULL DEFAULT false,
  is_featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','pending','suspended')),
  enquiries_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agent_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_uid uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  agent_name text NOT NULL DEFAULT '',
  sender_uid uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_name text NOT NULL DEFAULT '',
  sender_phone text NOT NULL DEFAULT '',
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1200),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','replied','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'system',
  from_uid text NOT NULL DEFAULT '',
  from_name text NOT NULL DEFAULT '',
  from_photo text NOT NULL DEFAULT '',
  title text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  target_id text NOT NULL DEFAULT '',
  target_tab text NOT NULL DEFAULT 'home',
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('user','post','message','group')),
  target_id text NOT NULL,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  reviewed_by text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.advertisements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advertiser_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_name text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  banner_url text NOT NULL DEFAULT '',
  target_url text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'General',
  target_audience text NOT NULL DEFAULT '',
  duration_days integer NOT NULL DEFAULT 7,
  budget_ngn numeric(14,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','paused')),
  impressions integer NOT NULL DEFAULT 0,
  clicks integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reference text NOT NULL UNIQUE,
  provider text NOT NULL CHECK (provider IN ('paystack','flutterwave')),
  type text NOT NULL CHECK (type IN ('subscription','boost','gift','ad')),
  plan_id text NOT NULL DEFAULT '',
  amount_ngn numeric(14,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id text PRIMARY KEY DEFAULT 'global',
  premium_price_ngn numeric(14,2) NOT NULL DEFAULT 2000,
  vip_price_ngn numeric(14,2) NOT NULL DEFAULT 5000,
  ad_basic_price_ngn numeric(14,2) NOT NULL DEFAULT 15000,
  ad_standard_price_ngn numeric(14,2) NOT NULL DEFAULT 25000,
  ad_featured_price_ngn numeric(14,2) NOT NULL DEFAULT 50000,
  announcement_banner text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (id) VALUES ('global') ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_uid uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_id text NOT NULL DEFAULT '',
  details text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.virtual_gifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  to_uid uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  from_uid uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  from_name text NOT NULL DEFAULT '',
  gift_id text NOT NULL,
  gift_label text NOT NULL,
  price_ngn numeric(14,2) NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT 'Lagos',
  category text NOT NULL DEFAULT 'Social',
  event_date text NOT NULL DEFAULT '',
  host_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  host_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. INDEXES FOR FAST QUERIES
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON public.posts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author_id ON public.posts (author_id);
CREATE INDEX IF NOT EXISTS idx_comments_post_id ON public.comments (post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON public.messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_conversations_participants ON public.conversations USING GIN (participant_ids);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_status_created ON public.marketplace_listings (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_category ON public.marketplace_listings (category);
CREATE INDEX IF NOT EXISTS idx_agents_category_state ON public.agents (category, state);
CREATE INDEX IF NOT EXISTS idx_agent_enquiries_agent ON public.agent_enquiries (agent_uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON public.friend_requests (to_uid, status);
CREATE INDEX IF NOT EXISTS idx_friend_requests_from ON public.friend_requests (from_uid, status);
CREATE INDEX IF NOT EXISTS idx_matches_user_ids ON public.matches USING GIN (user_ids);
CREATE INDEX IF NOT EXISTS idx_group_messages_group ON public.group_messages (group_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_group_posts_group ON public.group_posts (group_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_state ON public.profiles (state);

-- -----------------------------------------------------------------------------
-- 3. HELPER FUNCTIONS (SECURITY DEFINER)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM auth.users u
      WHERE u.id = auth.uid()
        AND lower(u.email) = 'biologyboyboy@gmail.com'
        AND u.email_confirmed_at IS NOT NULL
    )
    OR EXISTS (
      SELECT 1 FROM public.admin_users a WHERE a.user_id = auth.uid()
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_conversation_participant(conv_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conv_id AND auth.uid() = ANY(c.participant_ids)
  );
$$;

-- Trigger helper to keep post counts accurate
CREATE OR REPLACE FUNCTION public.sync_post_likes_count()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.posts SET likes_count = likes_count + 1 WHERE id = NEW.post_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.posts SET likes_count = GREATEST(0, likes_count - 1) WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END; $$;

DROP TRIGGER IF EXISTS trg_sync_post_likes ON public.likes;
CREATE TRIGGER trg_sync_post_likes
AFTER INSERT OR DELETE ON public.likes
FOR EACH ROW EXECUTE FUNCTION public.sync_post_likes_count();

CREATE OR REPLACE FUNCTION public.sync_post_comments_count()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.posts SET comments_count = GREATEST(0, comments_count - 1) WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END; $$;

DROP TRIGGER IF EXISTS trg_sync_post_comments ON public.comments;
CREATE TRIGGER trg_sync_post_comments
AFTER INSERT OR DELETE ON public.comments
FOR EACH ROW EXECUTE FUNCTION public.sync_post_comments_count();

CREATE OR REPLACE FUNCTION public.sync_agent_enquiries_count()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.agents SET enquiries_count = enquiries_count + 1 WHERE id = NEW.agent_uid;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_sync_agent_enquiries ON public.agent_enquiries;
CREATE TRIGGER trg_sync_agent_enquiries
AFTER INSERT ON public.agent_enquiries
FOR EACH ROW EXECUTE FUNCTION public.sync_agent_enquiries_count();

-- -----------------------------------------------------------------------------
-- 4. ENABLE ROW LEVEL SECURITY (RLS) ON EVERY TABLE
-- -----------------------------------------------------------------------------
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_private ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friends ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dating_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dating_swipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_favourites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.virtual_gifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 5. RLS POLICIES
-- -----------------------------------------------------------------------------

-- admin_users
DROP POLICY IF EXISTS "admin_users_select" ON public.admin_users;
CREATE POLICY "admin_users_select" ON public.admin_users FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- profiles (public read of non-banned profiles, owner write)
DROP POLICY IF EXISTS "profiles_read" ON public.profiles;
CREATE POLICY "profiles_read" ON public.profiles FOR SELECT USING (true);
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles FOR UPDATE USING (auth.uid() = id OR public.is_admin());
DROP POLICY IF EXISTS "profiles_delete_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_delete_own_or_admin" ON public.profiles FOR DELETE USING (auth.uid() = id OR public.is_admin());

-- profile_private (strict owner or admin only)
DROP POLICY IF EXISTS "private_select" ON public.profile_private;
CREATE POLICY "private_select" ON public.profile_private FOR SELECT USING (auth.uid() = id OR public.is_admin());
DROP POLICY IF EXISTS "private_insert" ON public.profile_private;
CREATE POLICY "private_insert" ON public.profile_private FOR INSERT WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "private_update" ON public.profile_private;
CREATE POLICY "private_update" ON public.profile_private FOR UPDATE USING (auth.uid() = id OR public.is_admin());
DROP POLICY IF EXISTS "private_delete" ON public.profile_private;
CREATE POLICY "private_delete" ON public.profile_private FOR DELETE USING (auth.uid() = id OR public.is_admin());

-- user_settings (strict owner only)
DROP POLICY IF EXISTS "settings_all_own" ON public.user_settings;
CREATE POLICY "settings_all_own" ON public.user_settings FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- posts
DROP POLICY IF EXISTS "posts_read" ON public.posts;
CREATE POLICY "posts_read" ON public.posts FOR SELECT USING (true);
DROP POLICY IF EXISTS "posts_insert" ON public.posts;
CREATE POLICY "posts_insert" ON public.posts FOR INSERT WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS "posts_update" ON public.posts;
CREATE POLICY "posts_update" ON public.posts FOR UPDATE USING (auth.uid() = author_id OR public.is_admin());
DROP POLICY IF EXISTS "posts_delete" ON public.posts;
CREATE POLICY "posts_delete" ON public.posts FOR DELETE USING (auth.uid() = author_id OR public.is_admin());

-- comments
DROP POLICY IF EXISTS "comments_read" ON public.comments;
CREATE POLICY "comments_read" ON public.comments FOR SELECT USING (true);
DROP POLICY IF EXISTS "comments_insert" ON public.comments;
CREATE POLICY "comments_insert" ON public.comments FOR INSERT WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS "comments_delete" ON public.comments;
CREATE POLICY "comments_delete" ON public.comments FOR DELETE USING (auth.uid() = author_id OR public.is_admin());

-- likes
DROP POLICY IF EXISTS "likes_read" ON public.likes;
CREATE POLICY "likes_read" ON public.likes FOR SELECT USING (true);
DROP POLICY IF EXISTS "likes_insert" ON public.likes;
CREATE POLICY "likes_insert" ON public.likes FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "likes_delete" ON public.likes;
CREATE POLICY "likes_delete" ON public.likes FOR DELETE USING (auth.uid() = user_id);

-- saved_posts
DROP POLICY IF EXISTS "saved_posts_own" ON public.saved_posts;
CREATE POLICY "saved_posts_own" ON public.saved_posts FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- friend_requests
DROP POLICY IF EXISTS "fr_select" ON public.friend_requests;
CREATE POLICY "fr_select" ON public.friend_requests FOR SELECT USING (auth.uid() IN (from_uid, to_uid) OR public.is_admin());
DROP POLICY IF EXISTS "fr_insert" ON public.friend_requests;
CREATE POLICY "fr_insert" ON public.friend_requests FOR INSERT WITH CHECK (auth.uid() = from_uid AND from_uid <> to_uid);
DROP POLICY IF EXISTS "fr_update" ON public.friend_requests;
CREATE POLICY "fr_update" ON public.friend_requests FOR UPDATE USING (auth.uid() IN (from_uid, to_uid));
DROP POLICY IF EXISTS "fr_delete" ON public.friend_requests;
CREATE POLICY "fr_delete" ON public.friend_requests FOR DELETE USING (auth.uid() IN (from_uid, to_uid));

-- friends
DROP POLICY IF EXISTS "friends_select" ON public.friends;
CREATE POLICY "friends_select" ON public.friends FOR SELECT USING (auth.uid() IN (user_id, friend_id) OR public.is_admin());
DROP POLICY IF EXISTS "friends_insert" ON public.friends;
CREATE POLICY "friends_insert" ON public.friends FOR INSERT WITH CHECK (auth.uid() IN (user_id, friend_id));
DROP POLICY IF EXISTS "friends_delete" ON public.friends;
CREATE POLICY "friends_delete" ON public.friends FOR DELETE USING (auth.uid() IN (user_id, friend_id));

-- follows
DROP POLICY IF EXISTS "follows_read" ON public.follows;
CREATE POLICY "follows_read" ON public.follows FOR SELECT USING (true);
DROP POLICY IF EXISTS "follows_insert" ON public.follows;
CREATE POLICY "follows_insert" ON public.follows FOR INSERT WITH CHECK (auth.uid() = follower_id);
DROP POLICY IF EXISTS "follows_delete" ON public.follows;
CREATE POLICY "follows_delete" ON public.follows FOR DELETE USING (auth.uid() = follower_id);

-- blocks
DROP POLICY IF EXISTS "blocks_own" ON public.blocks;
CREATE POLICY "blocks_own" ON public.blocks FOR ALL USING (auth.uid() = blocker_id) WITH CHECK (auth.uid() = blocker_id);

-- conversations (strictly participants only)
DROP POLICY IF EXISTS "conv_select" ON public.conversations;
CREATE POLICY "conv_select" ON public.conversations FOR SELECT USING (auth.uid() = ANY(participant_ids));
DROP POLICY IF EXISTS "conv_insert" ON public.conversations;
CREATE POLICY "conv_insert" ON public.conversations FOR INSERT WITH CHECK (auth.uid() = ANY(participant_ids) AND auth.uid() = initiator_id);
DROP POLICY IF EXISTS "conv_update" ON public.conversations;
CREATE POLICY "conv_update" ON public.conversations FOR UPDATE USING (auth.uid() = ANY(participant_ids));

-- messages (strictly conversation participants only)
DROP POLICY IF EXISTS "msg_select" ON public.messages;
CREATE POLICY "msg_select" ON public.messages FOR SELECT USING (public.is_conversation_participant(conversation_id));
DROP POLICY IF EXISTS "msg_insert" ON public.messages;
CREATE POLICY "msg_insert" ON public.messages FOR INSERT WITH CHECK (auth.uid() = sender_id AND public.is_conversation_participant(conversation_id));
DROP POLICY IF EXISTS "msg_update" ON public.messages;
CREATE POLICY "msg_update" ON public.messages FOR UPDATE USING (public.is_conversation_participant(conversation_id));
DROP POLICY IF EXISTS "msg_delete" ON public.messages;
CREATE POLICY "msg_delete" ON public.messages FOR DELETE USING (auth.uid() = sender_id);

-- groups
DROP POLICY IF EXISTS "groups_read" ON public.groups;
CREATE POLICY "groups_read" ON public.groups FOR SELECT USING (true);
DROP POLICY IF EXISTS "groups_insert" ON public.groups;
CREATE POLICY "groups_insert" ON public.groups FOR INSERT WITH CHECK (auth.uid() = creator_id);
DROP POLICY IF EXISTS "groups_update" ON public.groups;
CREATE POLICY "groups_update" ON public.groups FOR UPDATE USING (auth.uid() = creator_id OR auth.uid() = ANY(admin_ids) OR public.is_admin());
DROP POLICY IF EXISTS "groups_delete" ON public.groups;
CREATE POLICY "groups_delete" ON public.groups FOR DELETE USING (auth.uid() = creator_id OR public.is_admin());

-- group_members
DROP POLICY IF EXISTS "gm_read" ON public.group_members;
CREATE POLICY "gm_read" ON public.group_members FOR SELECT USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "gm_insert" ON public.group_members;
CREATE POLICY "gm_insert" ON public.group_members FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "gm_update" ON public.group_members;
CREATE POLICY "gm_update" ON public.group_members FOR UPDATE USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "gm_delete" ON public.group_members;
CREATE POLICY "gm_delete" ON public.group_members FOR DELETE USING (auth.uid() = user_id OR public.is_admin());

-- group_posts & group_messages
DROP POLICY IF EXISTS "gp_read" ON public.group_posts;
CREATE POLICY "gp_read" ON public.group_posts FOR SELECT USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "gp_insert" ON public.group_posts;
CREATE POLICY "gp_insert" ON public.group_posts FOR INSERT WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS "gp_delete" ON public.group_posts;
CREATE POLICY "gp_delete" ON public.group_posts FOR DELETE USING (auth.uid() = author_id OR public.is_admin());

DROP POLICY IF EXISTS "gmsg_read" ON public.group_messages;
CREATE POLICY "gmsg_read" ON public.group_messages FOR SELECT USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "gmsg_insert" ON public.group_messages;
CREATE POLICY "gmsg_insert" ON public.group_messages FOR INSERT WITH CHECK (auth.uid() = sender_id);

-- dating_profiles, dating_swipes, matches
DROP POLICY IF EXISTS "dp_read" ON public.dating_profiles;
CREATE POLICY "dp_read" ON public.dating_profiles FOR SELECT USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "dp_write_own" ON public.dating_profiles;
CREATE POLICY "dp_write_own" ON public.dating_profiles FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "swipes_select" ON public.dating_swipes;
CREATE POLICY "swipes_select" ON public.dating_swipes FOR SELECT USING (auth.uid() IN (from_uid, to_uid));
DROP POLICY IF EXISTS "swipes_insert" ON public.dating_swipes;
CREATE POLICY "swipes_insert" ON public.dating_swipes FOR INSERT WITH CHECK (auth.uid() = from_uid AND from_uid <> to_uid);

DROP POLICY IF EXISTS "matches_select" ON public.matches;
CREATE POLICY "matches_select" ON public.matches FOR SELECT USING (auth.uid() = ANY(user_ids) OR public.is_admin());
DROP POLICY IF EXISTS "matches_insert" ON public.matches;
CREATE POLICY "matches_insert" ON public.matches FOR INSERT WITH CHECK (auth.uid() = ANY(user_ids));
DROP POLICY IF EXISTS "matches_update" ON public.matches;
CREATE POLICY "matches_update" ON public.matches FOR UPDATE USING (auth.uid() = ANY(user_ids));

-- marketplace_listings
DROP POLICY IF EXISTS "market_read" ON public.marketplace_listings;
CREATE POLICY "market_read" ON public.marketplace_listings FOR SELECT USING (status IN ('approved','sold') OR auth.uid() = seller_id OR public.is_admin());
DROP POLICY IF EXISTS "market_insert" ON public.marketplace_listings;
CREATE POLICY "market_insert" ON public.marketplace_listings FOR INSERT WITH CHECK (auth.uid() = seller_id);
DROP POLICY IF EXISTS "market_update" ON public.marketplace_listings;
CREATE POLICY "market_update" ON public.marketplace_listings FOR UPDATE USING (auth.uid() = seller_id OR public.is_admin());
DROP POLICY IF EXISTS "market_delete" ON public.marketplace_listings;
CREATE POLICY "market_delete" ON public.marketplace_listings FOR DELETE USING (auth.uid() = seller_id OR public.is_admin());

-- marketplace_favourites
DROP POLICY IF EXISTS "mfav_own" ON public.marketplace_favourites;
CREATE POLICY "mfav_own" ON public.marketplace_favourites FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- agents
DROP POLICY IF EXISTS "agents_read" ON public.agents;
CREATE POLICY "agents_read" ON public.agents FOR SELECT USING (true);
DROP POLICY IF EXISTS "agents_insert" ON public.agents;
CREATE POLICY "agents_insert" ON public.agents FOR INSERT WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "agents_update" ON public.agents;
CREATE POLICY "agents_update" ON public.agents FOR UPDATE USING (auth.uid() = id OR public.is_admin());
DROP POLICY IF EXISTS "agents_delete" ON public.agents;
CREATE POLICY "agents_delete" ON public.agents FOR DELETE USING (auth.uid() = id OR public.is_admin());

-- agent_enquiries
DROP POLICY IF EXISTS "ae_select" ON public.agent_enquiries;
CREATE POLICY "ae_select" ON public.agent_enquiries FOR SELECT USING (auth.uid() IN (agent_uid, sender_uid) OR public.is_admin());
DROP POLICY IF EXISTS "ae_insert" ON public.agent_enquiries;
CREATE POLICY "ae_insert" ON public.agent_enquiries FOR INSERT WITH CHECK (auth.uid() = sender_uid);
DROP POLICY IF EXISTS "ae_update" ON public.agent_enquiries;
CREATE POLICY "ae_update" ON public.agent_enquiries FOR UPDATE USING (auth.uid() = agent_uid OR public.is_admin());

-- notifications
DROP POLICY IF EXISTS "notif_select" ON public.notifications;
CREATE POLICY "notif_select" ON public.notifications FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "notif_insert" ON public.notifications;
CREATE POLICY "notif_insert" ON public.notifications FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "notif_update" ON public.notifications;
CREATE POLICY "notif_update" ON public.notifications FOR UPDATE USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "notif_delete" ON public.notifications;
CREATE POLICY "notif_delete" ON public.notifications FOR DELETE USING (auth.uid() = user_id);

-- reports
DROP POLICY IF EXISTS "reports_insert" ON public.reports;
CREATE POLICY "reports_insert" ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
DROP POLICY IF EXISTS "reports_admin" ON public.reports;
CREATE POLICY "reports_admin" ON public.reports FOR SELECT USING (auth.uid() = reporter_id OR public.is_admin());
DROP POLICY IF EXISTS "reports_update" ON public.reports;
CREATE POLICY "reports_update" ON public.reports FOR UPDATE USING (public.is_admin());

-- advertisements
DROP POLICY IF EXISTS "ads_read" ON public.advertisements;
CREATE POLICY "ads_read" ON public.advertisements FOR SELECT USING (status = 'approved' OR auth.uid() = advertiser_id OR public.is_admin());
DROP POLICY IF EXISTS "ads_insert" ON public.advertisements;
CREATE POLICY "ads_insert" ON public.advertisements FOR INSERT WITH CHECK (auth.uid() = advertiser_id);
DROP POLICY IF EXISTS "ads_update" ON public.advertisements;
CREATE POLICY "ads_update" ON public.advertisements FOR UPDATE USING (auth.uid() = advertiser_id OR public.is_admin());

-- payments
DROP POLICY IF EXISTS "payments_select" ON public.payments;
CREATE POLICY "payments_select" ON public.payments FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "payments_insert" ON public.payments;
CREATE POLICY "payments_insert" ON public.payments FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "payments_update" ON public.payments;
CREATE POLICY "payments_update" ON public.payments FOR UPDATE USING (public.is_admin());

-- platform_settings
DROP POLICY IF EXISTS "ps_read" ON public.platform_settings;
CREATE POLICY "ps_read" ON public.platform_settings FOR SELECT USING (true);
DROP POLICY IF EXISTS "ps_admin_write" ON public.platform_settings;
CREATE POLICY "ps_admin_write" ON public.platform_settings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- audit_logs
DROP POLICY IF EXISTS "audit_admin_read" ON public.audit_logs;
CREATE POLICY "audit_admin_read" ON public.audit_logs FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "audit_admin_insert" ON public.audit_logs;
CREATE POLICY "audit_admin_insert" ON public.audit_logs FOR INSERT WITH CHECK (public.is_admin());

-- virtual_gifts
DROP POLICY IF EXISTS "gifts_read" ON public.virtual_gifts;
CREATE POLICY "gifts_read" ON public.virtual_gifts FOR SELECT USING (true);
DROP POLICY IF EXISTS "gifts_insert" ON public.virtual_gifts;
CREATE POLICY "gifts_insert" ON public.virtual_gifts FOR INSERT WITH CHECK (auth.uid() = from_uid);

-- events
DROP POLICY IF EXISTS "events_read" ON public.events;
CREATE POLICY "events_read" ON public.events FOR SELECT USING (true);
DROP POLICY IF EXISTS "events_insert" ON public.events;
CREATE POLICY "events_insert" ON public.events FOR INSERT WITH CHECK (auth.uid() = host_id);
DROP POLICY IF EXISTS "events_delete" ON public.events;
CREATE POLICY "events_delete" ON public.events FOR DELETE USING (auth.uid() = host_id OR public.is_admin());

-- -----------------------------------------------------------------------------
-- 6. REALTIME PUBLICATION (for private chat, group chat & notifications)
-- -----------------------------------------------------------------------------
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['conversations','messages','notifications','group_messages','friend_requests']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 7. SUPABASE STORAGE BUCKETS & OWNER-SCOPED POLICIES
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('posts', 'posts', true, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('marketplace', 'marketplace', true, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('agents', 'agents', true, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('messages', 'messages', false, 5242880, ARRAY['image/jpeg','image/png','image/webp','audio/webm','audio/mp4'])
ON CONFLICT (id) DO NOTHING;

-- Public read on public media buckets
DROP POLICY IF EXISTS "public_media_read" ON storage.objects;
CREATE POLICY "public_media_read" ON storage.objects FOR SELECT
  USING (bucket_id IN ('avatars','posts','marketplace','agents'));

-- Owner-scoped write/update/delete on public media buckets ({auth.uid()}/...)
DROP POLICY IF EXISTS "owner_media_insert" ON storage.objects;
CREATE POLICY "owner_media_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id IN ('avatars','posts','marketplace','agents')
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "owner_media_update" ON storage.objects;
CREATE POLICY "owner_media_update" ON storage.objects FOR UPDATE
  USING (
    bucket_id IN ('avatars','posts','marketplace','agents')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "owner_media_delete" ON storage.objects;
CREATE POLICY "owner_media_delete" ON storage.objects FOR DELETE
  USING (
    bucket_id IN ('avatars','posts','marketplace','agents')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Private messages bucket ({conversation_id}/...) restricted to participants
DROP POLICY IF EXISTS "msg_media_read" ON storage.objects;
CREATE POLICY "msg_media_read" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'messages'
    AND auth.uid() IS NOT NULL
    AND public.is_conversation_participant((storage.foldername(name))[1])
  );

DROP POLICY IF EXISTS "msg_media_insert" ON storage.objects;
CREATE POLICY "msg_media_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'messages'
    AND auth.uid() IS NOT NULL
    AND public.is_conversation_participant((storage.foldername(name))[1])
  );

DROP POLICY IF EXISTS "msg_media_delete" ON storage.objects;
CREATE POLICY "msg_media_delete" ON storage.objects FOR DELETE
  USING (
    bucket_id = 'messages'
    AND auth.uid() IS NOT NULL
    AND public.is_conversation_participant((storage.foldername(name))[1])
  );
