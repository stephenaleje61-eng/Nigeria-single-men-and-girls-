import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, formatFriendlyFirebaseError, googleProvider, testConnection } from '../lib/firebase';
import { BRAND, isValidAdultDob, normalizeUsername } from '../lib/constants';
import type { UserPrivate, UserProfile, UserSettings } from '../types';

export interface CompleteProfileInput {
  displayName: string;
  username: string;
  dateOfBirth: string;
  gender: UserProfile['gender'];
  state: string;
  city: string;
  bio: string;
  interests: string[];
  photoURL?: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  privateData: UserPrivate | null;
  settings: UserSettings | null;
  authReady: boolean;
  needsOnboarding: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, profileData: CompleteProfileInput) => Promise<void>;
  completeOnboarding: (profileData: CompleteProfileInput) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
  deleteMyAccount: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateData, setPrivateData] = useState<UserPrivate | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileChecked, setProfileChecked] = useState(false);
  const [isAdminDoc, setIsAdminDoc] = useState(false);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      if (!fbUser) {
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
    return unsub;
  }, []);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else {
          setProfile(null);
        }
        setProfileChecked(true);
      },
      (err) => {
        console.error('Profile listener error:', err);
        setProfileChecked(true);
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'user_private', uid),
      (snap) => {
        setPrivateData(snap.exists() ? (snap.data() as UserPrivate) : null);
      },
      () => {
        setPrivateData(null);
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'user_settings', uid),
      (snap) => {
        setSettings(snap.exists() ? (snap.data() as UserSettings) : null);
      },
      () => {
        setSettings(null);
      }
    );

    getDoc(doc(db, 'admin_users', uid))
      .then((snap) => setIsAdminDoc(snap.exists()))
      .catch(() => setIsAdminDoc(false));

    return () => {
      unsubProfile();
      unsubPrivate();
      unsubSettings();
    };
  }, [user]);

  const isAdmin =
    Boolean(user) &&
    ((user?.email?.toLowerCase() === BRAND.adminEmail.toLowerCase() && user?.emailVerified === true) || isAdminDoc);

  const needsOnboarding = Boolean(user && authReady && profileChecked && !profile);

  const createProfileDocs = async (fbUser: User, data: CompleteProfileInput) => {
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

    const usernameRef = doc(db, 'usernames', cleanUsername);
    const userRef = doc(db, 'users', fbUser.uid);
    const privateRef = doc(db, 'user_private', fbUser.uid);
    const settingsRef = doc(db, 'user_settings', fbUser.uid);

    await runTransaction(db, async (tx) => {
      const existingUsername = await tx.get(usernameRef);
      if (existingUsername.exists() && existingUsername.data()?.uid !== fbUser.uid) {
        throw new Error(`The username "@${cleanUsername}" is already taken. Please choose another.`);
      }

      tx.set(usernameRef, {
        uid: fbUser.uid,
        createdAt: serverTimestamp(),
      });

      tx.set(userRef, {
        uid: fbUser.uid,
        displayName: cleanDisplayName,
        username: cleanUsername,
        photoURL: (data.photoURL || fbUser.photoURL || '').slice(0, 300000),
        coverURL: '',
        bio: data.bio.trim().slice(0, 280),
        state: data.state || 'Lagos',
        city: data.city.trim().slice(0, 60),
        gender: data.gender || 'male',
        interests: data.interests.slice(0, 10),
        verified: false,
        membershipTier: 'free',
        isPrivate: false,
        showOnline: true,
        showProfileViews: true,
        isOnline: true,
        lastSeenAt: serverTimestamp(),
        followersCount: 0,
        followingCount: 0,
        friendsCount: 0,
        profileViewsCount: 0,
        boostCredits: 0,
        datingOptIn: false,
        isSuspended: false,
        isBanned: false,
        banReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(privateRef, {
        uid: fbUser.uid,
        email: fbUser.email || '',
        dateOfBirth: data.dateOfBirth,
        phone: '',
        accountStatus: 'active',
        appealNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(settingsRef, {
        uid: fbUser.uid,
        notifyFriendRequests: true,
        notifyMessages: true,
        notifyLikesComments: true,
        notifyMatches: true,
        notifyGroups: true,
        notifyAnnouncements: true,
        updatedAt: serverTimestamp(),
      });
    });

    const refreshed = await getDoc(userRef);
    if (refreshed.exists()) {
      setProfile(refreshed.data() as UserProfile);
    }
  };

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      throw new Error(formatFriendlyFirebaseError(err));
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      throw new Error(formatFriendlyFirebaseError(err));
    }
  };

  const registerWithEmail = async (email: string, password: string, profileData: CompleteProfileInput) => {
    const dobCheck = isValidAdultDob(profileData.dateOfBirth);
    if (!dobCheck.valid) {
      throw new Error(dobCheck.message || 'Only adults aged 18+ may register.');
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // non-fatal if email verification rate limited
      }
      await createProfileDocs(cred.user, profileData);
    } catch (err) {
      throw new Error(formatFriendlyFirebaseError(err));
    }
  };

  const completeOnboarding = async (profileData: CompleteProfileInput) => {
    if (!auth.currentUser) throw new Error('Please sign in first.');
    try {
      await createProfileDocs(auth.currentUser, profileData);
    } catch (err) {
      throw new Error(formatFriendlyFirebaseError(err));
    }
  };

  const resetPassword = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(formatFriendlyFirebaseError(err));
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      throw new Error(formatFriendlyFirebaseError(err));
    }
  };

  const logout = async () => {
    if (user && profile) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          isOnline: false,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore if offline
      }
    }
    await signOut(auth);
  };

  const deleteMyAccount = async () => {
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;
    const uname = profile?.username;
    try {
      if (uname) {
        await deleteDoc(doc(db, 'usernames', uname)).catch(() => {});
      }
      await deleteDoc(doc(db, 'dating_profiles', uid)).catch(() => {});
      await deleteDoc(doc(db, 'user_settings', uid)).catch(() => {});
      await deleteDoc(doc(db, 'user_private', uid)).catch(() => {});
      await deleteDoc(doc(db, 'users', uid)).catch(() => {});
      await deleteUser(auth.currentUser);
    } catch (err) {
      throw new Error(
        formatFriendlyFirebaseError(err) +
          ' (For security, please sign out and sign back in if Firebase requires recent login to delete your account.)'
      );
    }
  };

  const refreshProfile = async () => {
    if (!auth.currentUser) return;
    const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
    if (snap.exists()) setProfile(snap.data() as UserProfile);
  };

  // Optional convenience: seed default empty platform_settings doc if admin signs in for the first time
  useEffect(() => {
    if (!isAdmin) return;
    const settingsRef = doc(db, 'platform_settings', 'global');
    getDoc(settingsRef)
      .then((snap) => {
        if (!snap.exists()) {
          void setDoc(settingsRef, {
            premiumPriceNgn: 2000,
            vipPriceNgn: 5000,
            adBasicPriceNgn: 15000,
            adStandardPriceNgn: 25000,
            adFeaturedPriceNgn: 50000,
            announcementBanner: '',
            updatedAt: serverTimestamp(),
          });
        }
      })
      .catch(() => {});
  }, [isAdmin]);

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
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        completeOnboarding,
        resetPassword,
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
