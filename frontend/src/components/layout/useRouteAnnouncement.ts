import { useEffect, useRef, useState, type RefObject } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuthorization } from '../../security/useAuthorization';
import { APP_NAME, pageName } from './pageName';

/** How long to wait for a lazy or still-loading page to render its heading. */
const HEADING_TIMEOUT_MS = 10_000;

/** Focuses the page `h1` as soon as it exists, unless the user has moved on in the meantime. */
function focusHeading(main: HTMLElement): () => void {
  const startedAt = document.activeElement;
  const tryFocus = () => {
    const heading = main.querySelector<HTMLElement>('h1');
    if (!heading) return false;
    const active = document.activeElement;
    if (active === startedAt || active === document.body || active === main) {
      heading.tabIndex = -1;
      heading.focus();
    }
    return true;
  };
  if (tryFocus()) return () => undefined;
  main.focus();
  const observer = new MutationObserver(() => {
    if (tryFocus()) observer.disconnect();
  });
  observer.observe(main, { childList: true, subtree: true });
  const timer = window.setTimeout(() => observer.disconnect(), HEADING_TIMEOUT_MS);
  return () => {
    observer.disconnect();
    window.clearTimeout(timer);
  };
}

/**
 * On every route change: sets the document title, moves focus to the page heading and returns the
 * text for the live region. A tab switched from inside the page leaves focus where it is.
 */
export function useRouteAnnouncement(mainRef: RefObject<HTMLElement | null>): string {
  const { pathname, search } = useLocation();
  const { role } = useAuthorization();
  const name = pageName(pathname, search, role);
  const [announcement, setAnnouncement] = useState('');
  const previous = useRef({ pathname, name });

  useEffect(() => {
    document.title = `${name} · ${APP_NAME}`;
  }, [name]);

  useEffect(() => {
    const before = previous.current;
    previous.current = { pathname, name };
    if (before.pathname === pathname && before.name === name) return;
    const main = mainRef.current;
    if (!main) return;
    if (before.pathname === pathname && main.contains(document.activeElement)) return;
    setAnnouncement(name);
    return focusHeading(main);
  }, [pathname, name, mainRef]);

  return announcement;
}
