import { useSearchParams } from 'react-router-dom';
import { PageTitle, TabStrip } from '../../components/common/ui';
import { useTabAccess, type TabDescriptor } from '../../security/useAuthorization';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { AccountsPanel } from './AccountsPanel';
import { InvestmentsPanel } from './InvestmentsPanel';
import { CreditCardsPanel } from './CreditCardsPanel';

type WealthTab = 'accounts' | 'investments' | 'cards';

const ALL_TABS: TabDescriptor<WealthTab>[] = [
  { id: 'accounts', label: 'Net Worth & Accounts' },
  { id: 'investments', label: 'Investments' },
  { id: 'cards', label: 'Credit Cards & Rewards' },
];

export function WealthPage({ defaultTab = 'accounts' }: { defaultTab?: WealthTab }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const requestedTab: WealthTab =
    rawTab === 'accounts' || rawTab === 'investments' || rawTab === 'cards' ? rawTab : defaultTab;
  const { visibleTabs, activeTab } = useTabAccess('/wealth', ALL_TABS, requestedTab);

  if (activeTab === null) return <ForbiddenPage />;

  const handleTabChange = (next: WealthTab) => {
    if (!visibleTabs.some((t) => t.id === next)) return;
    const p = new URLSearchParams(searchParams);
    p.set('tab', next);
    setSearchParams(p, { replace: true });
  };

  return (
    <div className="stack-lg">
      <PageTitle
        title="Investments, Assets & Liabilities"
        description="Unified household net worth, bank/cash balances, investment contributions (cost basis), and credit card liabilities."
      />
      <TabStrip tabs={visibleTabs} active={activeTab} onChange={handleTabChange} />
      {activeTab === 'accounts' ? <AccountsPanel /> : null}
      {activeTab === 'investments' ? <InvestmentsPanel /> : null}
      {activeTab === 'cards' ? <CreditCardsPanel /> : null}
    </div>
  );
}
