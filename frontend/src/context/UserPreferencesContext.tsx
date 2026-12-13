import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  fetchUserPreferences,
  saveUserPreferences,
  resetUserPreferences,
  type UserPreferences,
} from '../services/api/settingsCenter';
import { applyFormatPreferences } from '../utils/format';

interface UserPreferencesContextValue {
  preferences: UserPreferences | null;
  loading: boolean;
  updatePreferences: (next: UserPreferences) => Promise<UserPreferences>;
  resetPreferences: () => Promise<UserPreferences>;
  refreshPreferences: () => Promise<void>;
}

const UserPreferencesContext = createContext<UserPreferencesContextValue | undefined>(undefined);

function applyDocumentPrefs(prefs: UserPreferences) {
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

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshPreferences = useCallback(async () => {
    try {
      const p = await fetchUserPreferences();
      setPreferences(p);
      applyDocumentPrefs(p);
    } catch {
      // Graceful fallback before backend boot / unit test mock
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPreferences();
  }, [refreshPreferences]);

  useEffect(() => {
    if (!preferences || preferences.theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyDocumentPrefs(preferences);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, [preferences]);

  const updatePreferences = useCallback(async (next: UserPreferences) => {
    const saved = await saveUserPreferences(next);
    setPreferences(saved);
    applyDocumentPrefs(saved);
    return saved;
  }, []);

  const resetPreferences = useCallback(async () => {
    const reset = await resetUserPreferences();
    setPreferences(reset);
    applyDocumentPrefs(reset);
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
