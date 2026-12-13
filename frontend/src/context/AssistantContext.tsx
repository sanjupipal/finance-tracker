import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AssistantUiContext } from '../types/domain';

interface AssistantContextValue {
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
  uiContext: AssistantUiContext;
  setUiContext: (ctx: AssistantUiContext) => void;
  pendingPrompt: string | null;
  consumePendingPrompt: () => void;
  openAssistantWithPrompt: (prompt: string, ctx?: AssistantUiContext) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
}

const AssistantCtx = createContext<AssistantContextValue | null>(null);
const THEME_KEY = 'finance-tracker-theme';

export function AssistantProvider({ children }: { children: ReactNode }) {
  const [chatOpen, setChatOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [uiContext, setUiContext] = useState<AssistantUiContext>({});
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const openAssistantWithPrompt = useCallback((prompt: string, ctx?: AssistantUiContext) => {
    setUiContext((prev) => ({ ...prev, ...(ctx || {}), resetScope: true }));
    setPendingPrompt(prompt);
    setChatOpen(true);
  }, []);

  const consumePendingPrompt = useCallback(() => {
    setPendingPrompt(null);
    setUiContext((prev) => (prev.resetScope ? { ...prev, resetScope: false } : prev));
  }, []);

  return (
    <AssistantCtx.Provider
      value={{
        chatOpen,
        setChatOpen,
        quickAddOpen,
        setQuickAddOpen,
        uiContext,
        setUiContext,
        pendingPrompt,
        consumePendingPrompt,
        openAssistantWithPrompt,
        theme,
        toggleTheme,
      }}
    >
      {children}
    </AssistantCtx.Provider>
  );
}

export function useAssistant(): AssistantContextValue {
  const ctx = useContext(AssistantCtx);
  if (!ctx) {
    throw new Error('useAssistant must be used within AssistantProvider');
  }
  return ctx;
}
