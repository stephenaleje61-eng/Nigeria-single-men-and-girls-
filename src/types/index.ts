export type NavTab =
  | 'home'
  | 'singles'
  | 'explore'
  | 'messages'
  | 'friends'
  | 'matches'
  | 'communities'
  | 'market'
  | 'agents'
  | 'notifications'
  | 'premium'
  | 'advertise'
  | 'profile'
  | 'dashboard'
  | 'settings'
  | 'admin';

export type MembershipTier = 'free' | 'premium' | 'vip';

export type TimestampValue = string | number | { toDate: () => Date } | null;

export interface AppAuthUser {
  id: string;
  uid: string;
  email: string | null;
  emailVerified: boolean;
  photoURL: string | null;
  displayName: string | null;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  username: string;
  photoURL: string;
  coverURL: string;
  bio: string;
  state: string;
  city: string;
  gender: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  age?: number;
  relationshipIntent?: 'Serious relationship' | 'Marriage-minded' | 'Dating' | 'Friendship' | '';
  isFeatured?: boolean;
  interests: string[];
  verified: boolean;
  membershipTier: MembershipTier;
  isPrivate: boolean;
  showOnline: boolean;
  showProfileViews: boolean;
  isOnline: boolean;
  lastSeenAt?: TimestampValue;
  followersCount: number;
  followingCount: number;
  friendsCount: number;
  profileViewsCount: number;
  boostCredits: number;
  datingOptIn: boolean;
  isSuspended: boolean;
  isBanned: boolean;
  banReason: string;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface UserPrivate {
  uid: string;
  email: string;
  dateOfBirth: string;
  phone: string;
  accountStatus: 'active' | 'suspended' | 'banned' | 'appeal_pending';
  appealNote: string;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface UserSettings {
  uid: string;
  notifyFriendRequests: boolean;
  notifyMessages: boolean;
  notifyLikesComments: boolean;
  notifyMatches: boolean;
  notifyGroups: boolean;
  notifyAnnouncements: boolean;
  updatedAt?: TimestampValue;
}

export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhoto: string;
  authorVerified: boolean;
  authorTier: MembershipTier;
  content: string;
  mediaUrl: string;
  mediaType: 'none' | 'image' | 'video';
  category: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  isSponsored: boolean;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhoto: string;
  content: string;
  parentId: string;
  createdAt?: TimestampValue;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  fromUsername: string;
  fromPhoto: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  participantNames: Record<string, string>;
  participantPhotos: Record<string, string>;
  initiatorId: string;
  requestStatus: 'accepted' | 'pending' | 'declined';
  lastMessage: string;
  lastSenderId: string;
  lastMessageAt?: TimestampValue;
  unreadBy: Record<string, number>;
  typingBy: Record<string, boolean>;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  mediaUrl: string;
  mediaType: 'text' | 'image' | 'voice';
  readBy: string[];
  deletedForSender: boolean;
  createdAt?: TimestampValue;
}

export interface CommunityGroup {
  id: string;
  name: string;
  category: string;
  description: string;
  coverUrl: string;
  privacy: 'public' | 'private';
  creatorId: string;
  creatorName: string;
  adminIds: string[];
  membersCount: number;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface GroupMember {
  uid: string;
  displayName: string;
  username: string;
  photoURL: string;
  role: 'admin' | 'moderator' | 'member';
  status: 'approved' | 'pending';
  joinedAt?: TimestampValue;
}

export interface GroupPost {
  id: string;
  groupId: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  content: string;
  createdAt?: TimestampValue;
}

export interface GroupMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt?: TimestampValue;
}

export interface DatingProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  state: string;
  age: number;
  gender: string;
  bio: string;
  interests: string[];
  seekingGender: 'male' | 'female' | 'everyone';
  minAge: number;
  maxAge: number;
  preferredState: string;
  visible: boolean;
  updatedAt?: TimestampValue;
}

export interface MatchRecord {
  id: string;
  userIds: string[];
  names: Record<string, string>;
  photos: Record<string, string>;
  active: boolean;
  createdAt?: TimestampValue;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: 'friend_request' | 'friend_accepted' | 'message' | 'like' | 'comment' | 'follow' | 'match' | 'group' | 'gift' | 'announcement' | 'system';
  fromUid: string;
  fromName: string;
  fromPhoto: string;
  title: string;
  body: string;
  targetId: string;
  targetTab: string;
  read: boolean;
  createdAt?: TimestampValue;
}

export interface Advertisement {
  id: string;
  advertiserId: string;
  businessName: string;
  title: string;
  description: string;
  bannerUrl: string;
  targetUrl: string;
  category: string;
  targetAudience: string;
  durationDays: number;
  budgetNgn: number;
  status: 'pending' | 'approved' | 'rejected' | 'paused';
  impressions: number;
  clicks: number;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface SafetyReport {
  id: string;
  reporterId: string;
  targetType: 'user' | 'post' | 'message' | 'group';
  targetId: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  reviewedBy: string;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface PlatformSettings {
  premiumPriceNgn: number;
  vipPriceNgn: number;
  adBasicPriceNgn: number;
  adStandardPriceNgn: number;
  adFeaturedPriceNgn: number;
  announcementBanner: string;
  updatedAt?: TimestampValue;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  reference: string;
  provider: 'paystack' | 'flutterwave';
  type: 'subscription' | 'boost' | 'gift' | 'ad';
  planId: string;
  amountNgn: number;
  status: 'pending' | 'verified' | 'failed';
  createdAt?: TimestampValue;
}

export interface CommunityEvent {
  id: string;
  title: string;
  description: string;
  location: string;
  state: string;
  category: string;
  eventDate: string;
  hostId: string;
  hostName: string;
  createdAt?: TimestampValue;
}

export interface MarketProduct {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerUsername: string;
  sellerPhoto: string;
  sellerVerified: boolean;
  title: string;
  description: string;
  category: string;
  priceNgn: number;
  state: string;
  city: string;
  whatsapp: string;
  imageUrl: string;
  condition: 'New' | 'Used' | 'Service' | 'Negotiable';
  status: 'pending' | 'approved' | 'rejected' | 'sold';
  isFeatured: boolean;
  featuredRequested: boolean;
  viewsCount: number;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface AgentProfile {
  uid: string;
  businessName: string;
  agentName: string;
  category: string;
  description: string;
  services: string[];
  state: string;
  city: string;
  whatsapp: string;
  photoURL: string;
  coverURL: string;
  verified: boolean;
  isPremium: boolean;
  isFeatured: boolean;
  status: 'active' | 'pending' | 'suspended';
  enquiriesCount: number;
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}

export interface AgentEnquiry {
  id: string;
  agentUid: string;
  agentName: string;
  senderUid: string;
  senderName: string;
  senderPhone: string;
  message: string;
  status: 'new' | 'replied' | 'closed';
  createdAt?: TimestampValue;
  updatedAt?: TimestampValue;
}
