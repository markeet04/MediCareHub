import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthUser, ChangePasswordRequest, LoginRequest, LoginResponse } from '@hp/shared';
import { api, refreshSession, sessionStore } from '@/lib/api-client';

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  status: Status;
  user: AuthUser | null;
  login: (body: LoginRequest) => Promise<AuthUser>;
  logout: () => Promise<void>;
  changePassword: (body: ChangePasswordRequest) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const unsubscribe = sessionStore.subscribe((s) => {
      setUser(s?.user ?? null);
      setStatus(s ? 'authenticated' : 'anonymous');
    });
    // Restore the session from the httpOnly refresh cookie (page reload, new tab).
    void refreshSession();
    return unsubscribe;
  }, []);

  const login = useCallback(async (body: LoginRequest) => {
    const res = await api<LoginResponse>('/auth/login', { method: 'POST', body, anonymous: true });
    sessionStore.set(res);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await api<void>('/auth/logout', { method: 'POST', anonymous: true }).catch(() => undefined);
    sessionStore.set(null);
    queryClient.clear();
  }, [queryClient]);

  const changePassword = useCallback(async (body: ChangePasswordRequest) => {
    const res = await api<LoginResponse>('/auth/change-password', { method: 'POST', body });
    sessionStore.set(res);
  }, []);

  const value = useMemo(() => ({ status, user, login, logout, changePassword }), [status, user, login, logout, changePassword]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** The signed-in user; only use below <RequireAuth>. */
export function useUser(): AuthUser {
  const { user } = useAuth();
  if (!user) throw new Error('useUser called without an authenticated user');
  return user;
}
