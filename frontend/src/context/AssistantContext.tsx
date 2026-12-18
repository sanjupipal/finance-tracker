import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { AssistantUiContext } from '../types/domain';

export type QuickAddType = 'EXPENSE' | 'INCOME';

interface AssistantContextValue {
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
  /** Opens quick add; `type` preselects Expense or Income. */
  openQuickAdd: (type?: QuickAddType) => void;
  /** The type asked for by the last `openQuickAdd`, if any. */
  quickAddType: QuickAddType | null;
  uiContext: AssistantUiContext;
  setUiContext: (ctx: AssistantUiContext) => void;
  pendingPrompt: string | null;
  consumePendingPrompt: () => void;
  openAssistantWithPrompt: (prompt: string, ctx?: AssistantUiContext) => void;
}

const AssistantCtx = createContext<AssistantContextValue | null>(null);

export function AssistantProvider({ children }: { children: ReactNode }) {
  const [chatOpen, setChatOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddType, setQuickAddType] = useState<QuickAddType | null>(null);
  const openQuickAdd = useCallback((type?: QuickAddType) => {
    setQuickAddType(type ?? null);
    setQuickAddOpen(true);
  }, []);
  const [uiContext, setUiContext] = useState<AssistantUiContext>({});
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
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
        openQuickAdd,
        quickAddType,
        uiContext,
        setUiContext,
        pendingPrompt,
        consumePendingPrompt,
        openAssistantWithPrompt,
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
