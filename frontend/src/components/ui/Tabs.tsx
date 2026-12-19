import { useCallback, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  badge?: number;
}

/**
 * APG tabs with a roving tab stop. Give `idBase` when the content is wrapped in a `TabPanel`, so
 * that each tab points at its panel.
 */
export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  idBase,
  label,
}: {
  tabs: ReadonlyArray<TabItem<T>>;
  active: T;
  onChange: (id: T) => void;
  idBase?: string;
  label?: string;
}) {
  const activeIndex = tabs.findIndex((tab) => tab.id === active);
  const tabStop = activeIndex < 0 ? 0 : activeIndex;
  const bar = useRef<HTMLDivElement>(null);
  // Labels and badges change widths, so they also call for a fresh look.
  const widths = tabs.map((tab) => `${tab.label}:${tab.badge ?? 0}`).join('|');

  // On a phone the bar scrolls sideways; keep the open tab wholly in view (spec B2).
  useLayoutEffect(() => {
    const show = () => {
      scrollActiveIntoView(bar.current);
      markScrolled(bar.current);
    };
    show();
    // A late web font widens the labels.
    void document.fonts?.ready.then(show);
    window.addEventListener('resize', show);
    return () => window.removeEventListener('resize', show);
  }, [active, widths]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const current = buttons.indexOf(event.target as HTMLButtonElement);
    if (current < 0) return;
    const last = tabs.length - 1;
    let next: number;
    if (event.key === 'ArrowRight') next = current === last ? 0 : current + 1;
    else if (event.key === 'ArrowLeft') next = current === 0 ? last : current - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else return;
    event.preventDefault();
    buttons[next].focus();
    onChange(tabs[next].id);
  };

  return (
    <div
      ref={bar}
      className="tab-bar"
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      onScroll={(event) => markScrolled(event.currentTarget)}
    >
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={idBase ? `${idBase}-tab-${tab.id}` : undefined}
          aria-controls={idBase ? `${idBase}-panel-${tab.id}` : undefined}
          aria-selected={active === tab.id}
          tabIndex={index === tabStop ? 0 : -1}
          className={`pill-btn ${active === tab.id ? 'active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          <span>{tab.label}</span>
          {tab.badge && tab.badge > 0 ? <span className="nav-badge">{tab.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Scrolls only the tab bar, never the page. The margin keeps the tab clear of the edge fade. */
export function scrollActiveIntoView(bar: HTMLElement | null) {
  const tab = bar?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
  if (!bar || !tab) return;
  const margin = 32;
  const box = bar.getBoundingClientRect();
  const item = tab.getBoundingClientRect();
  const past = item.right - (box.right - margin);
  if (past > 0) bar.scrollLeft += Math.min(past, item.left - box.left);
  else if (item.left < box.left) bar.scrollLeft -= box.left - item.left;
}

/** Tabs hidden off the leading edge fade out, so a part of a label never looks like a whole one. */
function markScrolled(bar: HTMLElement | null) {
  bar?.toggleAttribute('data-scrolled', bar.scrollLeft > 1);
}

export function TabPanel({ idBase, id, children }: { idBase: string; id: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`${idBase}-panel-${id}`} aria-labelledby={`${idBase}-tab-${id}`} tabIndex={0}>
      {children}
    </div>
  );
}

/** The URL (`?tab=`) is the source of truth for the open tab; other parameters are kept. */
export function useTabParam<T extends string>(fallback: T, param = 'tab'): [T, (next: T) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const value = (searchParams.get(param) as T | null) ?? fallback;
  const setValue = useCallback(
    (next: T) => {
      setSearchParams((previous) => {
        const params = new URLSearchParams(previous);
        params.set(param, next);
        return params;
      });
    },
    [param, setSearchParams],
  );
  return [value, setValue];
}
