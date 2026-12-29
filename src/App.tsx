import React, { useEffect, useState } from 'react';
import {
  Bell,
  Compass,
  Crown,
  Heart,
  Home,
  Megaphone,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Users,
  UsersRound,
} from 'lucide-react';
import { collection, doc, getDoc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from './lib/firebase';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NGCLogo } from './components/NGCLogo';
import { Avatar } from './components/Avatar';
import { LandingPage } from './components/LandingPage';
import { AuthModal } from './components/AuthModal';
import { LegalModal, type LegalDocType } from './components/LegalModal';
import { OfflineIndicator } from './components/PWAInstall';
import type { NavTab, PlatformSettings, UserProfile } from './types';

import { FeedView } from './views/FeedView';
import { ExploreView } from './views/ExploreView';
import { MessagesView } from './views/MessagesView';
import { FriendsView } from './views/FriendsView';
import { MatchesView } from './views/MatchesView';
import { CommunitiesView } from './views/CommunitiesView';
import { NotificationsView } from './views/NotificationsView';
import { PremiumView } from './views/PremiumView';
import { AdvertiseView } from './views/AdvertiseView';
import { ProfileView } from './views/ProfileView';
import { SettingsView } from './views/SettingsView';
import { AdminDashboardView } from './views/AdminDashboardView';

const AppShell: React.FC = () => {
  const { user, profile, authReady, needsOnboarding, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [viewingProfileUid, setViewingProfileUid] = useState<string | null>(null);
  const [messageTarget, setMessageTarget] = useState<Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'> | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    getDoc(doc(db, 'platform_settings', 'global'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as PlatformSettings;
          setAnnouncement(data.announcementBanner || '');
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setUnreadNotifications(0);
      return;
    }
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', user.uid),
      where('read', '==', false),
      limit(25)
    );
    return onSnapshot(
      q,
      (snap) => setUnreadNotifications(snap.size),
      () => setUnreadNotifications(0)
    );
  }, [user]);

  const navigate = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === 'profile') setViewingProfileUid(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleViewProfile = (uid: string) => {
    setViewingProfileUid(uid);
    setActiveTab('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartMessage = (target: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'>) => {
    setMessageTarget(target);
    setActiveTab('messages');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F7F5] dark:bg-[#071612] gap-4">
        <NGCLogo />
        <p className="text-xs text-[#6B8279]">Loading your connection…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LandingPage onOpenAuth={(mode) => setAuthModalMode(mode)} onOpenLegal={setLegalDoc} />
        {authModalMode && (
          <AuthModal initialMode={authModalMode} onClose={() => setAuthModalMode(null)} />
        )}
        {legalDoc && <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />}
        <OfflineIndicator />
      </>
    );
  }

  if (needsOnboarding) {
    return (
      <>
        <div className="min-h-screen bg-[#092B23]" />
        <AuthModal onboardingOnly />
        <OfflineIndicator />
      </>
    );
  }

  if (profile?.isBanned) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7F5] dark:bg-[#071612] p-6">
        <div className="max-w-md w-full rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#0D231C] p-6 text-center space-y-3">
          <h1 className="font-display text-xl font-bold text-red-700 dark:text-red-400">Account Suspended</h1>
          <p className="text-sm text-[#4A6158] dark:text-[#A3BEB3]">
            {profile.banReason || 'Your account was suspended for violating community safety guidelines.'}
          </p>
        </div>
      </div>
    );
  }

  const navItems: Array<{ key: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'explore', label: 'Explore', icon: Compass },
    { key: 'messages', label: 'Messages', icon: MessageSquare },
    { key: 'friends', label: 'Friends', icon: Users },
    { key: 'matches', label: 'Matches', icon: Heart },
    { key: 'communities', label: 'Communities', icon: UsersRound },
    { key: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
    { key: 'premium', label: 'Premium', icon: Crown },
    { key: 'advertise', label: 'Advertise', icon: Megaphone },
    { key: 'profile', label: 'My Profile', icon: User },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];
  if (isAdmin) {
    navItems.push({ key: 'admin', label: 'Admin', icon: ShieldCheck });
  }

  const mobileTabs: Array<{ key: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'explore', label: 'Explore', icon: Compass },
    { key: 'messages', label: 'Chats', icon: MessageSquare },
    { key: 'communities', label: 'Groups', icon: UsersRound },
    { key: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen bg-[#F4F7F5] dark:bg-[#071612] text-[#172B24] dark:text-[#EDF4F0]">
      {/* Compact Top App Header */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#DCE5DF] dark:border-[#19332A] bg-white/95 dark:bg-[#092B23]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <button type="button" onClick={() => navigate('home')} className="cursor-pointer whitespace-nowrap shrink-0">
            <NGCLogo compact />
            <span className="ml-2 hidden sm:inline font-display font-bold tracking-tight text-sm text-[#092B23] dark:text-white">
              NAIJA GUYS CONNECT
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('notifications')}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg text-[#4A6158] dark:text-[#B9CFC6] hover:bg-[#EDF2EF] dark:hover:bg-[#13382D] cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#D4AF37]" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#4A6158] dark:text-[#B9CFC6] hover:bg-[#EDF2EF] dark:hover:bg-[#13382D] cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="flex items-center gap-2 rounded-lg pl-1 pr-2 py-1 hover:bg-[#EDF2EF] dark:hover:bg-[#13382D] cursor-pointer"
            >
              <Avatar src={profile?.photoURL} name={profile?.displayName || 'User'} size="xs" tier={profile?.membershipTier} />
              <span className="hidden md:inline text-xs font-medium max-w-[110px] truncate">{profile?.displayName}</span>
            </button>
          </div>
        </div>
      </header>

      {announcement && (
        <div className="bg-[#092B23] text-white text-center text-xs px-4 py-2 border-b border-[#D4AF37]/30">
          {announcement}
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-5 pb-24 lg:pb-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden lg:block lg:col-span-3">
          <nav className="sticky top-20 space-y-1 rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.key)}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#087443] text-white'
                      : 'text-[#364F46] dark:text-[#BFD3CB] hover:bg-[#F4F7F5] dark:hover:bg-[#143329]'
                  }`}
                >
                  <span className="flex items-center gap-3 whitespace-nowrap">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className={`font-mono text-[11px] font-semibold px-1.5 rounded-full ${active ? 'bg-white text-[#087443]' : 'bg-[#D4AF37] text-[#092B23]'}`}>
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active View Content */}
        <main className="lg:col-span-9 min-w-0">
          {/* Quick mobile/tablet horizontal overflow nav for secondary pages */}
          <div className="mb-4 flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1">
            {(['friends', 'matches', 'premium', 'advertise', 'settings', ...(isAdmin ? ['admin'] : [])] as NavTab[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => navigate(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === k ? 'bg-[#087443] text-white' : 'bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32] text-[#4A6158] dark:text-[#A3BEB3]'
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          {activeTab === 'home' && <FeedView onViewProfile={handleViewProfile} onStartMessage={handleStartMessage} />}
          {activeTab === 'explore' && <ExploreView onViewProfile={handleViewProfile} onOpenCommunities={() => navigate('communities')} />}
          {activeTab === 'messages' && <MessagesView initialTarget={messageTarget} onClearTarget={() => setMessageTarget(null)} />}
          {activeTab === 'friends' && <FriendsView onViewProfile={handleViewProfile} onStartMessage={handleStartMessage} />}
          {activeTab === 'matches' && <MatchesView onStartMessage={handleStartMessage} />}
          {activeTab === 'communities' && <CommunitiesView />}
          {activeTab === 'notifications' && <NotificationsView onNavigate={navigate} />}
          {activeTab === 'premium' && <PremiumView />}
          {activeTab === 'advertise' && <AdvertiseView />}
          {activeTab === 'profile' && <ProfileView targetUid={viewingProfileUid} onStartMessage={handleStartMessage} />}
          {activeTab === 'settings' && <SettingsView onOpenLegal={setLegalDoc} />}
          {activeTab === 'admin' && <AdminDashboardView />}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar (compact height, 5 evenly distributed thumb targets) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 lg:hidden grid grid-cols-5 h-16 border-t border-[#DCE5DF] dark:border-[#19332A] bg-white/95 dark:bg-[#092B23]/95 backdrop-blur-md"
      >
        {mobileTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => navigate(t.key)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active ? 'text-[#087443] dark:text-[#D4AF37]' : 'text-[#6B8279]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {legalDoc && <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />}
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
