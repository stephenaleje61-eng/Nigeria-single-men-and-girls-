import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, EyeOff, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  INTEREST_OPTIONS,
  isValidAdultDob,
  NIGERIAN_STATES,
  normalizeUsername,
} from '../lib/constants';
import type { UserProfile } from '../types';
import { NGCLogo } from './NGCLogo';

interface AuthModalProps {
  initialMode?: 'login' | 'register' | 'reset';
  onboardingOnly?: boolean;
  onClose?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode = 'register',
  onboardingOnly = false,
  onClose,
}) => {
  const { user, signInWithGoogle, signInWithEmail, registerWithEmail, completeOnboarding, resetPassword, logout } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(onboardingOnly ? 'register' : initialMode);
  const [step, setStep] = useState<1 | 2>(onboardingOnly ? 2 : 1);

  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [username, setUsername] = useState(
    user?.displayName ? normalizeUsername(user.displayName.replace(/\s+/g, '_')) : ''
  );
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<UserProfile['gender']>('male');
  const [state, setState] = useState<string>('Lagos');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState<string[]>(['Football', 'Tech & Startups']);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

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
      onClose?.();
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
        state,
        city: city.trim(),
        bio: bio.trim(),
        interests,
      };
      if (onboardingOnly) {
        await completeOnboarding(payload);
      } else {
        await registerWithEmail(email, password, payload);
      }
      onClose?.();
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
      <div className="relative w-full max-w-lg rounded-2xl border border-[#D8E2DC] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6 sm:p-8 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4">
          <NGCLogo compact />
          {!onboardingOnly && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#4A6158] dark:text-[#A3BEB3] hover:text-[#172B24] dark:hover:text-white cursor-pointer"
              aria-label="Close authentication modal"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <h2 className="mt-4 font-display text-2xl font-bold text-[#172B24] dark:text-white tracking-tight">
          {onboardingOnly
            ? 'Complete your 18+ profile'
            : mode === 'login'
            ? 'Welcome back'
            : mode === 'reset'
            ? 'Reset your password'
            : step === 1
            ? 'Join NAIJA GUYS CONNECT'
            : 'Tell us about you'}
        </h2>
        <p className="mt-1 text-sm text-[#4A6158] dark:text-[#A3BEB3]">
          {onboardingOnly
            ? 'Your date of birth and email are stored privately and never shown on your public profile.'
            : mode === 'login'
            ? 'Sign in to access your feed, chats, and communities.'
            : mode === 'reset'
            ? 'Enter the email associated with your account to receive a recovery link.'
            : 'Strictly for adults aged 18 and above across Nigeria.'}
        </p>

        {!onboardingOnly && mode !== 'reset' && step === 1 && (
          <div className="mt-5">
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy}
              className="w-full flex items-center justify-center gap-3 rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-4 py-2.5 text-sm font-medium text-[#172B24] dark:text-white hover:bg-[#F4F7F5] dark:hover:bg-[#113A2F] transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continue with Google
            </button>

            <div className="my-5 flex items-center gap-3 text-xs text-[#6B8279]">
              <span className="h-px flex-1 bg-[#E1EAE5] dark:bg-[#1D3C32]" />
              <span>or use email</span>
              <span className="h-px flex-1 bg-[#E1EAE5] dark:bg-[#1D3C32]" />
            </div>
          </div>
        )}

        {mode === 'login' && !onboardingOnly && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3.5 py-2.5 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#172B24] dark:text-[#DCE9E2]">Password</label>
                <button
                  type="button"
                  onClick={() => { setMode('reset'); setError(''); }}
                  className="text-xs font-medium text-[#087443] dark:text-[#D4AF37] hover:underline cursor-pointer"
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
                  className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3.5 py-2.5 pr-10 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B8279] cursor-pointer"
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
              className="w-full rounded-lg bg-[#087443] py-2.5 text-sm font-medium text-white hover:bg-[#065C35] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Signing in…' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'reset' && !onboardingOnly && (
          <form onSubmit={handleResetSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3.5 py-2.5 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
              />
            </div>
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            {info && (
              <p className="flex items-center gap-2 text-xs text-[#087443] dark:text-[#5DD49B]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {info}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[#087443] py-2.5 text-sm font-medium text-white hover:bg-[#065C35] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Sending link…' : 'Send Reset Link'}
            </button>
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
              className="w-full text-xs font-medium text-[#4A6158] dark:text-[#A3BEB3] hover:text-[#172B24] dark:hover:text-white cursor-pointer"
            >
              Back to Sign In
            </button>
          </form>
        )}

        {mode === 'register' && step === 1 && !onboardingOnly && (
          <form onSubmit={handleRegisterNext} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3.5 py-2.5 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3.5 py-2.5 pr-10 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B8279] cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#087443] py-2.5 text-sm font-medium text-white hover:bg-[#065C35] transition-colors cursor-pointer"
            >
              Continue to Profile
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {(onboardingOnly || (mode === 'register' && step === 2)) && (
          <form onSubmit={handleCompleteProfile} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">Display name</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Chinedu Okafor"
                  className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">Username</label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={username}
                  onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                  placeholder="chinedu_lagos"
                  className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm font-mono text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">Date of birth (18+)</label>
                <input
                  type="date"
                  required
                  max={maxDob}
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as UserProfile['gender'])}
                  className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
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
                <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">State</label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
                >
                  {NIGERIAN_STATES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">City (optional)</label>
                <input
                  type="text"
                  maxLength={60}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Ikeja, Wuse, GRA"
                  className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1">Short biography</label>
              <textarea
                rows={2}
                maxLength={280}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="What are you into? Football, tech, music, good conversation..."
                className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-2">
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
                          ? 'bg-[#087443] text-white'
                          : 'bg-[#EEF3F0] dark:bg-[#143329] text-[#354E45] dark:text-[#BFD3CB] hover:bg-[#DFE9E3] dark:hover:bg-[#1C4537]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-[#F4F7F5] dark:bg-[#092B23] p-3 text-xs text-[#4A6158] dark:text-[#A3BEB3]">
              <ShieldCheck className="h-4 w-4 text-[#087443] dark:text-[#D4AF37] shrink-0 mt-0.5" />
              <span>By joining you confirm you are 18+ and agree to follow our NDPA 2023 privacy policy and anti-scam community rules.</span>
            </div>

            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

            <div className="flex items-center gap-3 pt-1">
              {!onboardingOnly && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] px-4 py-2.5 text-sm font-medium text-[#4A6158] dark:text-[#A3BEB3] cursor-pointer"
                >
                  Back
                </button>
              )}
              {onboardingOnly && (
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] px-4 py-2.5 text-sm font-medium text-[#4A6158] dark:text-[#A3BEB3] cursor-pointer"
                >
                  Sign Out
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-lg bg-[#087443] py-2.5 text-sm font-medium text-white hover:bg-[#065C35] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Creating profile…' : onboardingOnly ? 'Save Profile & Enter' : 'Create Account'}
              </button>
            </div>
          </form>
        )}

        {!onboardingOnly && mode !== 'reset' && step === 1 && (
          <p className="mt-5 text-center text-xs text-[#4A6158] dark:text-[#A3BEB3]">
            {mode === 'login' ? (
              <>
                New to NAIJA GUYS CONNECT?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('register'); setError(''); }}
                  className="font-semibold text-[#087443] dark:text-[#D4AF37] hover:underline cursor-pointer"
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
                  className="font-semibold text-[#087443] dark:text-[#D4AF37] hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
};
