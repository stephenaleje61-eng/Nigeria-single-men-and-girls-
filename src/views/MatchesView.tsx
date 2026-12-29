import React, { useEffect, useState } from 'react';
import { Flag, Heart, MapPin, MessageSquare, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, formatFriendlyFirebaseError } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { calculateAge, NIGERIAN_STATES, pairId } from '../lib/constants';
import type { DatingProfile, MatchRecord, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { ReportModal } from '../components/ReportModal';

interface MatchesViewProps {
  onStartMessage: (target: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'>) => void;
}

export const MatchesView: React.FC<MatchesViewProps> = ({ onStartMessage }) => {
  const { user, profile, privateData, refreshProfile } = useAuth();
  const [myDating, setMyDating] = useState<DatingProfile | null>(null);
  const [candidates, setCandidates] = useState<DatingProfile[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [swipedIds, setSwipedIds] = useState<Set<string>>(new Set());
  const [subTab, setSubTab] = useState<'discover' | 'matches' | 'preferences'>('discover');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [reportTarget, setReportTarget] = useState<DatingProfile | null>(null);

  const [prefs, setPrefs] = useState({
    seekingGender: 'everyone' as DatingProfile['seekingGender'],
    minAge: 18,
    maxAge: 40,
    preferredState: 'All',
    bio: '',
    visible: true,
  });

  const userAge = calculateAge(privateData?.dateOfBirth) ?? null;

  const loadDatingData = async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const mySnap = await getDoc(doc(db, 'dating_profiles', user.uid));
      if (mySnap.exists()) {
        const dp = mySnap.data() as DatingProfile;
        setMyDating(dp);
        setPrefs({
          seekingGender: dp.seekingGender,
          minAge: dp.minAge,
          maxAge: dp.maxAge,
          preferredState: dp.preferredState,
          bio: dp.bio,
          visible: dp.visible,
        });
      } else {
        setMyDating(null);
      }

      const [swipesSnap, matchesSnap, poolSnap] = await Promise.all([
        getDocs(query(collection(db, 'dating_swipes'), where('fromUid', '==', user.uid), limit(100))),
        getDocs(query(collection(db, 'matches'), where('userIds', 'array-contains', user.uid), limit(50))),
        getDocs(query(collection(db, 'dating_profiles'), where('visible', '==', true), limit(40))),
      ]);

      const swiped = new Set(swipesSnap.docs.map((d) => String(d.data().toUid)));
      setSwipedIds(swiped);
      setMatches(
        matchesSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MatchRecord, 'id'>) }))
          .filter((m) => m.active)
      );
      setCandidates(
        poolSnap.docs
          .map((d) => d.data() as DatingProfile)
          .filter((c) => c.uid !== user.uid && !swiped.has(c.uid))
      );
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDatingData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const handleSaveDatingProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (userAge !== null && userAge < 18) {
      setError('Dating features are strictly prohibited for anyone under 18.');
      return;
    }
    const safeAge = userAge && userAge >= 18 ? userAge : 18;
    setError('');
    try {
      await setDoc(doc(db, 'dating_profiles', user.uid), {
        uid: user.uid,
        displayName: profile.displayName,
        photoURL: profile.photoURL || '',
        state: profile.state,
        age: safeAge,
        gender: profile.gender,
        bio: prefs.bio.trim().slice(0, 300) || profile.bio || '',
        interests: profile.interests || [],
        seekingGender: prefs.seekingGender,
        minAge: Math.max(18, prefs.minAge),
        maxAge: Math.min(99, Math.max(prefs.minAge, prefs.maxAge)),
        preferredState: prefs.preferredState,
        visible: prefs.visible,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', user.uid), { datingOptIn: prefs.visible, updatedAt: serverTimestamp() }).catch(() => {});
      await refreshProfile();
      setNotice('Dating profile saved. Exact location is never shared.');
      setSubTab('discover');
      void loadDatingData();
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleSwipe = async (target: DatingProfile, action: 'like' | 'pass') => {
    if (!user || !profile) return;
    try {
      const swipeDocId = `${user.uid}_${target.uid}`;
      await setDoc(doc(db, 'dating_swipes', swipeDocId), {
        fromUid: user.uid,
        toUid: target.uid,
        action,
        createdAt: serverTimestamp(),
      });
      setSwipedIds((prev) => new Set(prev).add(target.uid));
      setCandidates((prev) => prev.filter((c) => c.uid !== target.uid));

      if (action === 'like') {
        const reciprocal = await getDoc(doc(db, 'dating_swipes', `${target.uid}_${user.uid}`)).catch(() => null);
        if (reciprocal?.exists() && reciprocal.data()?.action === 'like') {
          const mId = pairId(user.uid, target.uid);
          await setDoc(doc(db, 'matches', mId), {
            userIds: [user.uid, target.uid].sort(),
            names: { [user.uid]: profile.displayName, [target.uid]: target.displayName },
            photos: { [user.uid]: profile.photoURL || '', [target.uid]: target.photoURL || '' },
            active: true,
            createdAt: serverTimestamp(),
          });
          void addDoc(collection(db, 'notifications'), {
            userId: target.uid,
            type: 'match',
            fromUid: user.uid,
            fromName: profile.displayName,
            fromPhoto: profile.photoURL || '',
            title: `You matched with ${profile.displayName}!`,
            body: 'Start a private conversation from Matches.',
            targetId: mId,
            targetTab: 'matches',
            read: false,
            createdAt: serverTimestamp(),
          }).catch(() => {});
          setNotice(`Mutual match with ${target.displayName}! You can now chat privately.`);
          void loadDatingData();
        }
      }
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const handleUnmatch = async (m: MatchRecord) => {
    try {
      await updateDoc(doc(db, 'matches', m.id), { active: false });
      setMatches((prev) => prev.filter((x) => x.id !== m.id));
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    }
  };

  const filteredCandidates = candidates.filter((c) => {
    if (swipedIds.has(c.uid)) return false;
    if (prefs.seekingGender !== 'everyone' && c.gender !== prefs.seekingGender) return false;
    if (prefs.preferredState !== 'All' && c.state !== prefs.preferredState) return false;
    if (c.age < prefs.minAge || c.age > prefs.maxAge) return false;
    return true;
  });

  if (userAge !== null && userAge < 18) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#0D231C] p-10 text-center">
        <ShieldCheck className="mx-auto h-8 w-8 text-red-600" />
        <h2 className="mt-3 font-display text-xl font-bold">18+ Only</h2>
        <p className="mt-2 text-sm text-[#4A6158] dark:text-[#A3BEB3]">Dating and romantic matching are strictly restricted to verified adults aged 18 and older.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#092B23] dark:text-white">Matches & Dating (18+)</h1>
          <p className="text-sm text-[#4A6158] dark:text-[#A3BEB3]">Optional adult-only matching. State only — never exposes exact location or home address.</p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-[#E9F0EC] dark:bg-[#0D231C] p-1">
          {(['discover', 'matches', 'preferences'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSubTab(t)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                subTab === t ? 'bg-white dark:bg-[#087443] text-[#092B23] dark:text-white' : 'text-[#4A6158] dark:text-[#A3BEB3]'
              }`}
            >
              {t === 'matches' ? `Matches (${matches.length})` : t}
            </button>
          ))}
        </div>
      </div>

      {notice && <div className="rounded-lg bg-[#087443] px-4 py-2.5 text-xs font-medium text-white">{notice}</div>}
      {error && <div className="rounded-lg bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      {loading ? (
        <div className="animate-pulse h-64 rounded-2xl bg-white dark:bg-[#0D231C] border border-[#DCE5DF] dark:border-[#1D3C32]" />
      ) : !myDating || subTab === 'preferences' ? (
        <form onSubmit={handleSaveDatingProfile} className="max-w-xl rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-5 w-5 text-[#087443] dark:text-[#D4AF37]" />
            <h2 className="font-display text-lg font-semibold text-[#172B24] dark:text-white">
              {myDating ? 'Dating Preferences & Visibility' : 'Opt in to 18+ Dating'}
            </h2>
          </div>
          <p className="text-xs text-[#4A6158] dark:text-[#A3BEB3]">
            Dating is completely optional. You can hide your dating profile at any time. Zero tolerance for harassment, scams, or unsolicited explicit content.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Interested in</label>
              <select value={prefs.seekingGender} onChange={(e) => setPrefs((p) => ({ ...p, seekingGender: e.target.value as DatingProfile['seekingGender'] }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm">
                <option value="everyone">Everyone</option>
                <option value="female">Women</option>
                <option value="male">Men</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Preferred State</label>
              <select value={prefs.preferredState} onChange={(e) => setPrefs((p) => ({ ...p, preferredState: e.target.value }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm">
                <option value="All">Anywhere in Nigeria</option>
                {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Min age (18+)</label>
              <input type="number" min={18} max={90} value={prefs.minAge} onChange={(e) => setPrefs((p) => ({ ...p, minAge: Math.max(18, Number(e.target.value) || 18) }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Max age</label>
              <input type="number" min={18} max={99} value={prefs.maxAge} onChange={(e) => setPrefs((p) => ({ ...p, maxAge: Math.max(p.minAge, Number(e.target.value) || 40) }))} className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Dating bio</label>
            <textarea rows={3} maxLength={300} value={prefs.bio} onChange={(e) => setPrefs((p) => ({ ...p, bio: e.target.value }))} placeholder="What kind of connection are you looking for?" className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={prefs.visible} onChange={(e) => setPrefs((p) => ({ ...p, visible: e.target.checked }))} />
            <span>Show my dating profile to eligible adults</span>
          </label>
          <button type="submit" className="w-full rounded-lg bg-[#087443] py-2.5 text-sm font-medium text-white hover:bg-[#065C35] cursor-pointer">
            Save Dating Profile
          </button>
        </form>
      ) : subTab === 'discover' ? (
        filteredCandidates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#C6D4CC] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] p-10 text-center">
            <Heart className="mx-auto h-7 w-7 text-[#087443] dark:text-[#D4AF37]" />
            <h3 className="mt-3 font-display text-lg font-semibold">No opted-in matches right now</h3>
            <p className="mt-1 text-sm text-[#4A6158] dark:text-[#A3BEB3]">Try broadening your age/state filters or check back as more adults opt in.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCandidates.slice(0, 9).map((c) => (
              <div key={c.uid} className="overflow-hidden rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3.5">
                    <Avatar src={c.photoURL} name={c.displayName} size="lg" />
                    <div className="min-w-0">
                      <p className="font-display text-lg font-semibold text-[#172B24] dark:text-white truncate">
                        {c.displayName}, <span className="font-normal tabular-nums">{c.age}</span>
                      </p>
                      <p className="text-xs text-[#6B8279] inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {c.state}
                      </p>
                    </div>
                  </div>
                  {c.bio && <p className="mt-3 text-sm text-[#364F46] dark:text-[#C5D8D0] leading-relaxed">{c.bio}</p>}
                  {c.interests?.length > 0 && (
                    <p className="mt-2.5 text-xs text-[#087443] dark:text-[#D4AF37]">{c.interests.slice(0, 4).join(' · ')}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-[#EDF2EF] dark:border-[#19332A]">
                  <button
                    type="button"
                    onClick={() => void handleSwipe(c, 'pass')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] py-2 text-xs font-medium text-[#4A6158] dark:text-[#A3BEB3] hover:bg-[#F4F7F5] dark:hover:bg-[#143329] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSwipe(c, 'like')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#087443] py-2 text-xs font-medium text-white hover:bg-[#065C35] cursor-pointer"
                  >
                    <Heart className="h-4 w-4" />
                    Like
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTarget(c)}
                    className="p-2 rounded-lg text-[#6B8279] hover:text-red-600 cursor-pointer"
                    aria-label="Report dating profile"
                  >
                    <Flag className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : matches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#C6D4CC] dark:border-[#244A3D] bg-white dark:bg-[#0D231C] p-10 text-center text-sm text-[#6B8279]">
          No mutual matches yet. When you and someone else both tap Like, they appear here.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {matches.map((m) => {
            const otherId = m.userIds.find((id) => id !== user?.uid) || '';
            const name = m.names?.[otherId] || 'Match';
            const photo = m.photos?.[otherId] || '';
            return (
              <div key={m.id} className="rounded-2xl border border-[#DCE5DF] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar src={photo} name={name} size="md" />
                  <p className="font-display font-semibold text-[#172B24] dark:text-white">{name}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStartMessage({ uid: otherId, displayName: name, photoURL: photo })}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#087443] py-2 text-xs font-medium text-white cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUnmatch(m)}
                    className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] px-3 py-2 text-xs text-[#6B8279] cursor-pointer"
                  >
                    Unmatch
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {reportTarget && (
        <ReportModal
          targetType="user"
          targetId={reportTarget.uid}
          targetLabel={reportTarget.displayName}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};
