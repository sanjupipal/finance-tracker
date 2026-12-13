import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageTitle, TabStrip } from '../../components/common/ui';
import { BudgetsPanel } from './BudgetsPanel';
import { BillsPanel } from './BillsPanel';
import { GoalsPanel } from './GoalsPanel';

type PlanTab = 'budgets' | 'bills' | 'goals';

export function PlanningPage({ defaultTab = 'budgets' }: { defaultTab?: PlanTab }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: PlanTab =
    rawTab === 'budgets' || rawTab === 'bills' || rawTab === 'goals' ? rawTab : defaultTab;
  const [tab, setTab] = useState<PlanTab>(activeTab);

  useEffect(() => {
    setTab(activeTab);
  }, [activeTab]);

  const handleTabChange = (next: PlanTab) => {
    setTab(next);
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
      <TabStrip
        tabs={[
          { id: 'budgets', label: 'Monthly Budgets' },
          { id: 'bills', label: 'Bills & Recurring' },
          { id: 'goals', label: 'Savings Goals' },
        ]}
        active={tab}
        onChange={handleTabChange}
      />
      {tab === 'budgets' ? <BudgetsPanel /> : null}
      {tab === 'bills' ? <BillsPanel /> : null}
      {tab === 'goals' ? <GoalsPanel /> : null}
    </div>
  );
}
