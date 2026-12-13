import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageTitle, TabStrip } from '../../components/common/ui';
import { AccountsPanel } from './AccountsPanel';
import { InvestmentsPanel } from './InvestmentsPanel';
import { CreditCardsPanel } from './CreditCardsPanel';

type WealthTab = 'accounts' | 'investments' | 'cards';

export function WealthPage({ defaultTab = 'accounts' }: { defaultTab?: WealthTab }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: WealthTab =
    rawTab === 'accounts' || rawTab === 'investments' || rawTab === 'cards' ? rawTab : defaultTab;
  const [tab, setTab] = useState<WealthTab>(activeTab);

  useEffect(() => {
    setTab(activeTab);
  }, [activeTab]);

  const handleTabChange = (next: WealthTab) => {
    setTab(next);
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
      <TabStrip
        tabs={[
          { id: 'accounts', label: 'Net Worth & Accounts' },
          { id: 'investments', label: 'Investments' },
          { id: 'cards', label: 'Credit Cards & Rewards' },
        ]}
        active={tab}
        onChange={handleTabChange}
      />
      {tab === 'accounts' ? <AccountsPanel /> : null}
      {tab === 'investments' ? <InvestmentsPanel /> : null}
      {tab === 'cards' ? <CreditCardsPanel /> : null}
    </div>
  );
}
