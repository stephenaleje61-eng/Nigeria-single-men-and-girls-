import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Camera, CheckCircle2, Eye, EyeOff, ShieldCheck, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import {
  INTEREST_OPTIONS,
  isValidAdultDob,
  NIGERIAN_STATES,
  normalizeUsername,
  RELATIONSHIP_INTENTS,
} from '../lib/constants';
import type { UserProfile } from '../types';
import { NGCLogo } from './NGCLogo';

interface AuthModalProps {
  initialMode?: 'login' | 'register' | 'reset' | 'set_password';
  onboardingOnly?: boolean;
  onClose?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode = 'register',
  onboardingOnly = false,
  onClose,
}) => {
  const { user, signInWithGoogle, signInWithEmail, registerWithEmail, completeOnboarding, resetPassword, updatePassword, logout } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'reset' | 'set_password'>(onboardingOnly ? 'register' : initialMode);
  const [step, setStep] = useState<1 | 2>(onboardingOnly ? 2 : 1);

  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [username, setUsername] = useState(
    user?.displayName ? normalizeUsername(user.displayName.replace(/\s+/g, '_')) : ''
  );
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<UserProfile['gender']>('male');
  const [relationshipIntent, setRelationshipIntent] = useState<UserProfile['relationshipIntent']>('');
  const [state, setState] = useState<string>('Lagos');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState<string[]>(['Music', 'Tech & Startups']);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>(user?.photoURL || '');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [awaitingEmailConfirm, setAwaitingEmailConfirm] = useState(false);

  // Pre-fill profile fields from Supabase user_metadata when returning after email confirmation
  useEffect(() => {
    if (!onboardingOnly) return;
    supabase.auth.getUser().then(({ data }) => {
      const meta = data.user?.user_metadata || {};
      if (meta.full_name && !displayName) setDisplayName(String(meta.full_name));
      if (meta.username && !username) setUsername(normalizeUsername(String(meta.username)));
      if (meta.date_of_birth && !dateOfBirth) setDateOfBirth(String(meta.date_of_birth));
      if (meta.gender) setGender(meta.gender as UserProfile['gender']);
      if (meta.relationship_intent) setRelationshipIntent(meta.relationship_intent as UserProfile['relationshipIntent']);
      if (meta.state) setState(String(meta.state));
      if (meta.city) setCity(String(meta.city));
      if (meta.bio) setBio(String(meta.bio));
      if (Array.isArray(meta.interests) && meta.interests.length > 0) {
        setInterests(meta.interests.map(String));
      }
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onboardingOnly]);

  // Revoke object URL on cleanup
  useEffect(() => {
    return () => {
      if (photoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(photoPreview);
      }
    };
  }, [photoPreview]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Profile picture must be a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile picture must be smaller than 5 MB.');
      return;
    }
    if (photoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : prev.length < 10 ? [...prev, item] : prev
    );
  };

  const handleGoogle = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signInWithEmail(email, password);
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await resetPassword(email);
      setInfo('Password reset email sent. Check your inbox and spam folder.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await updatePassword(password);
      setInfo('Your password has been updated successfully.');
      setTimeout(() => onClose?.(), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.includes('@')) return setError('Enter a valid email address.');
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    setStep(2);
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const cleanUser = normalizeUsername(username);
    if (displayName.trim().length < 2) return setError('Display name must be at least 2 characters.');
    if (cleanUser.length < 3) return setError('Username must be at least 3 characters (letters, numbers, underscores).');
    const dobCheck = isValidAdultDob(dateOfBirth);
    if (!dobCheck.valid) return setError(dobCheck.message || 'Only adults aged 18+ can join.');
    if (interests.length === 0) return setError('Please pick at least one interest.');

    setBusy(true);
    try {
      const payload = {
        displayName: displayName.trim(),
        username: cleanUser,
        dateOfBirth,
        gender,
        relationshipIntent,
        state,
        city: city.trim(),
        bio: bio.trim(),
        interests,
        photoFile,
      };
      if (onboardingOnly) {
        await completeOnboarding(payload);
        onClose?.();
      } else {
        const result = await registerWithEmail(email, password, payload);
        if (result.needsEmailConfirmation) {
          setAwaitingEmailConfirm(true);
          setInfo(result.message || 'Please check your email inbox to confirm your account, then sign in.');
        } else {
          onClose?.();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your profile.');
    } finally {
      setBusy(false);
    }
  };

  const maxDob = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return d.toISOString().split('T')[0];
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-lg rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 sm:p-8 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4">
          <NGCLogo compact />
          {!onboardingOnly && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#52525B] dark:text-[#B8A9C6] hover:text-[#18181B] dark:hover:text-white cursor-pointer"
              aria-label="Close authentication modal"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <h2 className="mt-4 font-display text-2xl font-bold text-[#18181B] dark:text-white tracking-tight">
          {awaitingEmailConfirm
            ? 'Confirm your email address'
            : onboardingOnly
            ? 'Complete your 18+ profile'
            : mode === 'set_password'
            ? 'Choose a new password'
            : mode === 'login'
            ? 'Welcome back'
            : mode === 'reset'
            ? 'Reset your password'
            : step === 1
            ? 'Join NIGERIA SINGLE GIRLS AND BOYS'
            : 'Tell us about you'}
        </h2>
        <p className="mt-1 text-sm text-[#52525B] dark:text-[#B8A9C6]">
          {awaitingEmailConfirm
            ? 'We sent a verification link to your inbox.'
            : onboardingOnly
            ? 'Your date of birth and email are stored privately and never shown on your public profile.'
            : mode === 'set_password'
            ? 'Enter a strong new password (at least 6 characters) to regain access to your account.'
            : mode === 'login'
            ? 'Sign in to access your feed, chats, and communities.'
            : mode === 'reset'
            ? 'Enter the email associated with your account to receive a recovery link.'
            : 'Strictly for adults aged 18 and above across Nigeria.'}
        </p>

        {awaitingEmailConfirm ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#2E1049] p-4 text-sm text-[#2E1049] dark:text-[#F4EFF8]">
              <CheckCircle2 className="h-5 w-5 text-[#581C87] dark:text-[#D4AF37] shrink-0 mt-0.5" />
              <p className="leading-relaxed">{info}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAwaitingEmailConfirm(false);
                setInfo('');
                setMode('login');
                setStep(1);
              }}
              className="w-full rounded-lg bg-[#581C87] py-2.5 text-sm font-medium text-white hover:bg-[#4C1D95] transition-colors cursor-pointer"
            >
              Go to Sign In
            </button>
          </div>
        ) : (
          <>
            {!onboardingOnly && mode !== 'reset' && mode !== 'set_password' && step === 1 && (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-3 rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-4 py-2.5 text-sm font-medium text-[#18181B] dark:text-white hover:bg-[#FAF7FB] dark:hover:bg-[#2E1D3E] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  Continue with Google
                </button>

                <div className="my-5 flex items-center gap-3 text-xs text-[#71717A]">
                  <span className="h-px flex-1 bg-[#E8DFEE] dark:bg-[#32243F]" />
                  <span>or use email</span>
                  <span className="h-px flex-1 bg-[#E8DFEE] dark:bg-[#32243F]" />
                </div>
              </div>
            )}

            {mode === 'login' && !onboardingOnly && (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Email address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3.5 py-2.5 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[#18181B] dark:text-[#E8DFEE]">Password</label>
                    <button
                      type="button"
                      onClick={() => { setMode('reset'); setError(''); }}
                      className="text-xs font-medium text-[#581C87] dark:text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3.5 py-2.5 pr-10 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A] cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-[#581C87] py-2.5 text-sm font-medium text-white hover:bg-[#4C1D95] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Signing in…' : 'Sign In'}
                </button>
              </form>
            )}

            {mode === 'reset' && !onboardingOnly && (
              <form onSubmit={handleResetSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Email address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3.5 py-2.5 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                  />
                </div>
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                {info && (
                  <p className="flex items-center gap-2 text-xs text-[#581C87] dark:text-[#F9A8D4]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {info}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-[#581C87] py-2.5 text-sm font-medium text-white hover:bg-[#4C1D95] disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Sending link…' : 'Send Reset Link'}
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError(''); setInfo(''); }}
                  className="w-full text-xs font-medium text-[#52525B] dark:text-[#B8A9C6] hover:text-[#18181B] dark:hover:text-white cursor-pointer"
                >
                  Back to Sign In
                </button>
              </form>
            )}

            {mode === 'set_password' && !onboardingOnly && (
              <form onSubmit={handleSetPasswordSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">New password</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3.5 py-2.5 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Confirm new password</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3.5 py-2.5 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                  />
                </div>
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                {info && (
                  <p className="flex items-center gap-2 text-xs text-[#581C87] dark:text-[#F9A8D4]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {info}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-[#581C87] py-2.5 text-sm font-medium text-white hover:bg-[#4C1D95] disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Updating password…' : 'Save New Password'}
                </button>
              </form>
            )}

            {mode === 'register' && step === 1 && !onboardingOnly && (
              <form onSubmit={handleRegisterNext} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Email address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3.5 py-2.5 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3.5 py-2.5 pr-10 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A] cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#581C87] py-2.5 text-sm font-medium text-white hover:bg-[#4C1D95] transition-colors cursor-pointer"
                >
                  Continue to Profile
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {(onboardingOnly || (mode === 'register' && step === 2)) && (
              <form onSubmit={handleCompleteProfile} className="mt-5 space-y-4">
                {/* Optional Profile Picture Upload */}
                <div className="flex items-center gap-4">
                  <div className="relative h-16 w-16 shrink-0 rounded-full overflow-hidden border-2 border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#F3ECF8] dark:bg-[#2E1049] flex items-center justify-center">
                    {photoPreview ? (
                      <img src={photoPreview} alt="Profile preview" className="h-full w-full object-cover" />
                    ) : (
                      <Camera className="h-6 w-6 text-[#581C87] dark:text-[#D4AF37]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoSelect}
                      className="hidden"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-[#FAF7FB] dark:bg-[#2E1049] px-3 py-1.5 text-xs font-medium text-[#581C87] dark:text-[#F9A8D4] cursor-pointer"
                      >
                        {photoFile ? 'Change photo' : 'Add profile photo'}
                      </button>
                      {photoFile && (
                        <button
                          type="button"
                          onClick={() => {
                            if (photoPreview.startsWith('blob:')) URL.revokeObjectURL(photoPreview);
                            setPhotoFile(null);
                            setPhotoPreview(user?.photoURL || '');
                          }}
                          className="text-xs text-[#71717A] hover:text-red-600 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[#71717A]">Optional · JPEG, PNG or WebP (max 5 MB)</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Display name</label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Chinedu Okafor"
                      className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Username</label>
                    <input
                      type="text"
                      required
                      maxLength={24}
                      value={username}
                      onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                      placeholder="chinedu_lagos"
                      className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm font-mono text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Date of birth (18+)</label>
                    <input
                      type="date"
                      required
                      max={maxDob}
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Gender</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as UserProfile['gender'])}
                      className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">State</label>
                    <select
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                    >
                      {NIGERIAN_STATES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">City (optional)</label>
                    <input
                      type="text"
                      maxLength={60}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Ikeja, Wuse, GRA"
                      className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#110D16] px-3 py-2 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Looking for (optional)</label>
                  <select
                    value={relationshipIntent || ''}
                    onChange={(e) => setRelationshipIntent(e.target.value as UserProfile['relationshipIntent'])}
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#110D16] px-3 py-2 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                  >
                    <option value="">Prefer not to say yet</option>
                    {RELATIONSHIP_INTENTS.map((goal) => (
                      <option key={goal} value={goal}>{goal}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1">Short biography</label>
                  <textarea
                    rows={2}
                    maxLength={280}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="What are you into? Football, tech, music, good conversation..."
                    className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#2E1049] px-3 py-2 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-2">
                    Select interests ({interests.length}/10)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {INTEREST_OPTIONS.map((item) => {
                      const active = interests.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleInterest(item)}
                          className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#581C87] text-white'
                              : 'bg-[#F3ECF8] dark:bg-[#2A1F36] text-[#3F3F46] dark:text-[#D5C9E0] hover:bg-[#EADFF2] dark:hover:bg-[#382748]'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-lg bg-[#FAF7FB] dark:bg-[#2E1049] p-3 text-xs text-[#52525B] dark:text-[#B8A9C6]">
                  <ShieldCheck className="h-4 w-4 text-[#581C87] dark:text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>By joining you confirm you are 18+ and agree to follow our NDPA 2023 privacy policy and anti-scam community rules.</span>
                </div>

                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

                <div className="flex items-center gap-3 pt-1">
                  {!onboardingOnly && (
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-4 py-2.5 text-sm font-medium text-[#52525B] dark:text-[#B8A9C6] cursor-pointer"
                    >
                      Back
                    </button>
                  )}
                  {onboardingOnly && (
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] px-4 py-2.5 text-sm font-medium text-[#52525B] dark:text-[#B8A9C6] cursor-pointer"
                    >
                      Sign Out
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 rounded-lg bg-[#581C87] py-2.5 text-sm font-medium text-white hover:bg-[#4C1D95] transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Creating profile…' : onboardingOnly ? 'Save Profile & Enter' : 'Create Account'}
                  </button>
                </div>
              </form>
            )}

            {!onboardingOnly && mode !== 'reset' && mode !== 'set_password' && step === 1 && (
              <p className="mt-5 text-center text-xs text-[#52525B] dark:text-[#B8A9C6]">
                {mode === 'login' ? (
                  <>
                    New to NIGERIA SINGLE GIRLS AND BOYS?{' '}
                    <button
                      type="button"
                      onClick={() => { setMode('register'); setError(''); }}
                      className="font-semibold text-[#581C87] dark:text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      Join Now
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => { setMode('login'); setError(''); }}
                      className="font-semibold text-[#581C87] dark:text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      Sign In
                    </button>
                  </>
                )}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
};
