import type { Timestamp } from 'firebase/firestore';

export type NavTab =
  | 'home'
  | 'explore'
  | 'messages'
  | 'friends'
  | 'matches'
  | 'communities'
  | 'notifications'
  | 'premium'
  | 'advertise'
  | 'profile'
  | 'settings'
  | 'admin';

export type MembershipTier = 'free' | 'premium' | 'vip';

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
  interests: string[];
  verified: boolean;
  membershipTier: MembershipTier;
  isPrivate: boolean;
  showOnline: boolean;
  showProfileViews: boolean;
  isOnline: boolean;
  lastSeenAt?: Timestamp | null;
  followersCount: number;
  followingCount: number;
  friendsCount: number;
  profileViewsCount: number;
  boostCredits: number;
  datingOptIn: boolean;
  isSuspended: boolean;
  isBanned: boolean;
  banReason: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserPrivate {
  uid: string;
  email: string;
  dateOfBirth: string;
  phone: string;
  accountStatus: 'active' | 'suspended' | 'banned' | 'appeal_pending';
  appealNote: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserSettings {
  uid: string;
  notifyFriendRequests: boolean;
  notifyMessages: boolean;
  notifyLikesComments: boolean;
  notifyMatches: boolean;
  notifyGroups: boolean;
  notifyAnnouncements: boolean;
  updatedAt?: Timestamp | null;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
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
  createdAt?: Timestamp | null;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  fromUsername: string;
  fromPhoto: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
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
  lastMessageAt?: Timestamp | null;
  unreadBy: Record<string, number>;
  typingBy: Record<string, boolean>;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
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
  createdAt?: Timestamp | null;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface GroupMember {
  uid: string;
  displayName: string;
  username: string;
  photoURL: string;
  role: 'admin' | 'moderator' | 'member';
  status: 'approved' | 'pending';
  joinedAt?: Timestamp | null;
}

export interface GroupPost {
  id: string;
  groupId: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  content: string;
  createdAt?: Timestamp | null;
}

export interface GroupMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt?: Timestamp | null;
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
  updatedAt?: Timestamp | null;
}

export interface MatchRecord {
  id: string;
  userIds: string[];
  names: Record<string, string>;
  photos: Record<string, string>;
  active: boolean;
  createdAt?: Timestamp | null;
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
  createdAt?: Timestamp | null;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PlatformSettings {
  premiumPriceNgn: number;
  vipPriceNgn: number;
  adBasicPriceNgn: number;
  adStandardPriceNgn: number;
  adFeaturedPriceNgn: number;
  announcementBanner: string;
  updatedAt?: Timestamp | null;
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
  createdAt?: Timestamp | null;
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
  createdAt?: Timestamp | null;
}
