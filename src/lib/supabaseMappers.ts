import type {
  Advertisement,
  AgentEnquiry,
  AgentProfile,
  AppNotification,
  ChatMessage,
  CommunityEvent,
  CommunityGroup,
  Conversation,
  DatingProfile,
  FriendRequest,
  GroupMember,
  GroupMessage,
  GroupPost,
  MarketProduct,
  MatchRecord,
  MembershipTier,
  PlatformSettings,
  Post,
  PostComment,
  PaymentRecord,
  SafetyReport,
  UserPrivate,
  UserProfile,
  UserSettings,
} from '../types';

type Row = Record<string, any>;

export const mapProfile = (r: Row): UserProfile => ({
  uid: r.id,
  displayName: r.display_name ?? '',
  username: r.username ?? '',
  photoURL: r.photo_url ?? '',
  coverURL: r.cover_url ?? '',
  bio: r.bio ?? '',
  state: r.state ?? 'Lagos',
  city: r.city ?? '',
  gender: r.gender ?? 'prefer_not_to_say',
  age: typeof r.age === 'number' ? r.age : undefined,
  relationshipIntent: r.relationship_intent ?? '',
  isFeatured: Boolean(r.is_featured),
  interests: Array.isArray(r.interests) ? r.interests : [],
  verified: Boolean(r.verified),
  membershipTier: (r.membership_tier ?? 'free') as MembershipTier,
  isPrivate: Boolean(r.is_private),
  showOnline: r.show_online !== false,
  showProfileViews: r.show_profile_views !== false,
  isOnline: Boolean(r.is_online),
  lastSeenAt: r.last_seen_at ?? null,
  followersCount: Number(r.followers_count ?? 0),
  followingCount: Number(r.following_count ?? 0),
  friendsCount: Number(r.friends_count ?? 0),
  profileViewsCount: Number(r.profile_views_count ?? 0),
  boostCredits: Number(r.boost_credits ?? 0),
  datingOptIn: Boolean(r.dating_opt_in),
  isSuspended: Boolean(r.is_suspended),
  isBanned: Boolean(r.is_banned),
  banReason: r.ban_reason ?? '',
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});

export const mapPrivate = (r: Row): UserPrivate => ({
  uid: r.id,
  email: r.email ?? '',
  dateOfBirth: r.date_of_birth ?? '',
  phone: r.phone ?? '',
  accountStatus: r.account_status ?? 'active',
  appealNote: r.appeal_note ?? '',
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});

export const mapSettings = (r: Row): UserSettings => ({
  uid: r.id,
  notifyFriendRequests: r.notify_friend_requests !== false,
  notifyMessages: r.notify_messages !== false,
  notifyLikesComments: r.notify_likes_comments !== false,
  notifyMatches: r.notify_matches !== false,
  notifyGroups: r.notify_groups !== false,
  notifyAnnouncements: r.notify_announcements !== false,
  updatedAt: r.updated_at ?? null,
});

export const mapPost = (r: Row): Post => ({
  id: r.id,
  authorId: r.author_id,
  authorName: r.author_name ?? '',
  authorUsername: r.author_username ?? '',
  authorPhoto: r.author_photo ?? '',
  authorVerified: Boolean(r.author_verified),
  authorTier: (r.author_tier ?? 'free') as MembershipTier,
  content: r.content ?? '',
  mediaUrl: r.media_url ?? '',
  mediaType: r.media_type ?? 'none',
  category: r.category ?? 'General',
  likesCount: Number(r.likes_count ?? 0),
  commentsCount: Number(r.comments_count ?? 0),
  sharesCount: Number(r.shares_count ?? 0),
  isSponsored: Boolean(r.is_sponsored),
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});

export const mapComment = (r: Row): PostComment => ({
  id: r.id,
  postId: r.post_id,
  authorId: r.author_id,
  authorName: r.author_name ?? '',
  authorUsername: r.author_username ?? '',
  authorPhoto: r.author_photo ?? '',
  content: r.content ?? '',
  parentId: r.parent_id ?? '',
  createdAt: r.created_at ?? null,
});

export const mapFriendRequest = (r: Row): FriendRequest => ({
  id: r.id,
  fromUid: r.from_uid,
  toUid: r.to_uid,
  fromName: r.from_name ?? '',
  fromUsername: r.from_username ?? '',
  fromPhoto: r.from_photo ?? '',
  status: r.status ?? 'pending',
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});

export const mapConversation = (r: Row): Conversation => ({
  id: r.id,
  participantIds: Array.isArray(r.participant_ids) ? r.participant_ids : [],
  participantNames: r.participant_names ?? {},
  participantPhotos: r.participant_photos ?? {},
  initiatorId: r.initiator_id ?? '',
  requestStatus: r.request_status ?? 'accepted',
  lastMessage: r.last_message ?? '',
  lastSenderId: r.last_sender_id ?? '',
  lastMessageAt: r.last_message_at ?? null,
  unreadBy: r.unread_by ?? {},
  typingBy: r.typing_by ?? {},
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});

export const mapMessage = (r: Row): ChatMessage => ({
  id: r.id,
  conversationId: r.conversation_id,
  senderId: r.sender_id,
  text: r.text ?? '',
  mediaUrl: r.media_url ?? '',
  mediaType: r.media_type ?? 'text',
  readBy: Array.isArray(r.read_by) ? r.read_by : [],
  deletedForSender: Boolean(r.deleted_for_sender),
  createdAt: r.created_at ?? null,
});

export const mapGroup = (r: Row): CommunityGroup => ({
  id: r.id,
  name: r.name ?? '',
  category: r.category ?? 'General',
  description: r.description ?? '',
  coverUrl: r.cover_url ?? '',
  privacy: r.privacy ?? 'public',
  creatorId: r.creator_id,
  creatorName: r.creator_name ?? '',
  adminIds: Array.isArray(r.admin_ids) ? r.admin_ids : [],
  membersCount: Number(r.members_count ?? 1),
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});

export const mapGroupMember = (r: Row): GroupMember => ({
  uid: r.user_id,
  displayName: r.display_name ?? '',
  username: r.username ?? '',
  photoURL: r.photo_url ?? '',
  role: r.role ?? 'member',
  status: r.status ?? 'approved',
  joinedAt: r.joined_at ?? null,
});

export const mapGroupPost = (r: Row): GroupPost => ({
  id: r.id,
  groupId: r.group_id,
  authorId: r.author_id,
  authorName: r.author_name ?? '',
  authorPhoto: r.author_photo ?? '',
  content: r.content ?? '',
  createdAt: r.created_at ?? null,
});

export const mapGroupMessage = (r: Row): GroupMessage => ({
  id: r.id,
  groupId: r.group_id,
  senderId: r.sender_id,
  senderName: r.sender_name ?? '',
  text: r.text ?? '',
  createdAt: r.created_at ?? null,
});

export const mapDatingProfile = (r: Row): DatingProfile => ({
  uid: r.id,
  displayName: r.display_name ?? '',
  photoURL: r.photo_url ?? '',
  state: r.state ?? 'Lagos',
  age: Number(r.age ?? 18),
  gender: r.gender ?? 'prefer_not_to_say',
  bio: r.bio ?? '',
  interests: Array.isArray(r.interests) ? r.interests : [],
  seekingGender: r.seeking_gender ?? 'everyone',
  minAge: Number(r.min_age ?? 18),
  maxAge: Number(r.max_age ?? 45),
  preferredState: r.preferred_state ?? 'Any',
  visible: r.visible !== false,
  updatedAt: r.updated_at ?? null,
});

export const mapMatch = (r: Row): MatchRecord => ({
  id: r.id,
  userIds: Array.isArray(r.user_ids) ? r.user_ids : [],
  names: r.names ?? {},
  photos: r.photos ?? {},
  active: r.active !== false,
  createdAt: r.created_at ?? null,
});

export const mapNotification = (r: Row): AppNotification => ({
  id: r.id,
  userId: r.user_id,
  type: r.type ?? 'system',
  fromUid: r.from_uid ?? '',
  fromName: r.from_name ?? '',
  fromPhoto: r.from_photo ?? '',
  title: r.title ?? '',
  body: r.body ?? '',
  targetId: r.target_id ?? '',
  targetTab: r.target_tab ?? 'home',
  read: Boolean(r.read),
  createdAt: r.created_at ?? null,
});

export const mapAd = (r: Row): Advertisement => ({
  id: r.id,
  advertiserId: r.advertiser_id,
  businessName: r.business_name ?? '',
  title: r.title ?? '',
  description: r.description ?? '',
  bannerUrl: r.banner_url ?? '',
  targetUrl: r.target_url ?? '',
  category: r.category ?? 'General',
  targetAudience: r.target_audience ?? '',
  durationDays: Number(r.duration_days ?? 7),
  budgetNgn: Number(r.budget_ngn ?? 0),
  status: r.status ?? 'pending',
  impressions: Number(r.impressions ?? 0),
  clicks: Number(r.clicks ?? 0),
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});

export const mapReport = (r: Row): SafetyReport => ({
  id: r.id,
  reporterId: r.reporter_id,
  targetType: r.target_type ?? 'user',
  targetId: r.target_id ?? '',
  reason: r.reason ?? '',
  details: r.details ?? '',
  status: r.status ?? 'open',
  reviewedBy: r.reviewed_by ?? '',
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});

export const mapPlatformSettings = (r: Row): PlatformSettings => ({
  premiumPriceNgn: Number(r.premium_price_ngn ?? 2000),
  vipPriceNgn: Number(r.vip_price_ngn ?? 5000),
  adBasicPriceNgn: Number(r.ad_basic_price_ngn ?? 15000),
  adStandardPriceNgn: Number(r.ad_standard_price_ngn ?? 25000),
  adFeaturedPriceNgn: Number(r.ad_featured_price_ngn ?? 50000),
  announcementBanner: r.announcement_banner ?? '',
  updatedAt: r.updated_at ?? null,
});

export const mapPayment = (r: Row): PaymentRecord => ({
  id: r.id,
  userId: r.user_id,
  reference: r.reference ?? '',
  provider: r.provider ?? 'paystack',
  type: r.type ?? 'subscription',
  planId: r.plan_id ?? '',
  amountNgn: Number(r.amount_ngn ?? 0),
  status: r.status ?? 'pending',
  createdAt: r.created_at ?? null,
});

export const mapEvent = (r: Row): CommunityEvent => ({
  id: r.id,
  title: r.title ?? '',
  description: r.description ?? '',
  location: r.location ?? '',
  state: r.state ?? 'Lagos',
  category: r.category ?? 'Social',
  eventDate: r.event_date ?? '',
  hostId: r.host_id,
  hostName: r.host_name ?? '',
  createdAt: r.created_at ?? null,
});

export const mapProduct = (r: Row): MarketProduct => ({
  id: r.id,
  sellerId: r.seller_id,
  sellerName: r.seller_name ?? '',
  sellerUsername: r.seller_username ?? '',
  sellerPhoto: r.seller_photo ?? '',
  sellerVerified: Boolean(r.seller_verified),
  title: r.title ?? '',
  description: r.description ?? '',
  category: r.category ?? 'Clothes and fashion',
  priceNgn: Number(r.price_ngn ?? 0),
  state: r.state ?? 'Lagos',
  city: r.city ?? '',
  whatsapp: r.whatsapp ?? '',
  imageUrl: r.image_url ?? '',
  condition: r.condition ?? 'New',
  status: r.status ?? 'approved',
  isFeatured: Boolean(r.is_featured),
  featuredRequested: Boolean(r.featured_requested),
  viewsCount: Number(r.views_count ?? 0),
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});

export const mapAgent = (r: Row): AgentProfile => ({
  uid: r.id,
  businessName: r.business_name ?? '',
  agentName: r.agent_name ?? '',
  category: r.category ?? 'Real estate agents',
  description: r.description ?? '',
  services: Array.isArray(r.services) ? r.services : [],
  state: r.state ?? 'Lagos',
  city: r.city ?? '',
  whatsapp: r.whatsapp ?? '',
  photoURL: r.photo_url ?? '',
  coverURL: r.cover_url ?? '',
  verified: Boolean(r.verified),
  isPremium: Boolean(r.is_premium),
  isFeatured: Boolean(r.is_featured),
  status: r.status ?? 'active',
  enquiriesCount: Number(r.enquiries_count ?? 0),
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});

export const mapAgentEnquiry = (r: Row): AgentEnquiry => ({
  id: r.id,
  agentUid: r.agent_uid,
  agentName: r.agent_name ?? '',
  senderUid: r.sender_uid,
  senderName: r.sender_name ?? '',
  senderPhone: r.sender_phone ?? '',
  message: r.message ?? '',
  status: r.status ?? 'new',
  createdAt: r.created_at ?? null,
  updatedAt: r.updated_at ?? null,
});
