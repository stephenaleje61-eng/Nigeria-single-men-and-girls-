import React, { useEffect, useRef, useState } from 'react';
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
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, formatFriendlyFirebaseError, handleFirestoreError, OperationType } from '../lib/firebase';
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

  // Live conversations list (strictly scoped to participantIds array-contains uid)
  useEffect(() => {
    if (!user) return;
    const path = 'conversations';
    const q = query(
      collection(db, path),
      where('participantIds', 'array-contains', user.uid),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Conversation, 'id'>) }))
          .sort((a, b) => {
            const ta = a.lastMessageAt?.toMillis?.() || a.updatedAt?.toMillis?.() || 0;
            const tb = b.lastMessageAt?.toMillis?.() || b.updatedAt?.toMillis?.() || 0;
            return tb - ta;
          });
        setConversations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [user]);

  // Open or create conversation when directed from another view
  useEffect(() => {
    if (!initialTarget || !user || !profile) return;
    const convId = pairId(user.uid, initialTarget.uid);
    const openOrCreate = async () => {
      try {
        const convRef = doc(db, 'conversations', convId);
        const snap = await getDoc(convRef);
        if (!snap.exists()) {
          // Check if they are friends so message goes straight to accepted vs request
          const friendSnap = await getDoc(doc(db, 'friends', convId)).catch(() => null);
          const isFriend = Boolean(friendSnap?.exists());
          await setDoc(convRef, {
            participantIds: [user.uid, initialTarget.uid].sort(),
            participantNames: {
              [user.uid]: profile.displayName,
              [initialTarget.uid]: initialTarget.displayName,
            },
            participantPhotos: {
              [user.uid]: profile.photoURL || '',
              [initialTarget.uid]: initialTarget.photoURL || '',
            },
            initiatorId: user.uid,
            requestStatus: isFriend ? 'accepted' : 'pending',
            lastMessage: '',
            lastSenderId: '',
            lastMessageAt: serverTimestamp(),
            unreadBy: { [user.uid]: 0, [initialTarget.uid]: 0 },
            typingBy: { [user.uid]: false, [initialTarget.uid]: false },
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setActiveConvId(convId);
        onClearTarget?.();
      } catch (err) {
        setError(formatFriendlyFirebaseError(err));
      }
    };
    void openOrCreate();
  }, [initialTarget, user, profile, onClearTarget]);

  // Live messages stream for active conversation
  useEffect(() => {
    if (!activeConvId || !user) {
      setMessages([]);
      return;
    }
    const msgPath = `conversations/${activeConvId}/messages`;
    const q = query(collection(db, msgPath), orderBy('createdAt', 'asc'), limit(80));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
        setMessages(list);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);

        // Mark unread count zero for me (only if needed)
        const currentConv = conversations.find((c) => c.id === activeConvId);
        if (currentConv && (currentConv.unreadBy?.[user.uid] || 0) > 0) {
          void updateDoc(doc(db, 'conversations', activeConvId), {
            [`unreadBy.${user.uid}`]: 0,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, msgPath)
    );
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConvId, user?.uid]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;
  const otherUid = activeConv?.participantIds.find((id) => id !== user?.uid) || '';
  const otherName = otherUid ? activeConv?.participantNames?.[otherUid] || 'Member' : '';
  const otherPhoto = otherUid ? activeConv?.participantPhotos?.[otherUid] || '' : '';
  const otherTyping = Boolean(otherUid && activeConv?.typingBy?.[otherUid]);

  const setTypingState = (isTyping: boolean) => {
    if (!activeConvId || !user) return;
    void updateDoc(doc(db, 'conversations', activeConvId), {
      [`typingBy.${user.uid}`]: isTyping,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

  const handleTypingChange = (val: string) => {
    setText(val);
    if (!activeConvId || !user) return;
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => setTypingState(false), 1800);
    if (val.length === 1) setTypingState(true);
  };

  const sendMessage = async (payload: { text: string; mediaUrl?: string; mediaType: ChatMessage['mediaType'] }) => {
    if (!activeConvId || !user || !profile || !otherUid) return;
    setSending(true);
    setError('');
    try {
      await addDoc(collection(db, 'conversations', activeConvId, 'messages'), {
        conversationId: activeConvId,
        senderId: user.uid,
        text: payload.text.slice(0, 2000),
        mediaUrl: payload.mediaUrl || '',
        mediaType: payload.mediaType,
        readBy: [user.uid],
        deletedForSender: false,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'conversations', activeConvId), {
        lastMessage:
          payload.mediaType === 'image'
            ? 'Sent an image'
            : payload.mediaType === 'voice'
            ? 'Sent a voice note'
            : payload.text.slice(0, 120),
        lastSenderId: user.uid,
        lastMessageAt: serverTimestamp(),
        [`unreadBy.${otherUid}`]: increment(1),
        [`typingBy.${user.uid}`]: false,
        updatedAt: serverTimestamp(),
      });
      void addDoc(collection(db, 'notifications'), {
        userId: otherUid,
        type: 'message',
        fromUid: user.uid,
        fromName: profile.displayName,
        fromPhoto: profile.photoURL || '',
        title: `New message from ${profile.displayName}`,
        body: payload.mediaType === 'text' ? payload.text.slice(0, 80) : `Sent a ${payload.mediaType}`,
        targetId: activeConvId,
        targetTab: 'messages',
        read: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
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
      const url = await uploadImageAsset(file, `messages/${activeConvId}/${Date.now()}_${file.name}`, 800);
      await sendMessage({ text: '', mediaUrl: url, mediaType: 'image' });
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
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
            const url = await uploadVoiceBlob(blob, `messages/${activeConvId}/voice_${Date.now()}.webm`);
            await sendMessage({ text: '', mediaUrl: url, mediaType: 'voice' });
          } catch (err) {
            setError(formatFriendlyFirebaseError(err));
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
      await updateDoc(doc(db, 'conversations', activeConvId, 'messages', msg.id), {
        readBy: arrayUnion(user.uid),
      });
    } catch {
      // ignore
    }
  };

  const handleDeleteMessage = async (msg: ChatMessage) => {
    if (!activeConvId || msg.senderId !== user?.uid) return;
    try {
      await updateDoc(doc(db, 'conversations', activeConvId, 'messages', msg.id), {
        deletedForSender: true,
        text: 'Message deleted',
      });
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleRequestAction = async (status: 'accepted' | 'declined') => {
    if (!activeConvId) return;
    try {
      await updateDoc(doc(db, 'conversations', activeConvId), {
        requestStatus: status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleBlockOther = async () => {
    if (!user || !otherUid) return;
    try {
      await setDoc(doc(db, 'blocks', `${user.uid}_${otherUid}`), {
        blockerId: user.uid,
        blockedId: otherUid,
        createdAt: serverTimestamp(),
      });
      await handleRequestAction('declined');
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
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
    <div className="grid grid-cols-1 md:grid-cols-12 overflow-hidden rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] min-h-[600px] max-h-[78vh]">
      {/* Conversations List */}
      <div className={`${activeConvId ? 'hidden md:flex' : 'flex'} md:col-span-4 flex-col border-r border-[#DCE5DF] dark:border-[#1D3C32]`}>
        <div className="p-4 border-b border-[#EDF2EF] dark:border-[#19332A]">
          <h2 className="font-display text-lg font-bold text-[#092B23] dark:text-white">Messages</h2>
          <div className="relative mt-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B8279]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations..."
              className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-[#F4F7F5] dark:bg-[#092B23] pl-9 pr-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#EDF2EF] dark:divide-[#19332A]">
          {filteredConvs.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6B8279] leading-relaxed">
              No conversations yet. Open any member's profile or Friends tab to start a real-time chat.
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
                    active ? 'bg-[#E9F2EC] dark:bg-[#143329]' : 'hover:bg-[#F4F7F5] dark:hover:bg-[#112B22]'
                  }`}
                >
                  <Avatar src={photo} name={name} size="md" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#172B24] dark:text-white truncate">{name}</p>
                      <span className="text-[11px] text-[#6B8279] shrink-0">
                        {formatRelativeTime(c.lastMessageAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="text-xs text-[#546B62] dark:text-[#A3BEB3] truncate">
                        {c.requestStatus === 'pending' && c.initiatorId !== user?.uid
                          ? 'Message request'
                          : c.lastMessage || 'New conversation'}
                      </p>
                      {unread > 0 && (
                        <span className="text-[11px] font-mono font-semibold text-white bg-[#087443] rounded-full px-1.5 min-w-[18px] text-center">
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

      {/* Chat Pane */}
      <div className={`${activeConvId ? 'flex' : 'hidden md:flex'} md:col-span-8 flex-col min-h-0`}>
        {!activeConv ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <h3 className="font-display text-lg font-semibold text-[#172B24] dark:text-white">
              Select a conversation
            </h3>
            <p className="mt-1.5 text-sm text-[#6B8279] max-w-sm">
              Messages sync in real time and are accessible strictly to the two participants.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#EDF2EF] dark:border-[#19332A]">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveConvId(null)}
                  className="md:hidden p-1.5 text-[#4A6158] dark:text-[#A3BEB3] cursor-pointer"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <Avatar src={otherPhoto} name={otherName} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#172B24] dark:text-white truncate">{otherName}</p>
                  {otherTyping && (
                    <p className="text-[11px] text-[#087443] dark:text-[#D4AF37]">Typing…</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleBlockOther()}
                  className="p-2 text-[#6B8279] hover:text-red-600 cursor-pointer"
                  aria-label="Block user"
                >
                  <Ban className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setReportTarget({ id: activeConv.id, label: `Conversation with ${otherName}` })}
                  className="p-2 text-[#6B8279] hover:text-red-600 cursor-pointer"
                  aria-label="Report conversation"
                >
                  <Flag className="h-4 w-4" />
                </button>
              </div>
            </div>

            {needsApproval && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F4F7F5] dark:bg-[#092B23] px-4 py-3 border-b border-[#DCE5DF] dark:border-[#1D3C32] text-xs">
                <span>Accept message request from <strong>{otherName}</strong>?</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRequestAction('accepted')}
                    className="rounded-lg bg-[#087443] px-3 py-1.5 font-medium text-white cursor-pointer"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRequestAction('declined')}
                    className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] px-3 py-1.5 text-[#4A6158] dark:text-[#A3BEB3] cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAF8] dark:bg-[#081A15]">
              {messages.length === 0 ? (
                <p className="text-center text-xs text-[#6B8279] pt-8">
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
                            ? 'bg-[#087443] text-white'
                            : 'bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32] text-[#172B24] dark:text-white'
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
                        <div className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${mine ? 'text-white/75' : 'text-[#6B8279]'}`}>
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
              <form onSubmit={handleSendText} className="flex items-center gap-2 p-3 border-t border-[#EDF2EF] dark:border-[#19332A]">
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImagePick} className="hidden" />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2 text-[#4A6158] dark:text-[#A3BEB3] hover:text-[#087443] cursor-pointer"
                  aria-label="Send image"
                >
                  <ImageIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => void toggleVoiceRecording()}
                  className={`p-2 rounded-lg cursor-pointer ${recording ? 'bg-red-600 text-white' : 'text-[#4A6158] dark:text-[#A3BEB3] hover:text-[#087443]'}`}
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
                  className="flex-1 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-[#F4F7F5] dark:bg-[#092B23] px-3.5 py-2 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
                />
                <button
                  type="submit"
                  disabled={sending || !text.trim()}
                  className="rounded-lg bg-[#087443] p-2.5 text-white hover:bg-[#065C35] disabled:opacity-50 cursor-pointer"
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
