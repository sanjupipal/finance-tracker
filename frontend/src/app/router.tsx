import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { HomePage } from '../features/HomePage';
import { AssistantPage } from '../features/assistant/AssistantPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { BudgetPage } from '../features/budget/BudgetPage';
import { GoalsPage } from '../features/goals/GoalsPage';
import { ImportPage } from '../features/import/ImportPage';
import { InvestmentsPage } from '../features/investments/InvestmentsPage';
import { ReviewPage } from '../features/review/ReviewPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { TransactionsPage } from '../features/transactions/TransactionsPage';
import { MailboxPage } from '../features/mailbox/MailboxPage';
import { CreditCardsPage } from '../features/creditcards/CreditCardsPage';
import { SubscriptionsPage } from '../features/subscriptions/SubscriptionsPage';

function NotFound() { return <div className="state-panel"><strong>Page not found.</strong><Navigate to="/" replace /></div>; }

export function AppRouter() {
  return <Routes><Route element={<AppShell />}><Route path="/" element={<HomePage />} /><Route path="/dashboard" element={<DashboardPage />} /><Route path="/transactions" element={<TransactionsPage />} /><Route path="/mailbox" element={<MailboxPage />} /><Route path="/credit-cards" element={<CreditCardsPage />} /><Route path="/subscriptions" element={<SubscriptionsPage />} /><Route path="/import" element={<ImportPage />} /><Route path="/review" element={<ReviewPage />} /><Route path="/investments" element={<InvestmentsPage />} /><Route path="/goals" element={<GoalsPage />} /><Route path="/assistant" element={<AssistantPage />} /><Route path="/settings" element={<SettingsPage />} /><Route path="/budget" element={<BudgetPage />} /><Route path="*" element={<NotFound />} /></Route></Routes>;
}
