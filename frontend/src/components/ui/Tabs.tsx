import { useCallback, type KeyboardEvent, type ReactNode } from 'react';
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
    <div className="tab-bar" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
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
