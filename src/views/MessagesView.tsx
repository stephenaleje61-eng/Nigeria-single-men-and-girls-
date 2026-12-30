import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  Flag,
  Image as ImageIcon,
  Mic,
  Search,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { mapConversation, mapMessage } from '../lib/supabaseMappers';
import { useAuth } from '../contexts/AuthContext';
import { formatRelativeTime, pairId, safeUrl } from '../lib/constants';
import { uploadImageAsset, uploadVoiceBlob } from '../lib/storageUpload';
import type { ChatMessage, Conversation, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { ReportModal } from '../components/ReportModal';

interface MessagesViewProps {
  initialTarget?: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'> | null;
  onClearTarget?: () => void;
}

const toTime = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? new Date(v).getTime() || 0 : 0);

export const MessagesView: React.FC<MessagesViewProps> = ({ initialTarget, onClearTarget }) => {
  const { user, profile } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ id: string; label: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const typingTimerRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const fetchConversations = useCallback(async () => {
    if (!user) return;
    const { data, error: cErr } = await supabase
      .from('conversations')
      .select('*')
      .contains('participant_ids', [user.uid])
      .limit(50);
    if (cErr) {
      setError(formatFriendlySupabaseError(cErr));
      return;
    }
    const list = (data || [])
      .map(mapConversation)
      .sort((a, b) => Math.max(toTime(b.lastMessageAt), toTime(b.updatedAt)) - Math.max(toTime(a.lastMessageAt), toTime(a.updatedAt)));
    setConversations(list);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void fetchConversations();

    const channel = supabase
      .channel(`convs-${user.uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => {
        void fetchConversations();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, fetchConversations]);

  useEffect(() => {
    if (!initialTarget || !user || !profile) return;
    const convId = pairId(user.uid, initialTarget.uid);
    const openOrCreate = async () => {
      try {
        const { data: existing } = await supabase
          .from('conversations')
          .select('*')
          .eq('id', convId)
          .maybeSingle();

        if (!existing) {
          const [a, b] = [user.uid, initialTarget.uid].sort();
          const { data: friendRow } = await supabase
            .from('friends')
            .select('user_id')
            .eq('user_id', a)
            .eq('friend_id', b)
            .maybeSingle();
          const now = new Date().toISOString();
          const { error: insErr } = await supabase.from('conversations').insert({
            id: convId,
            participant_ids: [a, b],
            participant_names: {
              [user.uid]: profile.displayName,
              [initialTarget.uid]: initialTarget.displayName,
            },
            participant_photos: {
              [user.uid]: profile.photoURL || '',
              [initialTarget.uid]: initialTarget.photoURL || '',
            },
            initiator_id: user.uid,
            request_status: friendRow ? 'accepted' : 'pending',
            last_message: '',
            last_sender_id: '',
            last_message_at: now,
            unread_by: { [user.uid]: 0, [initialTarget.uid]: 0 },
            typing_by: { [user.uid]: false, [initialTarget.uid]: false },
            created_at: now,
            updated_at: now,
          });
          if (insErr) throw insErr;
          await fetchConversations();
        }
        setActiveConvId(convId);
        onClearTarget?.();
      } catch (err) {
        setError(formatFriendlySupabaseError(err));
      }
    };
    void openOrCreate();
  }, [initialTarget, user, profile, onClearTarget, fetchConversations]);

  useEffect(() => {
    if (!activeConvId || !user) {
      setMessages([]);
      return;
    }

    const loadMsgs = async () => {
      const { data, error: mErr } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', activeConvId)
        .order('created_at', { ascending: true })
        .limit(100);
      if (mErr) {
        setError(formatFriendlySupabaseError(mErr));
        return;
      }
      setMessages((data || []).map(mapMessage));
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);

      const currentConv = conversations.find((c) => c.id === activeConvId);
      if (currentConv && (currentConv.unreadBy?.[user.uid] || 0) > 0) {
        const nextUnread = { ...(currentConv.unreadBy || {}), [user.uid]: 0 };
        void supabase
          .from('conversations')
          .update({ unread_by: nextUnread, updated_at: new Date().toISOString() })
          .eq('id', activeConvId);
      }
    };

    void loadMsgs();

    const channel = supabase
      .channel(`messages-${activeConvId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeConvId}` },
        () => {
          void loadMsgs();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConvId, user?.uid]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;
  const otherUid = activeConv?.participantIds.find((id) => id !== user?.uid) || '';
  const otherName = otherUid ? activeConv?.participantNames?.[otherUid] || 'Member' : '';
  const otherPhoto = otherUid ? activeConv?.participantPhotos?.[otherUid] || '' : '';
  const otherTyping = Boolean(otherUid && activeConv?.typingBy?.[otherUid]);

  const setTypingState = (isTyping: boolean) => {
    if (!activeConvId || !user || !activeConv) return;
    const nextTyping = { ...(activeConv.typingBy || {}), [user.uid]: isTyping };
    void supabase
      .from('conversations')
      .update({ typing_by: nextTyping, updated_at: new Date().toISOString() })
      .eq('id', activeConvId);
  };

  const handleTypingChange = (val: string) => {
    setText(val);
    if (!activeConvId || !user) return;
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => setTypingState(false), 1800);
    if (val.length === 1) setTypingState(true);
  };

  const sendMessage = async (payload: { text: string; mediaUrl?: string; mediaType: ChatMessage['mediaType'] }) => {
    if (!activeConvId || !user || !profile || !otherUid || !activeConv) return;
    setSending(true);
    setError('');
    try {
      const now = new Date().toISOString();
      const { error: msgErr } = await supabase.from('messages').insert({
        conversation_id: activeConvId,
        sender_id: user.uid,
        text: payload.text.slice(0, 2000),
        media_url: payload.mediaUrl || '',
        media_type: payload.mediaType,
        read_by: [user.uid],
        deleted_for_sender: false,
      });
      if (msgErr) throw msgErr;

      const lastText =
        payload.mediaType === 'image'
          ? 'Sent an image'
          : payload.mediaType === 'voice'
          ? 'Sent a voice note'
          : payload.text.slice(0, 120);

      const nextUnread = {
        ...(activeConv.unreadBy || {}),
        [otherUid]: Number(activeConv.unreadBy?.[otherUid] || 0) + 1,
      };
      const nextTyping = { ...(activeConv.typingBy || {}), [user.uid]: false };

      await supabase
        .from('conversations')
        .update({
          last_message: lastText,
          last_sender_id: user.uid,
          last_message_at: now,
          unread_by: nextUnread,
          typing_by: nextTyping,
          updated_at: now,
        })
        .eq('id', activeConvId);

      void supabase.from('notifications').insert({
        user_id: otherUid,
        type: 'message',
        from_uid: user.uid,
        from_name: profile.displayName,
        from_photo: profile.photoURL || '',
        title: `New message from ${profile.displayName}`,
        body: payload.mediaType === 'text' ? payload.text.slice(0, 80) : `Sent a ${payload.mediaType}`,
        target_id: activeConvId,
        target_tab: 'messages',
        read: false,
      });
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSending(false);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned) return;
    setText('');
    await sendMessage({ text: cleaned, mediaType: 'text' });
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeConvId) return;
    try {
      setSending(true);
      const url = await uploadImageAsset(file, `${activeConvId}/${Date.now()}_${file.name}`, 800, 'messages');
      await sendMessage({ text: '', mediaUrl: url, mediaType: 'image' });
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
      setSending(false);
    }
  };

  const toggleVoiceRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (activeConvId && blob.size > 0) {
          try {
            setSending(true);
            const url = await uploadVoiceBlob(blob, `${activeConvId}/voice_${Date.now()}.webm`, 'messages');
            await sendMessage({ text: '', mediaUrl: url, mediaType: 'voice' });
          } catch (err) {
            setError(formatFriendlySupabaseError(err));
            setSending(false);
          }
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission denied. Please allow audio access to send voice notes.');
    }
  };

  const handleMarkRead = async (msg: ChatMessage) => {
    if (!activeConvId || !user || msg.senderId === user.uid || msg.readBy?.includes(user.uid)) return;
    try {
      const nextReadBy = Array.from(new Set([...(msg.readBy || []), user.uid]));
      await supabase.from('messages').update({ read_by: nextReadBy }).eq('id', msg.id);
    } catch {
      // ignore
    }
  };

  const handleDeleteMessage = async (msg: ChatMessage) => {
    if (!activeConvId || msg.senderId !== user?.uid) return;
    try {
      const { error: upErr } = await supabase
        .from('messages')
        .update({ deleted_for_sender: true, text: 'Message deleted' })
        .eq('id', msg.id);
      if (upErr) throw upErr;
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleRequestAction = async (status: 'accepted' | 'declined') => {
    if (!activeConvId) return;
    try {
      const { error: upErr } = await supabase
        .from('conversations')
        .update({ request_status: status, updated_at: new Date().toISOString() })
        .eq('id', activeConvId);
      if (upErr) throw upErr;
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleBlockOther = async () => {
    if (!user || !otherUid) return;
    try {
      await supabase.from('blocks').upsert({ blocker_id: user.uid, blocked_id: otherUid });
      await handleRequestAction('declined');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const q = search.trim().toLowerCase();
  const filteredConvs = conversations.filter((c) => {
    const uid = c.participantIds.find((id) => id !== user?.uid) || '';
    const name = (c.participantNames?.[uid] || '').toLowerCase();
    return !q || name.includes(q) || (c.lastMessage || '').toLowerCase().includes(q);
  });

  const needsApproval =
    activeConv?.requestStatus === 'pending' && activeConv.initiatorId !== user?.uid;

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 overflow-hidden rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] min-h-[600px] max-h-[78vh]">
      <div className={`${activeConvId ? 'hidden md:flex' : 'flex'} md:col-span-4 flex-col border-r border-[#E8DFEE] dark:border-[#32243F]`}>
        <div className="p-4 border-b border-[#F2EBF6] dark:border-[#2A1F36]">
          <h2 className="font-display text-lg font-bold text-[#2E1049] dark:text-white">Messages</h2>
          <div className="relative mt-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#71717A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations..."
              className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#2E1049] pl-9 pr-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#F2EBF6] dark:divide-[#2A1F36]">
          {filteredConvs.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#71717A] leading-relaxed">
              No conversations yet. Open any member&apos;s profile or Friends tab to start a real-time chat.
            </div>
          ) : (
            filteredConvs.map((c) => {
              const uid = c.participantIds.find((id) => id !== user?.uid) || '';
              const name = c.participantNames?.[uid] || 'Member';
              const photo = c.participantPhotos?.[uid] || '';
              const unread = c.unreadBy?.[user?.uid || ''] || 0;
              const active = c.id === activeConvId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveConvId(c.id)}
                  className={`w-full flex items-center gap-3 p-4 text-left transition-colors cursor-pointer ${
                    active ? 'bg-[#F3ECF8] dark:bg-[#2A1F36]' : 'hover:bg-[#FAF7FB] dark:hover:bg-[#23192D]'
                  }`}
                >
                  <Avatar src={photo} name={name} size="md" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#18181B] dark:text-white truncate">{name}</p>
                      <span className="text-[11px] text-[#71717A] shrink-0">
                        {formatRelativeTime(c.lastMessageAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="text-xs text-[#71717A] dark:text-[#B8A9C6] truncate">
                        {c.requestStatus === 'pending' && c.initiatorId !== user?.uid
                          ? 'Message request'
                          : c.lastMessage || 'New conversation'}
                      </p>
                      {unread > 0 && (
                        <span className="text-[11px] font-mono font-semibold text-white bg-[#581C87] rounded-full px-1.5 min-w-[18px] text-center">
                          {unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className={`${activeConvId ? 'flex' : 'hidden md:flex'} md:col-span-8 flex-col min-h-0`}>
        {!activeConv ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <h3 className="font-display text-lg font-semibold text-[#18181B] dark:text-white">
              Select a conversation
            </h3>
            <p className="mt-1.5 text-sm text-[#71717A] max-w-sm">
              Messages sync in real time and are accessible strictly to the two participants.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#F2EBF6] dark:border-[#2A1F36]">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveConvId(null)}
                  className="md:hidden p-1.5 text-[#52525B] dark:text-[#B8A9C6] cursor-pointer"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <Avatar src={otherPhoto} name={otherName} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#18181B] dark:text-white truncate">{otherName}</p>
                  {otherTyping && (
                    <p className="text-[11px] text-[#581C87] dark:text-[#D4AF37]">Typing…</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleBlockOther()}
                  className="p-2 text-[#71717A] hover:text-red-600 cursor-pointer"
                  aria-label="Block user"
                >
                  <Ban className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setReportTarget({ id: activeConv.id, label: `Conversation with ${otherName}` })}
                  className="p-2 text-[#71717A] hover:text-red-600 cursor-pointer"
                  aria-label="Report conversation"
                >
                  <Flag className="h-4 w-4" />
                </button>
              </div>
            </div>

            {needsApproval && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF7FB] dark:bg-[#2E1049] px-4 py-3 border-b border-[#E8DFEE] dark:border-[#32243F] text-xs">
                <span>Accept message request from <strong>{otherName}</strong>?</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRequestAction('accepted')}
                    className="rounded-lg bg-[#581C87] px-3 py-1.5 font-medium text-white cursor-pointer"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRequestAction('declined')}
                    className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3 py-1.5 text-[#52525B] dark:text-[#B8A9C6] cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FDF2F8] dark:bg-[#110D16]">
              {messages.length === 0 ? (
                <p className="text-center text-xs text-[#71717A] pt-8">
                  No messages yet. Say hello to start the conversation.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === user?.uid;
                  const readByOther = mine && m.readBy?.includes(otherUid);
                  if (!mine && !m.readBy?.includes(user?.uid || '')) {
                    void handleMarkRead(m);
                  }
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`group max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm ${
                          mine
                            ? 'bg-[#581C87] text-white'
                            : 'bg-white dark:bg-[#1B1522] border border-[#E8DFEE] dark:border-[#32243F] text-[#18181B] dark:text-white'
                        }`}
                      >
                        {m.mediaType === 'image' && safeUrl(m.mediaUrl) && (
                          <img src={safeUrl(m.mediaUrl)} alt="Shared image" className="mb-1.5 max-h-60 rounded-lg object-cover" />
                        )}
                        {m.mediaType === 'voice' && safeUrl(m.mediaUrl) && (
                          <audio controls src={safeUrl(m.mediaUrl)} className="h-9 max-w-[230px]" />
                        )}
                        {m.text && (
                          <p className={`whitespace-pre-wrap break-words ${m.deletedForSender ? 'italic opacity-70' : ''}`}>
                            {m.text}
                          </p>
                        )}
                        <div className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${mine ? 'text-white/75' : 'text-[#71717A]'}`}>
                          <span>{formatRelativeTime(m.createdAt)}</span>
                          {mine && (readByOther ? <CheckCheck className="h-3 w-3" /> : <Check className="h-3 w-3" />)}
                          {mine && !m.deletedForSender && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMessage(m)}
                              aria-label="Delete message"
                              className="opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {error && <p className="px-4 py-1.5 text-xs text-red-600 dark:text-red-400">{error}</p>}

            {activeConv.requestStatus !== 'declined' && (
              <form onSubmit={handleSendText} className="flex items-center gap-2 p-3 border-t border-[#F2EBF6] dark:border-[#2A1F36]">
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImagePick} className="hidden" />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2 text-[#52525B] dark:text-[#B8A9C6] hover:text-[#581C87] cursor-pointer"
                  aria-label="Send image"
                >
                  <ImageIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => void toggleVoiceRecording()}
                  className={`p-2 rounded-lg cursor-pointer ${recording ? 'bg-red-600 text-white' : 'text-[#52525B] dark:text-[#B8A9C6] hover:text-[#581C87]'}`}
                  aria-label={recording ? 'Stop recording' : 'Record voice note'}
                >
                  {recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
                </button>
                <input
                  type="text"
                  maxLength={2000}
                  value={text}
                  onChange={(e) => handleTypingChange(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#2E1049] px-3.5 py-2 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                />
                <button
                  type="submit"
                  disabled={sending || !text.trim()}
                  className="rounded-lg bg-[#581C87] p-2.5 text-white hover:bg-[#4C1D95] disabled:opacity-50 cursor-pointer"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )}
          </>
        )}
      </div>

      {reportTarget && (
        <ReportModal
          targetType="message"
          targetId={reportTarget.id}
          targetLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};
