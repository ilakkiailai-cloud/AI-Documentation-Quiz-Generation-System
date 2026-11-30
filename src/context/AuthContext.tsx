import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { authApi, setTokenProvider } from '../services/api';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  initializing: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (data: { name: string }) => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setTokenProvider(null);
        setUser(null);
        setInitializing(false);
        return;
      }

      setTokenProvider(async () => {
        if (!auth.currentUser) return null;
        return await auth.currentUser.getIdToken();
      });

      try {
        const res = await authApi.me();
        setUser(res.user);
      } catch (err) {
        console.error('Failed to synchronize Firebase user profile:', err);
        setUser({
          id: 0,
          uid: firebaseUser.uid,
          name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Learner',
          email: firebaseUser.email || '',
          created_at: new Date().toISOString(),
        });
      } finally {
        setInitializing(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const credential = await signInWithPopup(auth, googleAuthProvider);
    setTokenProvider(async () => await credential.user.getIdToken());
    const res = await authApi.me();
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setTokenProvider(null);
    setUser(null);
  }, []);

  const updateUserProfile = useCallback(async (data: { name: string }) => {
    const res = await authApi.updateProfile(data);
    setUser(res.user);
    return res.message;
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, initializing, signInWithGoogle, logout, updateUserProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
