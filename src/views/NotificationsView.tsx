import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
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
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) })));
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsub;
  }, [user]);

  const markRead = async (n: AppNotification) => {
    if (!n.read) {
      await updateDoc(doc(db, 'notifications', n.id), { read: true }).catch(() => {});
    }
    if (n.targetTab) {
      onNavigate(n.targetTab as NavTab);
    }
  };

  const markAllRead = async () => {
    const unread = items.filter((i) => !i.read);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach((n) => batch.update(doc(db, 'notifications', n.id), { read: true }));
    await batch.commit().catch(() => {});
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#092B23] dark:text-white">Notifications</h1>
          <p className="text-sm text-[#4A6158] dark:text-[#A3BEB3]">Real-time updates for requests, messages, likes, matches, and announcements.</p>
        </div>
        {items.some((i) => !i.read) && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] px-3 py-2 text-xs font-medium text-[#087443] dark:text-[#D4AF37] cursor-pointer whitespace-nowrap"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </button>
        )}
      </div>

      {loading ? (
        <div className="animate-pulse h-40 rounded-2xl bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32]" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#C6D4CC] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] p-10 text-center">
          <Bell className="mx-auto h-7 w-7 text-[#6B8279]" />
          <p className="mt-3 text-sm font-medium text-[#172B24] dark:text-white">You are all caught up</p>
          <p className="mt-1 text-xs text-[#6B8279]">New friend requests, messages, likes, and matches appear here in real time.</p>
        </div>
      ) : (
        <div className="divide-y divide-[#EDF2EF] dark:divide-[#19332A] rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] overflow-hidden">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => void markRead(n)}
              className={`w-full flex items-start gap-3.5 p-4 text-left transition-colors cursor-pointer ${
                n.read ? 'hover:bg-[#F4F7F5] dark:hover:bg-[#112B22]' : 'bg-[#EEF6F1] dark:bg-[#123328]'
              }`}
            >
              <Avatar src={n.fromPhoto} name={n.fromName || 'NGC'} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[#172B24] dark:text-white">{n.title}</p>
                {n.body && <p className="mt-0.5 text-xs text-[#4A6158] dark:text-[#A3BEB3] line-clamp-2">{n.body}</p>}
                <p className="mt-1 text-[11px] text-[#6B8279]">{formatRelativeTime(n.createdAt)}</p>
              </div>
              {!n.read && <span className="mt-2 h-2 w-2 rounded-full bg-[#087443] dark:bg-[#D4AF37] shrink-0" aria-label="Unread" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
