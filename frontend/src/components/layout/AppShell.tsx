import { Outlet } from 'react-router-dom';
import { useAuthorization } from '../../security/useAuthorization';
import { FloatingChat } from '../common/FloatingChat';
import { QuickAddDrawer } from '../common/QuickAddDrawer';
import { AccessNotice } from './AccessNotice';
import { Navigation } from './Navigation';

export function AppShell() {
  const { can } = useAuthorization();
  return (
    <div className="app-shell">
      <Navigation />
      <main className="page-container">
        <AccessNotice />
        <Outlet />
      </main>
      {can('transactions.create') ? <QuickAddDrawer /> : null}
      {can('assistant.access') ? <FloatingChat /> : null}
    </div>
  );
}
