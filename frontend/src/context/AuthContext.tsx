import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getJson, postJson, postVoid, UNAUTHORIZED_EVENT } from '../services/http/client';

export type UserRole = 'USER' | 'ADMIN';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  isAdmin: boolean;
  /** True when a previously valid session was rejected by the server (expired or revoked). */
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const loginInFlight = useRef<Promise<AuthUser> | null>(null);

  const clearSession = useCallback(() => {
    setUser(null);
    setStatus('anonymous');
    queryClient.clear();
  }, [queryClient]);

  // Session restoration: the HttpOnly session cookie is sent automatically, so /me tells us
  // whether a session is still valid after a browser refresh.
  useEffect(() => {
    let cancelled = false;
    getJson<AuthUser>('/api/v1/auth/me')
      .then((me) => {
        if (cancelled) return;
        setUser(me);
        setStatus('authenticated');
      })
      .catch(() => {
        if (!cancelled) clearSession();
      });
    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  // Any authenticated request that comes back 401 means the session expired or was revoked.
  useEffect(() => {
    const onUnauthorized = () => {
      setSessionExpired(true);
      clearSession();
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [clearSession]);

  const login = useCallback((email: string, password: string) => {
    // Duplicate submissions share one request instead of racing two session rotations.
    if (loginInFlight.current) return loginInFlight.current;
    const request = postJson<AuthUser>('/api/v1/auth/login', { email, password })
      .then((me) => {
        queryClient.clear();
        setSessionExpired(false);
        setUser(me);
        setStatus('authenticated');
        return me;
      })
      .finally(() => {
        loginInFlight.current = null;
      });
    loginInFlight.current = request;
    return request;
  }, [queryClient]);

  const register = useCallback(async (input: RegisterInput) => {
    await postJson('/api/v1/auth/register', input);
  }, []);

  const logout = useCallback(async () => {
    try {
      await postVoid('/api/v1/auth/logout');
    } catch {
      // Local state is cleared regardless; the server-side session is invalidated when the request succeeds.
    } finally {
      setSessionExpired(false);
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(() => ({
    status,
    user,
    isAdmin: user?.role === 'ADMIN',
    sessionExpired,
    login,
    register,
    logout,
  }), [status, user, sessionExpired, login, register, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
