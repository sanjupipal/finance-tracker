import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ToastRegionContext, type ToastAction, type ToastType } from './toastContext';

/** A single page-owned toast, used while no `ToastRegion` is mounted. */
export function Toast({
  message,
  type = 'success',
  onClose,
}: {
  message: string;
  type?: ToastType;
  onClose: () => void;
}) {
  return (
    <div className={`toast toast-${type}`} role="status" data-inert-exempt="">
      <span>{message}</span>
      <button type="button" aria-label="Dismiss notification" onClick={onClose}>
        ✕
      </button>
    </div>
  );
}

interface Entry {
  id: number;
  message: string;
  type: ToastType;
  action?: ToastAction;
}

export const TOAST_MS = 6000;
export const TOAST_WITH_ACTION_MS = 8000;
const MAX_TOASTS = 3;

function RegionToast({ entry, onDismiss }: { entry: Entry; onDismiss: (id: number) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const remaining = useRef(entry.action ? TOAST_WITH_ACTION_MS : TOAST_MS);

  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = window.setTimeout(() => onDismiss(entry.id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (Date.now() - started));
    };
  }, [paused, entry.id, onDismiss]);

  return (
    <div
      className={`toast toast-${entry.type}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onDismiss(entry.id);
      }}
    >
      <span>{entry.message}</span>
      {entry.action ? (
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            entry.action?.onSelect();
            onDismiss(entry.id);
          }}
        >
          {entry.action.label}
        </button>
      ) : null}
      <button type="button" aria-label="Dismiss notification" onClick={() => onDismiss(entry.id)}>
        ✕
      </button>
    </div>
  );
}

/** The app-wide toast region (spec E2). Both live regions exist before any message arrives. */
export function ToastRegion({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const nextId = useRef(0);

  const push = useCallback((message: string, type: ToastType = 'success', action?: ToastAction) => {
    nextId.current += 1;
    const entry = { id: nextId.current, message, type, action };
    setEntries((current) => [...current, entry].slice(-MAX_TOASTS));
  }, []);
  const dismiss = useCallback((id: number) => setEntries((current) => current.filter((e) => e.id !== id)), []);
  const value = useMemo(() => ({ push }), [push]);

  const render = (list: Entry[]) => list.map((entry) => <RegionToast key={entry.id} entry={entry} onDismiss={dismiss} />);

  return (
    <ToastRegionContext.Provider value={value}>
      {children}
      <div className="toast-region" data-inert-exempt="">
        <div aria-live="polite">{render(entries.filter((e) => e.type !== 'error'))}</div>
        <div role="alert">{render(entries.filter((e) => e.type === 'error'))}</div>
      </div>
    </ToastRegionContext.Provider>
  );
}
