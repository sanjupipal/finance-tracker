import { Outlet } from 'react-router-dom';
import { Navigation } from './Navigation';
import { FloatingChat } from '../common/FloatingChat';

export function AppShell() {
  return (
    <div className="app-shell">
      <Navigation />
      <main className="page-container"><Outlet /></main>
      <FloatingChat />
    </div>
  );
}
