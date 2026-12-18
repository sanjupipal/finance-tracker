import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FORBIDDEN_EVENT, getJson, postJson, postVoid, UNAUTHORIZED_EVENT } from '../services/http/client';
import type { Role } from '../security/roles';

export type UserRole = Role;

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
  /** True when a previously valid session was rejected by the server (expired or revoked). */
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  /** Re-reads the identity and role from the backend session (e.g. after an unexpected 403). */
  refreshSession: () => Promise<void>;
}

/** Minimum gap between role re-syncs triggered by 403 responses, so a burst of denials is one request. */
const FORBIDDEN_RESYNC_INTERVAL_MS = 5_000;

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const loginInFlight = useRef<Promise<AuthUser> | null>(null);
  const refreshInFlight = useRef<Promise<void> | null>(null);
  const lastForbiddenResync = useRef(0);
  const currentRole = useRef<UserRole | null>(null);

  const clearSession = useCallback(() => {
    currentRole.current = null;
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
        currentRole.current = me.role;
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

  const refreshSession = useCallback((): Promise<void> => {
    if (refreshInFlight.current) return refreshInFlight.current;
    const request = getJson<AuthUser>('/api/v1/auth/me')
      .then((me) => {
        // Cached data was fetched under the previous role; do not let it outlive a role change.
        if (currentRole.current !== null && currentRole.current !== me.role) queryClient.clear();
        currentRole.current = me.role;
        setUser(me);
        setStatus('authenticated');
      })
      .catch(() => {
        // /me failing means the session is gone; permissions must not outlive it.
        setSessionExpired(true);
        clearSession();
      })
      .finally(() => {
        refreshInFlight.current = null;
      });
    refreshInFlight.current = request;
    return request;
  }, [clearSession, queryClient]);

  // A 403 on a request the UI believed was allowed means the role drifted (changed or revoked
  // server-side). Re-sync the role from the backend instead of trusting stale client state.
  useEffect(() => {
    const onForbidden = () => {
      const now = Date.now();
      if (now - lastForbiddenResync.current < FORBIDDEN_RESYNC_INTERVAL_MS) return;
      lastForbiddenResync.current = now;
      void refreshSession();
    };
    window.addEventListener(FORBIDDEN_EVENT, onForbidden);
    return () => window.removeEventListener(FORBIDDEN_EVENT, onForbidden);
  }, [refreshSession]);

  const login = useCallback((email: string, password: string) => {
    // Duplicate submissions share one request instead of racing two session rotations.
    if (loginInFlight.current) return loginInFlight.current;
    const request = postJson<AuthUser>('/api/v1/auth/login', { email, password })
      .then((me) => {
        queryClient.clear();
        setSessionExpired(false);
        currentRole.current = me.role;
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
    sessionExpired,
    login,
    register,
    logout,
    refreshSession,
  }), [status, user, sessionExpired, login, register, logout, refreshSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
