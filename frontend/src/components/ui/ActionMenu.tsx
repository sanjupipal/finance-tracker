import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Sheet } from './Dialog';
import { MoreIcon } from './icons';
import { PHONE_QUERY, useMediaQuery } from './useMediaQuery';

export interface ActionItem {
  id: string;
  label: string;
  onSelect: () => void;
  tone?: 'danger';
  disabled?: boolean;
}

/**
 * A disclosure of action buttons (spec C10), not an ARIA menu. A popover from 768 px and a modal
 * bottom sheet below.
 */
export function ActionMenu({
  label,
  items,
  trigger,
  className = 'icon-btn',
}: {
  /** Accessible name of the trigger, e.g. "Actions for Sample Cafe, − ₹1,850, 8 Dec". */
  label: string;
  items: readonly ActionItem[];
  /** Visible trigger content; defaults to an overflow icon. */
  trigger?: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const phone = useMediaQuery(PHONE_QUERY);
  const panelId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pending = useRef<(() => void) | null>(null);

  const buttons = () => Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []);

  useEffect(() => {
    if (open) {
      buttons()[0]?.focus();
      return;
    }
    // Runs after the sheet has handed focus back, so a dialog opened here returns to the trigger.
    const run = pending.current;
    pending.current = null;
    run?.();
  }, [open]);

  useEffect(() => {
    if (!open || phone) return;
    const outside = (event: Event) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open, phone]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) return;
    if (event.key === 'Escape' && !phone) {
      event.preventDefault();
      setOpen(false);
      button.current?.focus();
      return;
    }
    const all = buttons();
    const current = all.indexOf(document.activeElement as HTMLButtonElement);
    let next: number;
    if (event.key === 'ArrowDown') next = (current + 1) % all.length;
    else if (event.key === 'ArrowUp') next = (current <= 0 ? all.length : current) - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = all.length - 1;
    else return;
    event.preventDefault();
    all[next]?.focus();
  };

  const select = (item: ActionItem) => {
    pending.current = item.onSelect;
    if (!phone) button.current?.focus();
    setOpen(false);
  };

  const menu = (
    <ul className="menu-list" id={panelId} ref={list}>
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            className={`menu-item ${item.tone ?? ''}`.trim()}
            disabled={item.disabled}
            onClick={() => select(item)}
          >
            {item.label}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="menu-wrap" ref={wrap} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger ?? <MoreIcon />}
      </button>
      {!open ? null : phone ? (
        <Sheet title={label} onClose={() => setOpen(false)}>
          {menu}
        </Sheet>
      ) : (
        <div className="menu-popover">{menu}</div>
      )}
    </div>
  );
}
