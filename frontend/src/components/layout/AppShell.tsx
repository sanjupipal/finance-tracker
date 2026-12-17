import { Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { FloatingChat } from '../common/FloatingChat';
import { QuickAddDrawer } from '../common/QuickAddDrawer';
import { Navigation } from './Navigation';

export function AppShell() {
  const { isAdmin } = useAuth();
  return (
    <div className="app-shell">
      <Navigation />
      <main className="page-container">
        <Outlet />
      </main>
      <QuickAddDrawer />
      {isAdmin ? <FloatingChat /> : null}
    </div>
  );
}
