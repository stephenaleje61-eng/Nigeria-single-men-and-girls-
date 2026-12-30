import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { mapNotification } from '../lib/supabaseMappers';
import { useAuth } from '../contexts/AuthContext';
import { formatRelativeTime } from '../lib/constants';
import type { AppNotification, NavTab } from '../types';
import { Avatar } from '../components/Avatar';

interface NotificationsViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const load = () => {
      supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.uid)
        .order('created_at', { ascending: false })
        .limit(50)
        .then(({ data }) => {
          setItems((data || []).map(mapNotification));
          setLoading(false);
        });
    };
    load();

    const channel = supabase
      .channel(`notif-list-${user.uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.uid}` },
        load
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user]);

  const markRead = async (n: AppNotification) => {
    if (!n.read) {
      await supabase.from('notifications').update({ read: true }).eq('id', n.id);
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    }
    if (n.targetTab) {
      onNavigate(n.targetTab as NavTab);
    }
  };

  const markAllRead = async () => {
    if (!user) return;
    const unread = items.filter((i) => !i.read);
    if (unread.length === 0) return;
    await supabase.from('notifications').update({ read: true }).eq('user_id', user.uid).eq('read', false);
    setItems((prev) => prev.map((x) => ({ ...x, read: true })));
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2E1049] dark:text-white">Notifications</h1>
          <p className="text-sm text-[#52525B] dark:text-[#B8A9C6]">Real-time updates for requests, messages, likes, matches, and announcements.</p>
        </div>
        {items.some((i) => !i.read) && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3 py-2 text-xs font-medium text-[#581C87] dark:text-[#D4AF37] cursor-pointer whitespace-nowrap"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </button>
        )}
      </div>

      {loading ? (
        <div className="animate-pulse h-40 rounded-2xl bg-white dark:bg-[#1B1522] border border-[#E8DFEE] dark:border-[#32243F]" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] p-10 text-center">
          <Bell className="mx-auto h-7 w-7 text-[#71717A]" />
          <p className="mt-3 text-sm font-medium text-[#18181B] dark:text-white">You are all caught up</p>
          <p className="mt-1 text-xs text-[#71717A]">New friend requests, messages, likes, and matches appear here in real time.</p>
        </div>
      ) : (
        <div className="divide-y divide-[#F2EBF6] dark:divide-[#2A1F36] rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] overflow-hidden">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => void markRead(n)}
              className={`w-full flex items-start gap-3.5 p-4 text-left transition-colors cursor-pointer ${
                n.read ? 'hover:bg-[#FAF7FB] dark:hover:bg-[#23192D]' : 'bg-[#F3ECF8] dark:bg-[#2A1F36]'
              }`}
            >
              <Avatar src={n.fromPhoto} name={n.fromName || 'NSGB'} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[#18181B] dark:text-white">{n.title}</p>
                {n.body && <p className="mt-0.5 text-xs text-[#52525B] dark:text-[#B8A9C6] line-clamp-2">{n.body}</p>}
                <p className="mt-1 text-[11px] text-[#71717A]">{formatRelativeTime(n.createdAt)}</p>
              </div>
              {!n.read && <span className="mt-2 h-2 w-2 rounded-full bg-[#581C87] dark:bg-[#D4AF37] shrink-0" aria-label="Unread" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
