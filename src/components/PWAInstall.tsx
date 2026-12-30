import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Monitor,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { BRAND } from '../lib/constants';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));
    setIsAndroid(/android/.test(userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, isAndroid, install };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

const InstallGuideModal: React.FC<{
  onClose: () => void;
  isIOS: boolean;
  isAndroid: boolean;
}> = ({ onClose, isIOS, isAndroid }) => {
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyUrl = async () => {
    const url = window.location.origin;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedLink(true);
    }
    setTimeout(() => setCopiedLink(false), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-app-modal-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3
              id="install-app-modal-title"
              className="font-display text-lg font-bold text-[#2E1049] dark:text-white"
            >
              Download {BRAND.name}
            </h3>
            <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6]">
              Install directly on your phone or computer — free, fast, no app store needed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#52525B] dark:text-[#B8A9C6] hover:text-[#18181B] dark:hover:text-white cursor-pointer"
            aria-label="Close download guide"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {!isIOS && (
            <div
              className={`rounded-xl border p-4 ${
                isAndroid
                  ? 'border-[#581C87] bg-[#FAF7FB] dark:bg-[#2E1049]/50'
                  : 'border-[#E8DFEE] dark:border-[#32243F]'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#2E1049] dark:text-white">
                <Smartphone className="h-4 w-4 text-[#581C87] dark:text-[#D4AF37]" />
                Android (Chrome / Edge)
              </div>
              <ol className="mt-2 space-y-1.5 text-xs text-[#52525B] dark:text-[#B8A9C6] list-decimal list-inside">
                <li>Tap the <strong>three dots menu (⋮)</strong> at the top right of your browser.</li>
                <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                <li>Confirm by tapping <strong>Install</strong>.</li>
              </ol>
            </div>
          )}

          <div
            className={`rounded-xl border p-4 ${
              isIOS
                ? 'border-[#581C87] bg-[#FAF7FB] dark:bg-[#2E1049]/50'
                : 'border-[#E8DFEE] dark:border-[#32243F]'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[#2E1049] dark:text-white">
              <Share className="h-4 w-4 text-[#DB2777] dark:text-[#F9A8D4]" />
              iPhone or iPad (Safari)
            </div>
            <ol className="mt-2 space-y-1.5 text-xs text-[#52525B] dark:text-[#B8A9C6] list-decimal list-inside">
              <li>Open this website in <strong>Safari</strong>.</li>
              <li>Tap the <strong>Share</strong> icon at the bottom (or top) toolbar.</li>
              <li>Scroll down, tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
            </ol>
          </div>

          {!isIOS && !isAndroid && (
            <div className="rounded-xl border border-[#E8DFEE] dark:border-[#32243F] p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#2E1049] dark:text-white">
                <Monitor className="h-4 w-4 text-[#581C87] dark:text-[#D4AF37]" />
                Computer (Chrome / Edge)
              </div>
              <ol className="mt-2 space-y-1.5 text-xs text-[#52525B] dark:text-[#B8A9C6] list-decimal list-inside">
                <li>Click the <strong>Install icon</strong> in the right side of the address bar.</li>
                <li>Click <strong>Install</strong> to add the app to your desktop or dock.</li>
              </ol>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-4 py-2.5 text-xs font-semibold text-[#2E1049] dark:text-white hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36] cursor-pointer"
          >
            {copiedLink ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            {copiedLink ? 'App Link Copied!' : 'Copy App Link'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg bg-[#581C87] py-2.5 text-xs font-semibold text-white hover:bg-[#4C1D95] transition-colors cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<{
  variant?: 'compact' | 'full' | 'gold' | 'hero' | 'sidebar';
  label?: string;
}> = ({ variant = 'compact', label = 'Download App' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'full') {
      return (
        <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          <Check className="h-4 w-4 shrink-0" />
          App is already installed on this device.
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  let className =
    'inline-flex items-center justify-center gap-2 rounded-lg bg-[#581C87] text-white font-semibold hover:bg-[#4C1D95] transition-colors whitespace-nowrap shrink-0 cursor-pointer px-4 py-2 text-xs';

  if (variant === 'full') {
    className =
      'w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#581C87] text-white font-semibold hover:bg-[#4C1D95] transition-colors cursor-pointer px-5 py-3 text-sm';
  } else if (variant === 'gold') {
    className =
      'inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] text-[#18181B] font-bold hover:brightness-105 transition-colors whitespace-nowrap shrink-0 cursor-pointer px-6 py-3 text-sm';
  } else if (variant === 'hero') {
    className =
      'inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4AF37] bg-[#FDF8E7] dark:bg-[#2E1049] px-5 py-3 text-sm font-semibold text-[#2E1049] dark:text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0 cursor-pointer';
  } else if (variant === 'sidebar') {
    className =
      'w-full flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#581C87] dark:text-[#D4AF37] bg-[#FAF7FB] dark:bg-[#2A1F36] hover:bg-[#F3ECF8] dark:hover:bg-[#3A284C] transition-colors cursor-pointer';
  }

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={className}>
        <Download className="h-4 w-4 shrink-0" />
        <span>{isIOS && !isInstallable ? 'Install on iPhone / iPad' : label}</span>
      </button>

      {showGuide && (
        <InstallGuideModal
          onClose={() => setShowGuide(false)}
          isIOS={isIOS}
          isAndroid={isAndroid}
        />
      )}
    </>
  );
};

export const DownloadAppSection: React.FC = () => {
  return (
    <section
      id="download-app"
      className="border-t border-[#E8DFEE] dark:border-[#2A1F36] bg-white dark:bg-[#15101C] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-gradient-to-br from-[#FAF7FB] via-white to-[#FDF2F8] dark:from-[#2E1049] dark:via-[#1B1522] dark:to-[#181220] p-6 sm:p-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#DB2777] dark:text-[#D4AF37]">
                Mobile &amp; Desktop App
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#2E1049] dark:text-white">
                Download the app on your device
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#52525B] dark:text-[#B8A9C6] leading-relaxed">
                Install <strong>{BRAND.name}</strong> directly to your home screen for one-tap access, full-screen chats, faster loading, and instant updates on Android, iPhone, iPad, and desktop — no app store required.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <PWAInstallButton variant="gold" label="Download & Install App" />
                <span className="text-xs text-[#71717A] dark:text-[#9E8EB0]">
                  Free · Lightweight · Works on Android, iOS &amp; PC
                </span>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4">
                <Smartphone className="h-5 w-5 text-[#581C87] dark:text-[#D4AF37]" />
                <h3 className="mt-2.5 font-display text-sm font-bold text-[#2E1049] dark:text-white">
                  Android
                </h3>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6] leading-relaxed">
                  Tap <strong>Download</strong> above, or open Chrome menu (⋮) → <strong>Install app</strong>.
                </p>
              </div>
              <div className="rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4">
                <Share className="h-5 w-5 text-[#DB2777] dark:text-[#F9A8D4]" />
                <h3 className="mt-2.5 font-display text-sm font-bold text-[#2E1049] dark:text-white">
                  iPhone &amp; iPad
                </h3>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6] leading-relaxed">
                  Open in Safari, tap <strong>Share</strong> → <strong>Add to Home Screen</strong>.
                </p>
              </div>
              <div className="rounded-xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-4">
                <Monitor className="h-5 w-5 text-[#581C87] dark:text-[#D4AF37]" />
                <h3 className="mt-2.5 font-display text-sm font-bold text-[#2E1049] dark:text-white">
                  Desktop
                </h3>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#B8A9C6] leading-relaxed">
                  In Chrome or Edge, click the <strong>Install</strong> icon in the address bar.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>You are offline. Changes cannot sync until connection returns.</span>
    </div>
  );
};
