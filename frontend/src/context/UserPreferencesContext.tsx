import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  getPreferences,
  patchPreferences,
  resetPreferences as resetPreferencesRequest,
  type PreferencesDto,
  type PreferencesPatch,
} from '../services/api/me';
import { applyFormatPreferences } from '../utils/format';
import { useAuth } from './AuthContext';
import { useAuthorization } from '../security/useAuthorization';

interface UserPreferencesContextValue {
  preferences: PreferencesDto | null;
  loading: boolean;
  /** Saves the given fields (PATCH) and applies the server's answer immediately. */
  updatePreferences: (next: PreferencesPatch) => Promise<PreferencesDto>;
  resetPreferences: () => Promise<PreferencesDto>;
  refreshPreferences: () => Promise<void>;
}

const UserPreferencesContext = createContext<UserPreferencesContextValue | undefined>(undefined);

function applyDocumentPrefs(prefs: PreferencesDto) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  let effectiveTheme = prefs.theme || 'system';
  if (effectiveTheme === 'system' && typeof window !== 'undefined' && window.matchMedia) {
    effectiveTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  root.setAttribute('data-theme', effectiveTheme);
  root.setAttribute('data-density', prefs.layoutDensity || 'comfortable');
  root.setAttribute('data-motion', prefs.reducedMotion ? 'reduced' : 'normal');
  root.setAttribute('data-contrast', prefs.highContrast ? 'high' : 'normal');
  applyFormatPreferences({
    currency: prefs.defaultCurrency,
    currencyDisplayStyle: prefs.currencyDisplayStyle,
    decimalPrecision: prefs.decimalPrecision,
    indianNumberGrouping: prefs.indianNumberGrouping,
    dateFormat: prefs.dateFormat,
  });
}

function resetDocumentPrefs() {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    ['data-theme', 'data-density', 'data-motion', 'data-contrast'].forEach((attr) => root.removeAttribute(attr));
  }
  applyFormatPreferences({
    currency: 'INR',
    currencyDisplayStyle: 'SYMBOL',
    decimalPrecision: 2,
    indianNumberGrouping: true,
    dateFormat: 'DD/MM/YYYY',
  });
}

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
  const { isReady, can } = useAuthorization();
  const { user } = useAuth();
  // Personal preferences (`/api/v1/me/preferences`): never request them for anonymous visitors,
  // while the session is loading, or for a role that does not hold the capability.
  const canLoad = isReady && can('preferences.view.self');
  const sessionKey = canLoad ? (user?.id ?? null) : null;

  const [loaded, setLoaded] = useState<{ key: string; preferences: PreferencesDto } | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const activeKey = useRef<string | null>(null);
  activeKey.current = sessionKey;

  // Only ever expose preferences that belong to the current session.
  const preferences = loaded && loaded.key === sessionKey ? loaded.preferences : null;
  const loading = sessionKey !== null && loadingKey === sessionKey;

  const refreshPreferences = useCallback(async () => {
    const key = activeKey.current;
    if (key === null) return;
    setLoadingKey(key);
    try {
      const p = await getPreferences();
      if (activeKey.current !== key) return;
      setLoaded({ key, preferences: p });
      applyDocumentPrefs(p);
    } catch {
      // Graceful fallback before backend boot / unit test mock
    } finally {
      setLoadingKey((current) => (current === key ? null : current));
    }
  }, []);

  useEffect(() => {
    if (sessionKey === null) {
      // Session ended or changed: drop the previous user's preferences and fall back to defaults.
      setLoaded(null);
      resetDocumentPrefs();
      return;
    }
    void refreshPreferences();
  }, [sessionKey, refreshPreferences]);

  useEffect(() => {
    if (!preferences || preferences.theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyDocumentPrefs(preferences);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, [preferences]);

  const updatePreferences = useCallback(async (next: PreferencesPatch) => {
    const key = activeKey.current;
    const saved = await patchPreferences(next);
    // The user may have signed out or switched while the request was in flight: never apply
    // (or cache) a response under a different session.
    if (key !== null && activeKey.current === key) {
      setLoaded({ key, preferences: saved });
      applyDocumentPrefs(saved);
    }
    return saved;
  }, []);

  const resetPreferences = useCallback(async () => {
    const key = activeKey.current;
    const reset = await resetPreferencesRequest();
    if (key !== null && activeKey.current === key) {
      setLoaded({ key, preferences: reset });
      applyDocumentPrefs(reset);
    }
    return reset;
  }, []);

  return (
    <UserPreferencesContext.Provider
      value={{ preferences, loading, updatePreferences, resetPreferences, refreshPreferences }}
    >
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences() {
  const ctx = useContext(UserPreferencesContext);
  if (!ctx) {
    throw new Error('useUserPreferences must be used within UserPreferencesProvider');
  }
  return ctx;
}
