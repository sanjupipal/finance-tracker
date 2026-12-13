import { Outlet } from 'react-router-dom';
import { FloatingChat } from '../common/FloatingChat';
import { QuickAddDrawer } from '../common/QuickAddDrawer';
import { Navigation } from './Navigation';

export function AppShell() {
  return (
    <div className="app-shell">
      <Navigation />
      <main className="page-container">
        <Outlet />
      </main>
      <QuickAddDrawer />
      <FloatingChat />
    </div>
  );
}
