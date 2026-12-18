import { useCallback, useSyncExternalStore } from 'react';

/** `false` where `matchMedia` is unavailable, so the wide layout is the fallback. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia?.(query);
      mq?.addEventListener?.('change', onChange);
      return () => mq?.removeEventListener?.('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => Boolean(window.matchMedia?.(query).matches), () => false);
}

/** Below the `md` breakpoint (DESIGN_SYSTEM.md section 6). */
export const PHONE_QUERY = '(max-width: 767px)';
