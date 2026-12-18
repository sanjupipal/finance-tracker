import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react';
import { Sheet } from '../ui/Dialog';

export interface DisclosureProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Modal bottom sheet (below 768 px) instead of a popover. */
  sheet: boolean;
  /** Heading of the sheet. */
  title: string;
  className: string;
  buttonClassName: string;
  buttonLabel?: string;
  current?: boolean;
  trigger: ReactNode;
  children: ReactNode;
}

/**
 * A disclosure button and the panel that follows it (spec A4/A5): a list of links, not an ARIA
 * menu. Escape, the scrim, a click outside or focus leaving closes it.
 */
export function Disclosure({
  open,
  onOpenChange,
  sheet,
  title,
  className,
  buttonClassName,
  buttonLabel,
  current,
  trigger,
  children,
}: DisclosureProps) {
  const panelId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const firstItem = useRef<HTMLElement | null>(null);

  const bodyRef = useCallback((node: HTMLDivElement | null) => {
    firstItem.current = node?.querySelector<HTMLElement>('a[href], button') ?? null;
  }, []);

  const dismiss = () => {
    onOpenChange(false);
    button.current?.focus();
  };

  useEffect(() => {
    if (!open || sheet) return;
    const outside = (event: Event) => {
      if (!wrap.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      onOpenChange(false);
      button.current?.focus();
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('focusin', outside);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('focusin', outside);
      window.removeEventListener('keydown', escape);
    };
  }, [open, sheet, onOpenChange]);

  return (
    <div className={className} ref={wrap}>
      <button
        ref={button}
        type="button"
        className={buttonClassName}
        aria-label={buttonLabel}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-current={current ? 'true' : undefined}
        onClick={(event) => {
          // Safari does not focus a clicked button; the sheet returns focus to what was focused.
          event.currentTarget.focus();
          onOpenChange(!open);
        }}
      >
        {trigger}
      </button>
      {!open ? null : sheet ? (
        <Sheet title={title} onClose={dismiss} initialFocus={firstItem}>
          <div id={panelId} className="disc-body" ref={bodyRef}>
            {children}
          </div>
        </Sheet>
      ) : (
        <div id={panelId} className="disc-popover">
          {children}
        </div>
      )}
    </div>
  );
}
