import { useSearchParams } from 'react-router-dom';
import { PageTitle } from '../../components/ui/Card';
import { TabPanel, Tabs } from '../../components/ui/Tabs';
import { useTabAccess, type TabDescriptor } from '../../security/useAuthorization';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { BudgetsPanel } from './BudgetsPanel';
import { BillsPanel } from './BillsPanel';
import { GoalsPanel } from './GoalsPanel';

type PlanTab = 'budgets' | 'bills' | 'goals';

const ALL_TABS: TabDescriptor<PlanTab>[] = [
  { id: 'budgets', label: 'Budget' },
  { id: 'bills', label: 'Bills & subscriptions' },
  { id: 'goals', label: 'Goals' },
];

/** The `h1` follows the open tab; tab, heading and navigation label are the same words. */
const HEADINGS: Record<PlanTab, { title: string; description: string }> = {
  budgets: { title: 'Budget', description: 'Monthly limits by category against what has been spent.' },
  bills: { title: 'Bills & subscriptions', description: 'What is due next, and the payments that repeat.' },
  goals: { title: 'Goals', description: 'Savings targets and progress towards them.' },
};

export function PlanningPage({ defaultTab = 'budgets' }: { defaultTab?: PlanTab }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const requestedTab: PlanTab =
    rawTab === 'budgets' || rawTab === 'bills' || rawTab === 'goals' ? rawTab : defaultTab;
  const { visibleTabs, activeTab } = useTabAccess('/planning', ALL_TABS, requestedTab);

  if (activeTab === null) return <ForbiddenPage />;

  const handleTabChange = (next: PlanTab) => {
    if (!visibleTabs.some((t) => t.id === next)) return;
    const p = new URLSearchParams(searchParams);
    p.set('tab', next);
    setSearchParams(p, { replace: true });
  };

  return (
    <div className="stack-lg">
      <PageTitle {...HEADINGS[activeTab]} />
      <Tabs tabs={visibleTabs} active={activeTab} onChange={handleTabChange} idBase="plan" label="Planning sections" />
      <TabPanel idBase="plan" id={activeTab}>
        {activeTab === 'budgets' ? <BudgetsPanel /> : null}
        {activeTab === 'bills' ? <BillsPanel /> : null}
        {activeTab === 'goals' ? <GoalsPanel /> : null}
      </TabPanel>
    </div>
  );
}
