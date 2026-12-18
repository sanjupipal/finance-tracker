import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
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

export type ThemePreference = 'light' | 'dark' | 'system';

/** Pre-paint cache read by `public/theme-init.js`. `owner` keeps one user's look from reaching another. */
export const LOOK_CACHE_KEY = 'finance-tracker-look';

interface CachedLook {
  owner: string;
  theme: ThemePreference;
  density: string;
  motion: string;
  contrast: string;
}

function readCachedLook(): CachedLook | null {
  try {
    return JSON.parse(window.localStorage.getItem(LOOK_CACHE_KEY) ?? 'null') as CachedLook | null;
  } catch {
    return null;
  }
}

function writeCachedLook(look: CachedLook | null) {
  try {
    if (look) window.localStorage.setItem(LOOK_CACHE_KEY, JSON.stringify(look));
    else window.localStorage.removeItem(LOOK_CACHE_KEY);
  } catch {
    // Storage can be unavailable (private mode); only the first paint is affected.
  }
}

const DARK_QUERY = '(prefers-color-scheme: dark)';

function prefersDark(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.(DARK_QUERY).matches);
}

function subscribeToColorScheme(onChange: () => void): () => void {
  const mq = typeof window !== 'undefined' ? window.matchMedia?.(DARK_QUERY) : undefined;
  mq?.addEventListener?.('change', onChange);
  return () => mq?.removeEventListener?.('change', onChange);
}

function documentTheme(): string | null {
  return typeof document === 'undefined' ? null : document.documentElement.getAttribute('data-theme');
}

function subscribeToDocumentTheme(onChange: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => undefined;
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

function applyDocumentPrefs(prefs: PreferencesDto, owner: string) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const theme = (prefs.theme || 'light') as ThemePreference;
  let effectiveTheme: string = theme;
  if (theme === 'system' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    effectiveTheme = prefersDark() ? 'dark' : 'light';
  }
  const density = prefs.layoutDensity || 'comfortable';
  const motion = prefs.reducedMotion ? 'reduced' : 'normal';
  const contrast = prefs.highContrast ? 'high' : 'normal';
  root.setAttribute('data-theme', effectiveTheme);
  root.setAttribute('data-density', density);
  root.setAttribute('data-motion', motion);
  root.setAttribute('data-contrast', contrast);
  writeCachedLook({ owner, theme, density, motion, contrast });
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
  writeCachedLook(null);
  applyFormatPreferences({
    currency: 'INR',
    currencyDisplayStyle: 'SYMBOL',
    decimalPrecision: 2,
    indianNumberGrouping: true,
    dateFormat: 'DD/MM/YYYY',
  });
}

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
  const { status, isReady, can } = useAuthorization();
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
      applyDocumentPrefs(p, key);
    } catch {
      // Graceful fallback before backend boot / unit test mock
    } finally {
      setLoadingKey((current) => (current === key ? null : current));
    }
  }, []);

  useEffect(() => {
    // Until the session is known, keep the look `theme-init.js` painted.
    if (status === 'loading') return;
    if (sessionKey === null) {
      // Session ended or changed: drop the previous user's preferences and fall back to defaults.
      setLoaded(null);
      resetDocumentPrefs();
      return;
    }
    // A look cached for someone else (or none) is discarded before this user's preferences arrive.
    if (readCachedLook()?.owner !== sessionKey) resetDocumentPrefs();
    void refreshPreferences();
  }, [status, sessionKey, refreshPreferences]);

  useEffect(() => {
    if (!preferences || preferences.theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const key = activeKey.current;
    if (key === null) return;
    return subscribeToColorScheme(() => applyDocumentPrefs(preferences, key));
  }, [preferences]);

  const updatePreferences = useCallback(async (next: PreferencesPatch) => {
    const key = activeKey.current;
    const saved = await patchPreferences(next);
    // The user may have signed out or switched while the request was in flight: never apply
    // (or cache) a response under a different session.
    if (key !== null && activeKey.current === key) {
      setLoaded({ key, preferences: saved });
      applyDocumentPrefs(saved, key);
    }
    return saved;
  }, []);

  const resetPreferences = useCallback(async () => {
    const key = activeKey.current;
    const reset = await resetPreferencesRequest();
    if (key !== null && activeKey.current === key) {
      setLoaded({ key, preferences: reset });
      applyDocumentPrefs(reset, key);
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

/**
 * The one way components read or change the theme. The server preference is the owner: a change is
 * applied (and cached) only once the server has accepted it.
 */
export function useTheme() {
  const { preferences, updatePreferences } = useUserPreferences();
  const systemDark = useSyncExternalStore(subscribeToColorScheme, prefersDark, () => false);
  // Until the preferences arrive, report what is on screen (painted by `theme-init.js`).
  const painted = useSyncExternalStore(subscribeToDocumentTheme, documentTheme, () => null);
  const preference = (preferences?.theme ?? painted ?? 'light') as ThemePreference;
  const theme: 'light' | 'dark' = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  const setTheme = useCallback(
    async (next: ThemePreference) => {
      await updatePreferences({ theme: next });
    },
    [updatePreferences],
  );
  const toggleTheme = useCallback(() => {
    // A failed save leaves the current theme in place, which is the visible outcome.
    void setTheme(theme === 'dark' ? 'light' : 'dark').catch(() => undefined);
  }, [setTheme, theme]);

  return { preference, theme, setTheme, toggleTheme };
}
