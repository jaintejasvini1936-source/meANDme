import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { onSnapshot } from 'firebase/firestore';
import { auth, getFriendlyErrorMessage, googleProvider, handleFirestoreError, OperationType, testConnection } from '../lib/firebase';
import { ensureUserProfile, profileDocRef, updateProfileTheme } from '../services/notebookService';
import type { ThemeMode, UserProfile } from '../types/notebook';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const THEME_STORAGE_KEY = 'meandme_theme';

const AuthContext = createContext<AuthContextValue | null>(null);

function readInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage restrictions
    }
  }, [theme]);

  // Sync accessibility preference classes on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (profile?.accessibilityTextScale === 'large') {
      root.classList.add('text-scale-large');
    } else {
      root.classList.remove('text-scale-large');
    }
    if (profile?.accessibilityReducedMotion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }
    if (profile?.accessibilityHighContrast) {
      root.classList.add('high-contrast');
    } else {
      root.classList.remove('high-contrast');
    }
  }, [
    profile?.accessibilityTextScale,
    profile?.accessibilityReducedMotion,
    profile?.accessibilityHighContrast,
  ]);

  // Run startup Firestore reachability check
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);
      if (firebaseUser) {
        try {
          const ensured = await ensureUserProfile(firebaseUser, readInitialTheme());
          setProfile(ensured);
          if (ensured.theme === 'dark' || ensured.theme === 'light') {
            setThemeState(ensured.theme);
          }
        } catch (error) {
          setAuthError(getFriendlyErrorMessage(error));
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Live profile sync for authenticated user
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `users/${uid}/profile/main`;
    const unsub = onSnapshot(
      profileDocRef(uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          if (data.theme === 'dark' || data.theme === 'light') {
            setThemeState(data.theme);
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
    return unsub;
  }, [authReady, uid]);

  const setTheme = useCallback(
    async (next: ThemeMode) => {
      setThemeState(next);
      if (uid) {
        try {
          await updateProfileTheme(uid, next);
        } catch (error) {
          setAuthError(getFriendlyErrorMessage(error));
        }
      }
    },
    [uid]
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: unknown) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in window was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Your browser blocked the sign-in popup. Please allow popups for this site and try again.');
      } else {
        setAuthError(getFriendlyErrorMessage(error));
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setProfile(null);
    } catch (error) {
      setAuthError(getFriendlyErrorMessage(error));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      authBusy,
      authError,
      theme,
      setTheme,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
    }),
    [user, profile, authReady, authBusy, authError, theme, setTheme, signInWithGoogle, signOutUser, clearAuthError]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
