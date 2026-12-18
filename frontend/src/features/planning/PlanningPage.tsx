import { useSearchParams } from 'react-router-dom';
import { PageTitle, TabStrip } from '../../components/common/ui';
import { useTabAccess, type TabDescriptor } from '../../security/useAuthorization';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { BudgetsPanel } from './BudgetsPanel';
import { BillsPanel } from './BillsPanel';
import { GoalsPanel } from './GoalsPanel';

type PlanTab = 'budgets' | 'bills' | 'goals';

const ALL_TABS: TabDescriptor<PlanTab>[] = [
  { id: 'budgets', label: 'Monthly Budgets' },
  { id: 'bills', label: 'Bills & Recurring' },
  { id: 'goals', label: 'Savings Goals' },
];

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
      <PageTitle
        title="Budgets, Bills & Savings Goals"
        description="Connect monthly spending envelopes, upcoming recurring obligations, and long-term savings goals to real ledger activity."
      />
      <TabStrip tabs={visibleTabs} active={activeTab} onChange={handleTabChange} />
      {activeTab === 'budgets' ? <BudgetsPanel /> : null}
      {activeTab === 'bills' ? <BillsPanel /> : null}
      {activeTab === 'goals' ? <GoalsPanel /> : null}
    </div>
  );
}
