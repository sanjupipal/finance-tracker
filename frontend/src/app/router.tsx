import { lazy, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { GuestRoute, ProtectedRoute } from '../components/auth/ProtectedRoute';
import { AppShell } from '../components/layout/AppShell';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { ROUTE_POLICIES, type AppPath } from '../security/route-permissions';

// Signed-in pages are split into their own chunks; `AppShell` shows a skeleton while one loads.
const AssistantPage = lazy(() => import('../features/assistant/AssistantPage').then((m) => ({ default: m.AssistantPage })));
const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const InsightsPage = lazy(() => import('../features/insights/InsightsPage').then((m) => ({ default: m.InsightsPage })));
const PlanningPage = lazy(() => import('../features/planning/PlanningPage').then((m) => ({ default: m.PlanningPage })));
const SettingsPage = lazy(() => import('../features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const TransactionsPage = lazy(() =>
  import('../features/transactions/TransactionsPage').then((m) => ({ default: m.TransactionsPage })),
);
const WealthPage = lazy(() => import('../features/wealth/WealthPage').then((m) => ({ default: m.WealthPage })));

function DashboardRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/${search}`} replace />;
}

/**
 * Page for every policy in `ROUTE_POLICIES`. The `Record<AppPath, …>` type makes the compiler
 * reject a route that has no policy, and a policy that has no page.
 */
const PAGES: Record<AppPath, ReactNode> = {
  '/login': <LoginPage />,
  '/register': <RegisterPage />,

  // Primary 6-pillar information architecture + settings
  '/': <DashboardPage />,
  '/transactions': <TransactionsPage />,
  '/planning': <PlanningPage />,
  '/insights': <InsightsPage />,
  '/wealth': <WealthPage />,
  '/assistant': <AssistantPage />,
  '/settings': <SettingsPage />,

  // Backwards-compatible aliases preserving query params & tabs
  '/dashboard': <DashboardRedirect />,
  '/review': <TransactionsPage defaultTab="review" />,
  '/import': <TransactionsPage defaultTab="sources" />,
  '/mailbox': <TransactionsPage defaultTab="sources" />,
  '/budget': <PlanningPage defaultTab="budgets" />,
  '/subscriptions': <PlanningPage defaultTab="bills" />,
  '/goals': <PlanningPage defaultTab="goals" />,
  '/investments': <WealthPage defaultTab="investments" />,
  '/credit-cards': <WealthPage defaultTab="cards" />,
};

export function AppRouter() {
  return (
    <Routes>
      {ROUTE_POLICIES.filter((policy) => policy.access === 'guest').map((policy) => (
        <Route key={policy.path} path={policy.path} element={<GuestRoute>{PAGES[policy.path]}</GuestRoute>} />
      ))}
      <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
        {ROUTE_POLICIES.filter((policy) => policy.access === 'protected').map((policy) => (
          <Route
            key={policy.path}
            path={policy.path}
            element={
              <ProtectedRoute requirement={'requirement' in policy ? policy.requirement : undefined}>
                {PAGES[policy.path]}
              </ProtectedRoute>
            }
          />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
