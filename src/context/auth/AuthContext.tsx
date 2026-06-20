import React, { createContext, useContext, useEffect, useState } from 'react';
import { localDb } from '../../lib/localDb';
import { Profile } from '../../types';

interface User {
  id: string;
  email: string;
}

interface AuthContextType {
  session: { user: User } | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signUp: (email: string, password: string, displayName: string) => Promise<string | null>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const STORAGE_KEY = 'familytrace_auth';

function getStoredAuth(): { users: { email: string; password: string; userId: string }[] } {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return { users: [] };
  try {
    return JSON.parse(stored);
  } catch {
    return { users: [] };
  }
}

function setStoredAuth(data: { users: { email: string; password: string; userId: string }[] }): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const currentUser = localDb.getCurrentUser();
    if (currentUser) {
      setUser(currentUser);
      const prof = localDb.getProfile(currentUser.id);
      setProfile(prof || null);
    }
    setLoading(false);
  }, []);

  async function signUp(email: string, password: string, displayName: string): Promise<string | null> {
    const stored = getStoredAuth();
    const existing = stored.users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      return 'An account with this email already exists.';
    }

    const userId = crypto.randomUUID();
    stored.users.push({ email: email.toLowerCase(), password, userId });
    setStoredAuth(stored);

    const newProfile = localDb.createProfile({
      id: userId,
      display_name: displayName,
      avatar_color: localDb.AVATAR_COLORS[Math.floor(Math.random() * localDb.AVATAR_COLORS.length)],
    } as Omit<Profile, 'created_at'>);

    const newUser: User = { id: userId, email };
    localDb.setCurrentUser(newUser);
    setUser(newUser);
    setProfile(newProfile);

    return null;
  }

  async function signIn(email: string, password: string): Promise<string | null> {
    const stored = getStoredAuth();
    const existing = stored.users.find(
      u => u.email.toLowerCase() === email.toLowerCase() && u.password === password
    );

    if (!existing) {
      return 'Invalid email or password.';
    }

    const newUser: User = { id: existing.userId, email: existing.email };
    localDb.setCurrentUser(newUser);
    setUser(newUser);

    const prof = localDb.getProfile(existing.userId);
    setProfile(prof || null);

    return null;
  }

  async function signOut() {
    localDb.setCurrentUser(null);
    setUser(null);
    setProfile(null);
  }

  async function refreshProfile() {
    if (user) {
      const prof = localDb.getProfile(user.id);
      setProfile(prof || null);
    }
  }

  return (
    <AuthContext.Provider value={{
      session: user ? { user } : null,
      user,
      profile,
      loading,
      signUp,
      signIn,
      signOut,
      refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
