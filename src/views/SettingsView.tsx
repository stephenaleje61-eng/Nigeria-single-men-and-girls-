import React, { useEffect, useState } from 'react';
import { Download, LogOut, MailCheck, Moon, Shield, Sun, Trash2 } from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { PWAInstallButton } from '../components/PWAInstall';
import type { LegalDocType } from '../components/LegalModal';

interface SettingsViewProps {
  onOpenLegal: (doc: LegalDocType) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onOpenLegal }) => {
  const { user, profile, privateData, settings, resendVerificationEmail, logout, deleteMyAccount } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [notifPrefs, setNotifPrefs] = useState({
    notifyFriendRequests: true,
    notifyMessages: true,
    notifyLikesComments: true,
    notifyMatches: true,
    notifyGroups: true,
    notifyAnnouncements: true,
  });
  const [appealNote, setAppealNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (settings) {
      setNotifPrefs({
        notifyFriendRequests: settings.notifyFriendRequests,
        notifyMessages: settings.notifyMessages,
        notifyLikesComments: settings.notifyLikesComments,
        notifyMatches: settings.notifyMatches,
        notifyGroups: settings.notifyGroups,
        notifyAnnouncements: settings.notifyAnnouncements,
      });
    }
  }, [settings]);

  const togglePref = async (key: keyof typeof notifPrefs) => {
    if (!user) return;
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(next);
    try {
      const { error: upErr } = await supabase.from('user_settings').upsert({
        id: user.uid,
        notify_friend_requests: next.notifyFriendRequests,
        notify_messages: next.notifyMessages,
        notify_likes_comments: next.notifyLikesComments,
        notify_matches: next.notifyMatches,
        notify_groups: next.notifyGroups,
        notify_announcements: next.notifyAnnouncements,
        updated_at: new Date().toISOString(),
      });
      if (upErr) throw upErr;
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleExportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      platform: 'NIGERIA SINGLE GIRLS AND BOYS',
      publicProfile: profile,
      privateAccount: privateData ? { email: privateData.email, dateOfBirth: privateData.dateOfBirth, accountStatus: privateData.accountStatus } : null,
      notificationPreferences: notifPrefs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ngc-data-export-${profile?.username || 'account'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Account data export downloaded.');
  };

  const handleVerifyEmail = async () => {
    setError('');
    try {
      await resendVerificationEmail();
      setStatus('Verification email sent. Check your inbox.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !appealNote.trim()) return;
    try {
      const { error: updErr } = await supabase
        .from('profile_private')
        .update({
          appeal_note: appealNote.trim().slice(0, 600),
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.uid);
      if (updErr) throw updErr;
      setAppealNote('');
      setStatus('Appeal note submitted to administration.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleDelete = async () => {
    setError('');
    try {
      await deleteMyAccount();
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#2E1049] dark:text-white">Settings &amp; Safety</h1>
        <p className="text-sm text-[#52525B] dark:text-[#B8A9C6]">Control appearance, notifications, privacy rights, and app installation.</p>
      </div>

      {status && <div className="rounded-lg bg-[#581C87] px-4 py-2.5 text-xs font-medium text-white">{status}</div>}
      {error && <div className="rounded-lg bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      {/* Email Verification */}
      {user && !user.emailVerified && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <MailCheck className="h-5 w-5 shrink-0" />
            <span>Your email ({user.email}) is not yet verified. Verify it to strengthen account security.</span>
          </div>
          <button
            type="button"
            onClick={() => void handleVerifyEmail()}
            className="rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
          >
            Send Verification Email
          </button>
        </div>
      )}

      {/* Appearance & PWA */}
      <section className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[#2E1049] dark:text-white">Appearance &amp; Mobile App</h2>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#18181B] dark:text-white">Color theme</p>
            <p className="text-xs text-[#71717A]">Switch between light and dark mode.</p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-4 py-2 text-xs font-medium cursor-pointer"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            {theme === 'light' ? 'Switch to Dark' : 'Switch to Light'}
          </button>
        </div>
        <div className="border-t border-[#F2EBF6] dark:border-[#2A1F36] pt-4">
          <p className="text-sm font-medium text-[#18181B] dark:text-white mb-2">Install Progressive Web App</p>
          <PWAInstallButton variant="full" />
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6">
        <h2 className="font-display text-base font-semibold text-[#2E1049] dark:text-white mb-3">Notification Preferences</h2>
        <div className="divide-y divide-[#F2EBF6] dark:divide-[#2A1F36]">
          {(
            [
              ['notifyFriendRequests', 'Friend requests & acceptances'],
              ['notifyMessages', 'New private messages'],
              ['notifyLikesComments', 'Likes, comments & replies'],
              ['notifyMatches', 'Mutual dating matches'],
              ['notifyGroups', 'Community invitations & updates'],
              ['notifyAnnouncements', 'Platform safety announcements'],
            ] as Array<[keyof typeof notifPrefs, string]>
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between py-3 text-sm cursor-pointer">
              <span>{label}</span>
              <input type="checkbox" checked={notifPrefs[key]} onChange={() => void togglePref(key)} className="h-4 w-4 accent-[#581C87]" />
            </label>
          ))}
        </div>
      </section>

      {/* Privacy, Safety & Legal */}
      <section className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#581C87] dark:text-[#D4AF37]" />
          <h2 className="font-display text-base font-semibold text-[#2E1049] dark:text-white">Privacy, Legal &amp; NDPA 2023</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onOpenLegal('privacy')} className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3.5 py-2 text-xs font-medium cursor-pointer">Privacy Policy</button>
          <button type="button" onClick={() => onOpenLegal('terms')} className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3.5 py-2 text-xs font-medium cursor-pointer">Terms of Service</button>
          <button type="button" onClick={() => onOpenLegal('guidelines')} className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3.5 py-2 text-xs font-medium cursor-pointer">Community Guidelines</button>
          <button type="button" onClick={() => onOpenLegal('help')} className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3.5 py-2 text-xs font-medium cursor-pointer">Help Center</button>
          <button type="button" onClick={handleExportData} className="inline-flex items-center gap-1.5 rounded-lg bg-[#F3ECF8] dark:bg-[#2A1F36] px-3.5 py-2 text-xs font-medium text-[#581C87] dark:text-[#D4AF37] cursor-pointer">
            <Download className="h-3.5 w-3.5" />
            Export My Data
          </button>
        </div>

        <form onSubmit={handleAppeal} className="border-t border-[#F2EBF6] dark:border-[#2A1F36] pt-4 space-y-2">
          <label className="block text-xs font-medium text-[#52525B] dark:text-[#B8A9C6]">Account appeal / safety note</label>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={600}
              value={appealNote}
              onChange={(e) => setAppealNote(e.target.value)}
              placeholder="Submit a note if your account was restricted..."
              className="flex-1 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#2E1049] px-3 py-2 text-xs"
            />
            <button type="submit" className="rounded-lg bg-[#2E1049] dark:bg-[#581C87] px-4 py-2 text-xs font-medium text-white cursor-pointer">
              Send
            </button>
          </div>
        </form>
      </section>

      {/* Account Controls */}
      <section className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-4 py-2 text-xs font-medium cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-red-300 dark:border-red-900 px-4 py-2 text-xs font-medium text-red-600 dark:text-red-400 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
              Delete Account
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-red-600 dark:text-red-400">Confirm permanent deletion?</span>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
              >
                Delete Forever
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="text-xs text-[#71717A] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
