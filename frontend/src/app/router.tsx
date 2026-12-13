import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { AssistantPage } from '../features/assistant/AssistantPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { InsightsPage } from '../features/insights/InsightsPage';
import { PlanningPage } from '../features/planning/PlanningPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { TransactionsPage } from '../features/transactions/TransactionsPage';
import { WealthPage } from '../features/wealth/WealthPage';

function DashboardRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/${search}`} replace />;
}

export function AppRouter() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        {/* Primary 6-Pillar Goal-Oriented IA + Settings */}
        <Route path="/" element={<DashboardPage />} />
        <Route path="/transactions" element={<TransactionsPage />} />
        <Route path="/planning" element={<PlanningPage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="/wealth" element={<WealthPage />} />
        <Route path="/assistant" element={<AssistantPage />} />
        <Route path="/settings" element={<SettingsPage />} />

        {/* Backwards-compatible legacy aliases preserving query params & tabs */}
        <Route path="/dashboard" element={<DashboardRedirect />} />
        <Route path="/review" element={<TransactionsPage defaultTab="review" />} />
        <Route path="/import" element={<TransactionsPage defaultTab="sources" />} />
        <Route path="/mailbox" element={<TransactionsPage defaultTab="sources" />} />
        <Route path="/budget" element={<PlanningPage defaultTab="budgets" />} />
        <Route path="/subscriptions" element={<PlanningPage defaultTab="bills" />} />
        <Route path="/goals" element={<PlanningPage defaultTab="goals" />} />
        <Route path="/investments" element={<WealthPage defaultTab="investments" />} />
        <Route path="/credit-cards" element={<WealthPage defaultTab="cards" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
