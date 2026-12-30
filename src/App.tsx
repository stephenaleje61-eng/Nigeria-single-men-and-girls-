import React, { useEffect, useState } from 'react';
import {
  Bell,
  Briefcase,
  Compass,
  Crown,
  Heart,
  Home,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sun,
  User,
  Users,
  UsersRound,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { mapPlatformSettings } from './lib/supabaseMappers';
import { BRAND } from './lib/constants';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NGCLogo } from './components/NGCLogo';
import { Avatar } from './components/Avatar';
import { LandingPage } from './components/LandingPage';
import { AuthModal } from './components/AuthModal';
import { LegalModal, type LegalDocType } from './components/LegalModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstall';
import { DatabaseSetupBox } from './components/DatabaseSetupBox';
import type { NavTab, UserProfile } from './types';

import { FeedView } from './views/FeedView';
import { DiscoverSinglesView } from './views/DiscoverSinglesView';
import { ExploreView } from './views/ExploreView';
import { MessagesView } from './views/MessagesView';
import { FriendsView } from './views/FriendsView';
import { MatchesView } from './views/MatchesView';
import { CommunitiesView } from './views/CommunitiesView';
import { MarketView } from './views/MarketView';
import { AgentSpaceView } from './views/AgentSpaceView';
import { NotificationsView } from './views/NotificationsView';
import { PremiumView } from './views/PremiumView';
import { AdvertiseView } from './views/AdvertiseView';
import { ProfileView } from './views/ProfileView';
import { DashboardView } from './views/DashboardView';
import { SettingsView } from './views/SettingsView';
import { AdminDashboardView } from './views/AdminDashboardView';

const AppShell: React.FC = () => {
  const {
    user,
    profile,
    authReady,
    needsOnboarding,
    isAdmin,
    passwordRecovery,
    dismissPasswordRecovery,
    schemaMissing,
    connectionStatus,
    connectionMessage,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [viewingProfileUid, setViewingProfileUid] = useState<string | null>(null);
  const [messageTarget, setMessageTarget] = useState<Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'> | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    supabase
      .from('platform_settings')
      .select('*')
      .eq('id', 'global')
      .maybeSingle()
      .then(({ data }) => {
        if (data) setAnnouncement(mapPlatformSettings(data).announcementBanner || '');
      });
  }, []);

  useEffect(() => {
    if (!user) {
      setUnreadNotifications(0);
      return;
    }
    const fetchUnread = () => {
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.uid)
        .eq('read', false)
        .then(({ count }) => setUnreadNotifications(count ?? 0));
    };
    fetchUnread();

    const channel = supabase
      .channel(`notif-badge-${user.uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.uid}` },
        fetchUnread
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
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
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF7FB] dark:bg-[#110D16] gap-4">
        <NGCLogo />
        <p className="text-xs text-[#71717A] dark:text-[#9E8EB0]">Loading your connection…</p>
      </div>
    );
  }

  if (passwordRecovery) {
    return (
      <>
        <div className="min-h-screen bg-[#2E1049]" />
        <AuthModal initialMode="set_password" onClose={dismissPasswordRecovery} />
        <OfflineIndicator />
      </>
    );
  }

  const showDatabaseSetup = schemaMissing || connectionStatus === 'schema_missing';

  if (!user) {
    return (
      <>
        {showDatabaseSetup && <DatabaseSetupBox />}
        {connectionStatus !== 'checking' && connectionStatus !== 'ok' && connectionMessage && (
          <div className="bg-amber-50 dark:bg-amber-950/80 text-amber-900 dark:text-amber-100 text-center text-xs px-4 py-2.5 border-b border-amber-200 dark:border-amber-800">
            {connectionMessage}
          </div>
        )}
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
        <div className="min-h-screen bg-[#2E1049]" />
        <AuthModal onboardingOnly />
        <OfflineIndicator />
      </>
    );
  }

  if (profile?.isBanned) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF7FB] dark:bg-[#110D16] p-6">
        <div className="max-w-md w-full rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#1B1522] p-6 text-center space-y-3">
          <h1 className="font-display text-xl font-bold text-red-700 dark:text-red-400">Account Suspended</h1>
          <p className="text-sm text-[#52525B] dark:text-[#B8A9C6]">
            {profile.banReason || 'Your account was suspended for violating community safety guidelines.'}
          </p>
        </div>
      </div>
    );
  }

  // Exact requested main navigation order + secondary utility links
  const primaryNav: Array<{ key: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'singles', label: 'Discover Singles', icon: Sparkles },
    { key: 'matches', label: 'Dating', icon: Heart },
    { key: 'messages', label: 'Messages', icon: MessageSquare },
    { key: 'communities', label: 'Groups', icon: UsersRound },
    { key: 'market', label: 'Market', icon: ShoppingBag },
    { key: 'agents', label: 'Agent Space', icon: Briefcase },
    { key: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
    { key: 'profile', label: 'My Profile', icon: User },
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  ];

  const secondaryNav: Array<{ key: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'explore', label: 'Explore', icon: Compass },
    { key: 'friends', label: 'Friends', icon: Users },
    { key: 'premium', label: 'Premium', icon: Crown },
    { key: 'advertise', label: 'Advertise', icon: Megaphone },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];
  if (isAdmin) {
    secondaryNav.push({ key: 'admin', label: 'CEO Admin', icon: ShieldCheck });
  }

  const mobileTabs: Array<{ key: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'singles', label: 'Singles', icon: Sparkles },
    { key: 'market', label: 'Market', icon: ShoppingBag },
    { key: 'messages', label: 'Messages', icon: MessageSquare },
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  ];

  const secondaryMobileLinks: Array<{ key: NavTab; label: string }> = [
    { key: 'matches', label: 'Dating' },
    { key: 'communities', label: 'Groups' },
    { key: 'agents', label: 'Agent Space' },
    { key: 'friends', label: 'Friends' },
    { key: 'explore', label: 'Explore' },
    { key: 'notifications', label: 'Notifications' },
    { key: 'premium', label: 'Premium' },
    { key: 'advertise', label: 'Advertise' },
    { key: 'profile', label: 'My Profile' },
    { key: 'settings', label: 'Settings' },
  ];
  if (isAdmin) {
    secondaryMobileLinks.push({ key: 'admin', label: 'CEO Admin' });
  }

  return (
    <div className="min-h-screen bg-[#FAF7FB] dark:bg-[#110D16] text-[#18181B] dark:text-[#F4EFF8]">
      {showDatabaseSetup && <DatabaseSetupBox />}

      {(schemaMissing || connectionStatus === 'invalid_key' || connectionStatus === 'network_error') && (
        <div className="bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-center text-xs px-4 py-2 border-b border-amber-200 dark:border-amber-800">
          {connectionStatus === 'invalid_key'
            ? connectionMessage
            : connectionStatus === 'network_error'
            ? connectionMessage
            : (
              <>
                Supabase connected, waiting for database setup: run <strong>supabase/schema.sql</strong> in your Supabase Dashboard SQL Editor to activate tables &amp; storage.
              </>
            )}
        </div>
      )}

      {/* Compact Top App Header */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#E8DFEE] dark:border-[#2A1F36] bg-white/95 dark:bg-[#181220]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <button type="button" onClick={() => navigate('home')} className="flex items-center cursor-pointer whitespace-nowrap shrink-0">
            <NGCLogo compact />
            <span className="ml-2 hidden sm:inline font-display font-bold tracking-tight text-sm text-[#2E1049] dark:text-white">
              {BRAND.name}
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton variant="compact" label="Download App" />
            </div>
            <button
              type="button"
              onClick={() => navigate('notifications')}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg text-[#52525B] dark:text-[#B8A9C6] hover:bg-[#F3ECF8] dark:hover:bg-[#2A1F36] cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#DB2777]" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#52525B] dark:text-[#B8A9C6] hover:bg-[#F3ECF8] dark:hover:bg-[#2A1F36] cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="flex items-center gap-2 rounded-lg pl-1 pr-2 py-1 hover:bg-[#F3ECF8] dark:hover:bg-[#2A1F36] cursor-pointer"
            >
              <Avatar src={profile?.photoURL} name={profile?.displayName || 'User'} size="xs" tier={profile?.membershipTier} />
              <span className="hidden md:inline text-xs font-medium max-w-[120px] truncate">{profile?.displayName}</span>
            </button>
          </div>
        </div>
      </header>

      {announcement && (
        <div className="bg-[#2E1049] text-white text-center text-xs px-4 py-2 border-b border-[#D4AF37]/40">
          {announcement}
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-5 pb-24 lg:pb-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden lg:block lg:col-span-3">
          <nav className="sticky top-20 rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-3 space-y-1">
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.key)}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#581C87] text-white'
                      : 'text-[#3F3F46] dark:text-[#D5C9E0] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36]'
                  }`}
                >
                  <span className="flex items-center gap-3 whitespace-nowrap">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className={`font-mono text-[11px] font-semibold px-1.5 rounded-full ${active ? 'bg-white text-[#581C87]' : 'bg-[#D4AF37] text-[#18181B]'}`}>
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}

            <div className="my-2 border-t border-[#E8DFEE] dark:border-[#32243F] pt-2 space-y-0.5">
              {secondaryNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.key)}
                    className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FDF2F8] dark:bg-[#3A1A2E] text-[#581C87] dark:text-[#F9A8D4]'
                        : 'text-[#52525B] dark:text-[#B8A9C6] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <div className="pt-2">
                <PWAInstallButton variant="sidebar" label="Download App" />
              </div>
            </div>
          </nav>
        </aside>

        {/* Active View Content */}
        <main className="lg:col-span-9 min-w-0">
          {/* Quick mobile/tablet horizontal nav for secondary pages */}
          <div className="mb-4 flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1">
            {secondaryMobileLinks.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === item.key
                    ? 'bg-[#581C87] text-white'
                    : 'bg-white dark:bg-[#1B1522] border border-[#E8DFEE] dark:border-[#32243F] text-[#52525B] dark:text-[#B8A9C6]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <PWAInstallButton variant="compact" label="Download App" />
          </div>

          {activeTab === 'home' && <FeedView onViewProfile={handleViewProfile} onStartMessage={handleStartMessage} />}
          {activeTab === 'singles' && <DiscoverSinglesView onViewProfile={handleViewProfile} onStartMessage={handleStartMessage} onNavigate={navigate} />}
          {activeTab === 'explore' && <ExploreView onViewProfile={handleViewProfile} onOpenCommunities={() => navigate('communities')} />}
          {activeTab === 'messages' && <MessagesView initialTarget={messageTarget} onClearTarget={() => setMessageTarget(null)} />}
          {activeTab === 'friends' && <FriendsView onViewProfile={handleViewProfile} onStartMessage={handleStartMessage} />}
          {activeTab === 'matches' && <MatchesView onStartMessage={handleStartMessage} />}
          {activeTab === 'communities' && <CommunitiesView />}
          {activeTab === 'market' && <MarketView onViewProfile={handleViewProfile} onNavigate={navigate} />}
          {activeTab === 'agents' && <AgentSpaceView onNavigate={navigate} />}
          {activeTab === 'notifications' && <NotificationsView onNavigate={navigate} />}
          {activeTab === 'premium' && <PremiumView />}
          {activeTab === 'advertise' && <AdvertiseView />}
          {activeTab === 'profile' && <ProfileView targetUid={viewingProfileUid} onStartMessage={handleStartMessage} />}
          {activeTab === 'dashboard' && <DashboardView onNavigate={navigate} />}
          {activeTab === 'settings' && <SettingsView onOpenLegal={setLegalDoc} />}
          {activeTab === 'admin' && <AdminDashboardView />}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 lg:hidden grid grid-cols-5 h-16 border-t border-[#E8DFEE] dark:border-[#2A1F36] bg-white/95 dark:bg-[#181220]/95 backdrop-blur-md"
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
                active ? 'text-[#581C87] dark:text-[#D4AF37]' : 'text-[#71717A] dark:text-[#9E8EB0]'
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
