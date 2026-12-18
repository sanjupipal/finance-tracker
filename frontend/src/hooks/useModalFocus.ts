import { useEffect, useRef, useState, type RefObject } from 'react';

/** Open modal layers, bottom to top. Only the top one reacts to the keyboard. */
const layers: HTMLElement[] = [];
let inerted: HTMLElement[] = [];

/**
 * Makes everything outside the top layer inert: each sibling along its ancestor chain. Elements
 * marked `data-inert-exempt` (toasts) stay reachable and announced.
 */
function syncInert() {
  for (const element of inerted) {
    element.removeAttribute('inert');
    element.removeAttribute('aria-hidden');
  }
  inerted = [];
  let node: HTMLElement | undefined = layers[layers.length - 1];
  while (node && node !== document.body && node.parentElement) {
    for (const sibling of Array.from(node.parentElement.children)) {
      if (sibling === node || !(sibling instanceof HTMLElement)) continue;
      if (sibling.hasAttribute('data-inert-exempt') || sibling.hasAttribute('inert')) continue;
      if (sibling.hasAttribute('aria-hidden')) continue;
      sibling.setAttribute('inert', '');
      sibling.setAttribute('aria-hidden', 'true');
      inerted.push(sibling);
    }
    node = node.parentElement;
  }
}

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), ' +
  'textarea:not([disabled]), summary, [tabindex]';

export function tabbableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (element) => element.getAttribute('tabindex') !== '-1' && !element.closest('[hidden], [inert]'),
  );
}

export interface ModalFocusOptions {
  /** Focused on open. Default: an element that already took focus, else the first tabbable one. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Focused on close. Default: whatever had focus when the layer was first rendered. */
  returnFocus?: RefObject<HTMLElement | null>;
  /** Escape on the topmost layer. */
  onEscape?: () => void;
}

/**
 * Focus handling for a modal layer (spec E1): focus moves in, Tab is trapped, the rest of the page
 * is inert, Escape closes the topmost layer only and focus returns to the trigger.
 * The calling component must mount when the layer opens and unmount when it closes.
 */
export function useModalFocus(ref: RefObject<HTMLElement | null>, options: ModalFocusOptions = {}): void {
  // Captured during the first render, before `autoFocus` moves focus inside.
  const [opener] = useState(() => (typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null)));
  const latest = useRef(options);
  latest.current = options;
  const lastInside = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const layer = ref.current;
    if (!layer) return;
    layers.push(layer);
    syncInert();

    if (!layer.contains(document.activeElement)) {
      const target = lastInside.current ?? latest.current.initialFocus?.current ?? tabbableWithin(layer)[0] ?? layer;
      target.focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (layers[layers.length - 1] !== layer || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        latest.current.onEscape?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = tabbableWithin(layer);
      const active = document.activeElement as HTMLElement | null;
      const first = items[0];
      const last = items[items.length - 1];
      let target: HTMLElement | undefined;
      if (!first) target = layer;
      else if (!active || !layer.contains(active)) target = first;
      else if (event.shiftKey && (active === first || active === layer)) target = last;
      else if (!event.shiftKey && active === last) target = first;
      if (target) {
        event.preventDefault();
        target.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      const active = document.activeElement as HTMLElement | null;
      lastInside.current = active && layer.contains(active) ? active : null;
      layers.splice(layers.lastIndexOf(layer), 1);
      syncInert(); // before focusing: an inert element cannot take focus
      if (!active || active === document.body || layer.contains(active)) {
        const target = latest.current.returnFocus?.current ?? opener;
        if (target?.isConnected) target.focus();
      }
    };
  }, [ref, opener]);
}
