import React, { useEffect, useState } from 'react';
import { Flag, Heart, MapPin, MessageSquare, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
import { mapDatingProfile, mapMatch } from '../lib/supabaseMappers';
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

  const userAge = calculateAge(privateData?.dateOfBirth) ?? profile?.age ?? null;

  const loadDatingData = async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const [myRes, swipesRes, matchesRes, poolRes] = await Promise.all([
        supabase.from('dating_profiles').select('*').eq('id', user.uid).maybeSingle(),
        supabase.from('dating_swipes').select('to_uid').eq('from_uid', user.uid).limit(150),
        supabase.from('matches').select('*').contains('user_ids', [user.uid]).limit(50),
        supabase.from('dating_profiles').select('*').eq('visible', true).limit(40),
      ]);

      if (myRes.error) throw myRes.error;
      if (myRes.data) {
        const dp = mapDatingProfile(myRes.data);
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

      const swiped = new Set((swipesRes.data || []).map((r) => String(r.to_uid)));
      setSwipedIds(swiped);
      setMatches((matchesRes.data || []).map(mapMatch).filter((m) => m.active));
      setCandidates((poolRes.data || []).map(mapDatingProfile).filter((c) => c.uid !== user.uid && !swiped.has(c.uid)));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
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
      const { error: upErr } = await supabase.from('dating_profiles').upsert({
        id: user.uid,
        display_name: profile.displayName,
        photo_url: profile.photoURL || '',
        state: profile.state,
        age: safeAge,
        gender: profile.gender,
        bio: prefs.bio.trim().slice(0, 300) || profile.bio || '',
        interests: profile.interests || [],
        seeking_gender: prefs.seekingGender,
        min_age: Math.max(18, prefs.minAge),
        max_age: Math.min(99, Math.max(prefs.minAge, prefs.maxAge)),
        preferred_state: prefs.preferredState,
        visible: prefs.visible,
        updated_at: new Date().toISOString(),
      });
      if (upErr) throw upErr;
      await supabase
        .from('profiles')
        .update({ dating_opt_in: prefs.visible, updated_at: new Date().toISOString() })
        .eq('id', user.uid);
      await refreshProfile();
      setNotice('Dating profile saved. Exact location is never shared.');
      setSubTab('discover');
      void loadDatingData();
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleSwipe = async (target: DatingProfile, action: 'like' | 'pass') => {
    if (!user || !profile) return;
    try {
      const { error: swErr } = await supabase.from('dating_swipes').upsert({
        from_uid: user.uid,
        to_uid: target.uid,
        action,
      });
      if (swErr) throw swErr;

      setSwipedIds((prev) => new Set(prev).add(target.uid));
      setCandidates((prev) => prev.filter((c) => c.uid !== target.uid));

      if (action === 'like') {
        const { data: reciprocal } = await supabase
          .from('dating_swipes')
          .select('action')
          .eq('from_uid', target.uid)
          .eq('to_uid', user.uid)
          .maybeSingle();
        if (reciprocal?.action === 'like') {
          const mId = pairId(user.uid, target.uid);
          await supabase.from('matches').upsert({
            id: mId,
            user_ids: [user.uid, target.uid].sort(),
            names: { [user.uid]: profile.displayName, [target.uid]: target.displayName },
            photos: { [user.uid]: profile.photoURL || '', [target.uid]: target.photoURL || '' },
            active: true,
          });
          void supabase.from('notifications').insert({
            user_id: target.uid,
            type: 'match',
            from_uid: user.uid,
            from_name: profile.displayName,
            from_photo: profile.photoURL || '',
            title: `You matched with ${profile.displayName}!`,
            body: 'Start a private conversation from Matches.',
            target_id: mId,
            target_tab: 'matches',
            read: false,
          });
          setNotice(`Mutual match with ${target.displayName}! You can now chat privately.`);
          void loadDatingData();
        }
      }
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    }
  };

  const handleUnmatch = async (m: MatchRecord) => {
    try {
      await supabase.from('matches').update({ active: false }).eq('id', m.id);
      setMatches((prev) => prev.filter((x) => x.id !== m.id));
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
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
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#1B1522] p-10 text-center">
        <ShieldCheck className="mx-auto h-8 w-8 text-red-600" />
        <h2 className="mt-3 font-display text-xl font-bold">18+ Only</h2>
        <p className="mt-2 text-sm text-[#52525B] dark:text-[#B8A9C6]">Dating and romantic matching are strictly restricted to verified adults aged 18 and older.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2E1049] dark:text-white">Matches & Dating (18+)</h1>
          <p className="text-sm text-[#52525B] dark:text-[#B8A9C6]">Optional adult-only matching. State only — never exposes exact location or home address.</p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-[#F3ECF8] dark:bg-[#1B1522] p-1">
          {(['discover', 'matches', 'preferences'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSubTab(t)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                subTab === t ? 'bg-white dark:bg-[#581C87] text-[#2E1049] dark:text-white' : 'text-[#52525B] dark:text-[#B8A9C6]'
              }`}
            >
              {t === 'matches' ? `Matches (${matches.length})` : t}
            </button>
          ))}
        </div>
      </div>

      {notice && <div className="rounded-lg bg-[#581C87] px-4 py-2.5 text-xs font-medium text-white">{notice}</div>}
      {error && <div className="rounded-lg bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">{error}</div>}

      {loading ? (
        <div className="animate-pulse h-64 rounded-2xl bg-white dark:bg-[#1B1522] border border-[#E8DFEE] dark:border-[#32243F]" />
      ) : !myDating || subTab === 'preferences' ? (
        <form onSubmit={handleSaveDatingProfile} className="max-w-xl rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-5 w-5 text-[#581C87] dark:text-[#D4AF37]" />
            <h2 className="font-display text-lg font-semibold text-[#18181B] dark:text-white">
              {myDating ? 'Dating Preferences & Visibility' : 'Opt in to 18+ Dating'}
            </h2>
          </div>
          <p className="text-xs text-[#52525B] dark:text-[#B8A9C6]">
            Dating is completely optional. You can hide your dating profile at any time. Zero tolerance for harassment, scams, or unsolicited explicit content.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Interested in</label>
              <select value={prefs.seekingGender} onChange={(e) => setPrefs((p) => ({ ...p, seekingGender: e.target.value as DatingProfile['seekingGender'] }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm">
                <option value="everyone">Everyone</option>
                <option value="female">Women</option>
                <option value="male">Men</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Preferred State</label>
              <select value={prefs.preferredState} onChange={(e) => setPrefs((p) => ({ ...p, preferredState: e.target.value }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm">
                <option value="All">Anywhere in Nigeria</option>
                {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Min age (18+)</label>
              <input type="number" min={18} max={90} value={prefs.minAge} onChange={(e) => setPrefs((p) => ({ ...p, minAge: Math.max(18, Number(e.target.value) || 18) }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Max age</label>
              <input type="number" min={18} max={99} value={prefs.maxAge} onChange={(e) => setPrefs((p) => ({ ...p, maxAge: Math.max(p.minAge, Number(e.target.value) || 40) }))} className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Dating bio</label>
            <textarea rows={3} maxLength={300} value={prefs.bio} onChange={(e) => setPrefs((p) => ({ ...p, bio: e.target.value }))} placeholder="What kind of connection are you looking for?" className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={prefs.visible} onChange={(e) => setPrefs((p) => ({ ...p, visible: e.target.checked }))} />
            <span>Show my dating profile to eligible adults</span>
          </label>
          <button type="submit" className="w-full rounded-lg bg-[#581C87] py-2.5 text-sm font-medium text-white hover:bg-[#4C1D95] cursor-pointer">
            Save Dating Profile
          </button>
        </form>
      ) : subTab === 'discover' ? (
        filteredCandidates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] p-10 text-center">
            <Heart className="mx-auto h-7 w-7 text-[#581C87] dark:text-[#D4AF37]" />
            <h3 className="mt-3 font-display text-lg font-semibold">No opted-in matches right now</h3>
            <p className="mt-1 text-sm text-[#52525B] dark:text-[#B8A9C6]">Try broadening your age/state filters or check back as more adults opt in.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCandidates.slice(0, 9).map((c) => (
              <div key={c.uid} className="overflow-hidden rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3.5">
                    <Avatar src={c.photoURL} name={c.displayName} size="lg" />
                    <div className="min-w-0">
                      <p className="font-display text-lg font-semibold text-[#18181B] dark:text-white truncate">
                        {c.displayName}, <span className="font-normal tabular-nums">{c.age}</span>
                      </p>
                      <p className="text-xs text-[#71717A] inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {c.state}
                      </p>
                    </div>
                  </div>
                  {c.bio && <p className="mt-3 text-sm text-[#3F3F46] dark:text-[#D5C9E0] leading-relaxed">{c.bio}</p>}
                  {c.interests?.length > 0 && (
                    <p className="mt-2.5 text-xs text-[#581C87] dark:text-[#D4AF37]">{c.interests.slice(0, 4).join(' · ')}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-[#F2EBF6] dark:border-[#2A1F36]">
                  <button
                    type="button"
                    onClick={() => void handleSwipe(c, 'pass')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] py-2 text-xs font-medium text-[#52525B] dark:text-[#B8A9C6] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSwipe(c, 'like')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#581C87] py-2 text-xs font-medium text-white hover:bg-[#4C1D95] cursor-pointer"
                  >
                    <Heart className="h-4 w-4" />
                    Like
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTarget(c)}
                    className="p-2 rounded-lg text-[#71717A] hover:text-red-600 cursor-pointer"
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
        <div className="rounded-2xl border border-dashed border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#1B1522] p-10 text-center text-sm text-[#71717A]">
          No mutual matches yet. When you and someone else both tap Like, they appear here.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {matches.map((m) => {
            const otherId = m.userIds.find((id) => id !== user?.uid) || '';
            const name = m.names?.[otherId] || 'Match';
            const photo = m.photos?.[otherId] || '';
            return (
              <div key={m.id} className="rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar src={photo} name={name} size="md" />
                  <p className="font-display font-semibold text-[#18181B] dark:text-white">{name}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStartMessage({ uid: otherId, displayName: name, photoURL: photo })}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#581C87] py-2 text-xs font-medium text-white cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUnmatch(m)}
                    className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-3 py-2 text-xs text-[#71717A] cursor-pointer"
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
