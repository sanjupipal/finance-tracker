import { useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuthorization } from '../../security/useAuthorization';
import { FloatingChat } from '../common/FloatingChat';
import { QuickAddDrawer } from '../common/QuickAddDrawer';
import { ToastRegion } from '../ui/Toast';
import { AccessNotice } from './AccessNotice';
import { AppHeader } from './AppHeader';
import { PageBoundary } from './PageBoundary';
import { RouteAnnouncer } from './RouteAnnouncer';
import { SkipLink } from './SkipLink';
import { useRouteAnnouncement } from './useRouteAnnouncement';

export function AppShell() {
  const { can } = useAuthorization();
  const { pathname, search } = useLocation();
  const main = useRef<HTMLElement>(null);
  const announcement = useRouteAnnouncement(main);
  return (
    <div className="app-shell">
      <ToastRegion>
        <SkipLink />
        <AppHeader />
        <main id="main" className="page-container" tabIndex={-1} ref={main}>
          <AccessNotice />
          <PageBoundary resetKey={`${pathname}${search}`}>
            <Outlet />
          </PageBoundary>
        </main>
        <RouteAnnouncer message={announcement} />
        {can('assistant.access') ? <FloatingChat /> : null}
        {can('transactions.create') ? <QuickAddDrawer /> : null}
      </ToastRegion>
    </div>
  );
}
