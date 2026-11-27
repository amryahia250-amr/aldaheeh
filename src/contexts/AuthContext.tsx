import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, clearStoredToken, getStoredToken, setStoredToken } from '../lib/api';

export interface AuthUser {
  id: number;
  role: 'admin' | 'student';
  full_name: string;
  phone: string;
  parent_phone?: string | null;
  email?: string | null;
  email_verified?: boolean;
  governorate?: string | null;
  grade?: '1st' | '2nd' | '3rd' | null;
  is_active: boolean;
  avatar_url?: string | null;
  created_at?: string;
  last_login_at?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<AuthUser | null>;
  login: (phone: string, password: string) => Promise<{ user: AuthUser; redirectTo: string }>;
  register: (payload: Record<string, any>) => Promise<{ user: AuthUser; redirectTo: string }>;
  logout: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refreshUser: async () => null,
  login: async () => {
    throw new Error('AuthProvider missing');
  },
  register: async () => {
    throw new Error('AuthProvider missing');
  },
  logout: async () => {},
  setUser: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/auth?action=me');
      setUser(data.user);
      return data.user;
    } catch {
      clearStoredToken();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (phone: string, password: string) => {
    const data = await apiRequest<{ token: string; user: AuthUser; redirectTo: string }>('/api/auth', {
      method: 'POST',
      auth: false,
      body: { action: 'login', phone, password },
    });
    setStoredToken(data.token);
    setUser(data.user);
    return { user: data.user, redirectTo: data.redirectTo };
  };

  const register = async (payload: Record<string, any>) => {
    const data = await apiRequest<{ token: string; user: AuthUser; redirectTo: string }>('/api/auth', {
      method: 'POST',
      auth: false,
      body: { action: 'register', ...payload },
    });
    setStoredToken(data.token);
    setUser(data.user);
    return { user: data.user, redirectTo: data.redirectTo };
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth', { method: 'POST', body: { action: 'logout' } });
    } catch {
      // ignore
    }
    clearStoredToken();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, login, register, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
