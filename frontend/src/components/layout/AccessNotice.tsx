import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FORBIDDEN_EVENT, type ForbiddenEventDetail } from '../../services/http/client';
import { useAuthorization } from '../../security/useAuthorization';

type NoticeKind = 'read' | 'action';

/**
 * Dismissible banner for the case where the backend answers 403 to a request the UI believed was
 * allowed. Uses fixed copy only (never the server's text), does not redirect, and clears when
 * the user navigates elsewhere.
 */
export function AccessNotice() {
  const { canAccessPath } = useAuthorization();
  const location = useLocation();
  const [notice, setNotice] = useState<NoticeKind | null>(null);

  useEffect(() => {
    const onForbidden = (event: Event) => {
      const detail = (event as CustomEvent<ForbiddenEventDetail>).detail;
      const isRead = detail?.method === 'GET' || detail?.method === 'HEAD';
      setNotice((current) => (isRead ? (current ?? 'read') : 'action'));
    };
    window.addEventListener(FORBIDDEN_EVENT, onForbidden);
    return () => window.removeEventListener(FORBIDDEN_EVENT, onForbidden);
  }, []);

  useEffect(() => {
    setNotice(null);
  }, [location.pathname]);

  if (!notice) return null;

  return (
    <div className="state-panel error-state" role="alert">
      <strong>
        {notice === 'action'
          ? "That action isn't permitted for your role."
          : "Some content isn't available for your role."}
      </strong>
      <div className="inline-actions">
        {canAccessPath('/') ? (
          <Link to="/" className="btn btn-ghost btn-sm">Back to overview</Link>
        ) : null}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNotice(null)}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
