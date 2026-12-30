import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  formatFriendlySupabaseError,
  isSchemaMissingError,
  supabase,
  testSupabaseConnection,
  type SupabaseConnectionCode,
} from '../lib/supabase';
import { mapPrivate, mapProfile, mapSettings } from '../lib/supabaseMappers';
import { uploadImageAsset } from '../lib/storageUpload';
import { BRAND, isValidAdultDob, normalizeUsername } from '../lib/constants';
import type { AppAuthUser, UserPrivate, UserProfile, UserSettings } from '../types';

export interface CompleteProfileInput {
  displayName: string;
  username: string;
  dateOfBirth: string;
  gender: UserProfile['gender'];
  relationshipIntent?: UserProfile['relationshipIntent'];
  state: string;
  city: string;
  bio: string;
  interests: string[];
  photoURL?: string;
  photoFile?: File | null;
}

export interface RegisterResult {
  needsEmailConfirmation: boolean;
  message?: string;
}

interface AuthContextValue {
  user: AppAuthUser | null;
  profile: UserProfile | null;
  privateData: UserPrivate | null;
  settings: UserSettings | null;
  authReady: boolean;
  needsOnboarding: boolean;
  isAdmin: boolean;
  passwordRecovery: boolean;
  schemaMissing: boolean;
  connectionStatus: SupabaseConnectionCode;
  connectionMessage: string;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, profileData: CompleteProfileInput) => Promise<RegisterResult>;
  completeOnboarding: (profileData: CompleteProfileInput) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  dismissPasswordRecovery: () => void;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
  deleteMyAccount: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toAppUser(u: SupabaseUser | null): AppAuthUser | null {
  if (!u) return null;
  const meta = u.user_metadata || {};
  return {
    id: u.id,
    uid: u.id,
    email: u.email ?? null,
    emailVerified: Boolean(u.email_confirmed_at),
    photoURL: (meta.avatar_url || meta.picture || null) as string | null,
    displayName: (meta.full_name || meta.name || meta.display_name || null) as string | null,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppAuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateData, setPrivateData] = useState<UserPrivate | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileChecked, setProfileChecked] = useState(false);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<SupabaseConnectionCode>('checking');
  const [connectionMessage, setConnectionMessage] = useState('');

  const loadUserRecords = useCallback(async (uid: string) => {
    try {
      const [profRes, privRes, setRes, adminRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
        supabase.from('profile_private').select('*').eq('id', uid).maybeSingle(),
        supabase.from('user_settings').select('*').eq('id', uid).maybeSingle(),
        supabase.from('admin_users').select('user_id').eq('user_id', uid).maybeSingle(),
      ]);

      if (profRes.error) {
        if (profRes.error.message.toLowerCase().includes('invalid api key')) {
          setConnectionStatus('invalid_key');
          setConnectionMessage(formatFriendlySupabaseError(profRes.error));
        } else if (isSchemaMissingError(profRes.error)) {
          setSchemaMissing(true);
          setConnectionStatus('schema_missing');
          setConnectionMessage(formatFriendlySupabaseError(profRes.error));
        }
      } else {
        setSchemaMissing(false);
        setConnectionStatus('ok');
        setConnectionMessage('');
      }

      setProfile(profRes.data ? mapProfile(profRes.data) : null);
      setPrivateData(privRes.data ? mapPrivate(privRes.data) : null);
      setSettings(setRes.data ? mapSettings(setRes.data) : null);
      setIsAdminDoc(Boolean(adminRes.data));
    } catch (err) {
      setConnectionStatus('network_error');
      setConnectionMessage(formatFriendlySupabaseError(err));
    } finally {
      setProfileChecked(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void testSupabaseConnection().then((status) => {
      if (!active) return;
      setConnectionStatus(status.code);
      setConnectionMessage(status.code === 'ok' ? '' : status.message);
      setSchemaMissing(status.code === 'schema_missing');
    });

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const nextUser = toAppUser(data.session?.user ?? null);
      setUser(nextUser);
      if (!nextUser) {
        setProfileChecked(true);
      }
      setAuthReady(true);
    }).catch(() => {
      if (!active) return;
      setProfileChecked(true);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
      }
      const nextUser = toAppUser(session?.user ?? null);
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setPrivateData(null);
        setSettings(null);
        setIsAdminDoc(false);
        setProfileChecked(true);
      } else {
        setProfileChecked(false);
      }
      setAuthReady(true);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    void loadUserRecords(user.uid);

    const channel = supabase
      .channel(`user-own-${user.uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${user.uid}` },
        (payload) => {
          if (payload.new && Object.keys(payload.new).length > 0) {
            setProfile(mapProfile(payload.new as Record<string, unknown>));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_settings', filter: `id=eq.${user.uid}` },
        (payload) => {
          if (payload.new && Object.keys(payload.new).length > 0) {
            setSettings(mapSettings(payload.new as Record<string, unknown>));
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, loadUserRecords]);

  // Only update online status once a real profile row exists
  useEffect(() => {
    if (!user || !profile || connectionStatus !== 'ok') return;
    void supabase
      .from('profiles')
      .update({ is_online: true, last_seen_at: new Date().toISOString() })
      .eq('id', user.uid)
      .then(() => undefined, () => undefined);
  }, [user?.uid, Boolean(profile), connectionStatus]);

  const isAdmin =
    Boolean(user) &&
    ((user?.email?.toLowerCase() === BRAND.adminEmail.toLowerCase() && user?.emailVerified === true) || isAdminDoc);

  const needsOnboarding = Boolean(
    user &&
    authReady &&
    profileChecked &&
    !profile &&
    !passwordRecovery &&
    !schemaMissing &&
    connectionStatus !== 'invalid_key' &&
    connectionStatus !== 'network_error'
  );

  const createProfileDocs = async (authUser: SupabaseUser, data: CompleteProfileInput) => {
    const dobCheck = isValidAdultDob(data.dateOfBirth);
    if (!dobCheck.valid) {
      throw new Error(dobCheck.message || 'Only adults aged 18+ may register.');
    }
    const cleanUsername = normalizeUsername(data.username);
    if (cleanUsername.length < 3) {
      throw new Error('Username must be at least 3 characters (letters, numbers, underscores).');
    }
    const cleanDisplayName = data.displayName.trim();
    if (cleanDisplayName.length < 2 || cleanDisplayName.length > 60) {
      throw new Error('Display name must be between 2 and 60 characters.');
    }

    const now = new Date().toISOString();
    const { data: existingUsername, error: unameErr } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', cleanUsername)
      .maybeSingle();

    if (unameErr) {
      if (isSchemaMissingError(unameErr)) {
        setSchemaMissing(true);
        setConnectionStatus('schema_missing');
      }
      throw new Error(formatFriendlySupabaseError(unameErr));
    }
    if (existingUsername && existingUsername.id !== authUser.id) {
      throw new Error(`The username "@${cleanUsername}" is already taken. Please choose another.`);
    }

    // Upload optional profile picture to Supabase Storage `avatars` bucket (owner folder)
    let uploadedPhotoUrl = data.photoURL || (authUser.user_metadata?.avatar_url as string) || '';
    if (data.photoFile) {
      uploadedPhotoUrl = await uploadImageAsset(
        data.photoFile,
        `${authUser.id}/avatar_${Date.now()}.jpg`,
        480,
        'avatars'
      );
    }

    const { error: profErr } = await supabase.from('profiles').upsert({
      id: authUser.id,
      display_name: cleanDisplayName,
      username: cleanUsername,
      photo_url: uploadedPhotoUrl,
      cover_url: '',
      bio: data.bio.trim().slice(0, 280),
      state: data.state || 'Lagos',
      city: data.city.trim().slice(0, 60),
      gender: data.gender || 'male',
      age: dobCheck.age,
      relationship_intent: data.relationshipIntent || '',
      is_featured: false,
      interests: data.interests.slice(0, 10),
      verified: false,
      membership_tier: 'free',
      is_private: false,
      show_online: true,
      show_profile_views: true,
      is_online: true,
      last_seen_at: now,
      followers_count: 0,
      following_count: 0,
      friends_count: 0,
      profile_views_count: 0,
      boost_credits: 0,
      dating_opt_in: false,
      is_suspended: false,
      is_banned: false,
      ban_reason: '',
      created_at: now,
      updated_at: now,
    });
    if (profErr) throw new Error(formatFriendlySupabaseError(profErr));

    const { error: privErr } = await supabase.from('profile_private').upsert({
      id: authUser.id,
      email: authUser.email || '',
      date_of_birth: data.dateOfBirth,
      phone: '',
      account_status: 'active',
      appeal_note: '',
      created_at: now,
      updated_at: now,
    });
    if (privErr) throw new Error(formatFriendlySupabaseError(privErr));

    const { error: setErr } = await supabase.from('user_settings').upsert({
      id: authUser.id,
      notify_friend_requests: true,
      notify_messages: true,
      notify_likes_comments: true,
      notify_matches: true,
      notify_groups: true,
      notify_announcements: true,
      updated_at: now,
    });
    if (setErr) throw new Error(formatFriendlySupabaseError(setErr));

    await loadUserRecords(authUser.id);
  };

  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) throw new Error(formatFriendlySupabaseError(error));
  };

  const signInWithEmail = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw new Error(formatFriendlySupabaseError(error));
  };

  const registerWithEmail = async (
    email: string,
    password: string,
    profileData: CompleteProfileInput
  ): Promise<RegisterResult> => {
    const dobCheck = isValidAdultDob(profileData.dateOfBirth);
    if (!dobCheck.valid) {
      throw new Error(dobCheck.message || 'Only adults aged 18+ may register.');
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          full_name: profileData.displayName.trim(),
          username: normalizeUsername(profileData.username),
          date_of_birth: profileData.dateOfBirth,
          gender: profileData.gender,
          relationship_intent: profileData.relationshipIntent || '',
          state: profileData.state,
          city: profileData.city.trim(),
          bio: profileData.bio.trim().slice(0, 280),
          interests: profileData.interests.slice(0, 10),
        },
      },
    });
    if (error) throw new Error(formatFriendlySupabaseError(error));
    if (!data.user) {
      throw new Error('Could not complete registration. Please try again.');
    }

    if (data.session) {
      await createProfileDocs(data.user, profileData);
      return { needsEmailConfirmation: false };
    }

    return {
      needsEmailConfirmation: true,
      message:
        'Account created! Please check your email inbox to confirm your address, then sign in. Your profile details are saved and ready to finish.',
    };
  };

  const completeOnboarding = async (profileData: CompleteProfileInput) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw new Error('Please sign in first.');
    await createProfileDocs(data.user, profileData);
  };

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    });
    if (error) throw new Error(formatFriendlySupabaseError(error));
  };

  const updatePassword = async (newPassword: string) => {
    if (newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(formatFriendlySupabaseError(error));
    setPasswordRecovery(false);
  };

  const dismissPasswordRecovery = () => setPasswordRecovery(false);

  const resendVerificationEmail = async () => {
    if (!user?.email) return;
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: user.email,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) throw new Error(formatFriendlySupabaseError(error));
  };

  const logout = async () => {
    if (user && profile && connectionStatus === 'ok') {
      try {
        await supabase
          .from('profiles')
          .update({ is_online: false, last_seen_at: new Date().toISOString() })
          .eq('id', user.uid);
      } catch {
        // ignore if offline
      }
    }
    await supabase.auth.signOut();
  };

  const deleteMyAccount = async () => {
    if (!user) return;
    const uid = user.uid;
    try {
      await supabase.from('dating_profiles').delete().eq('id', uid);
      await supabase.from('user_settings').delete().eq('id', uid);
      await supabase.from('profile_private').delete().eq('id', uid);
      await supabase.from('profiles').delete().eq('id', uid);
      await supabase.auth.signOut();
    } catch (err) {
      throw new Error(formatFriendlySupabaseError(err));
    }
  };

  const refreshProfile = async () => {
    if (!user) return;
    await loadUserRecords(user.uid);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        privateData,
        settings,
        authReady: authReady && profileChecked,
        needsOnboarding,
        isAdmin,
        passwordRecovery,
        schemaMissing,
        connectionStatus,
        connectionMessage,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        completeOnboarding,
        resetPassword,
        updatePassword,
        dismissPasswordRecovery,
        resendVerificationEmail,
        logout,
        deleteMyAccount,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
