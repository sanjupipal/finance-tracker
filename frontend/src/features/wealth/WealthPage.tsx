import { useSearchParams } from 'react-router-dom';
import { PageTitle } from '../../components/ui/Card';
import { TabPanel, Tabs } from '../../components/ui/Tabs';
import { useTabAccess, type TabDescriptor } from '../../security/useAuthorization';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { AccountsPanel } from './AccountsPanel';
import { InvestmentsPanel } from './InvestmentsPanel';
import { CreditCardsPanel } from './CreditCardsPanel';

type WealthTab = 'accounts' | 'investments' | 'cards';

const ALL_TABS: TabDescriptor<WealthTab>[] = [
  { id: 'accounts', label: 'Accounts & net worth' },
  { id: 'investments', label: 'Investments' },
  { id: 'cards', label: 'Credit Cards' },
];

/** The `h1` follows the open tab; tab, heading and navigation label are the same words. */
const HEADINGS: Record<WealthTab, { title: string; description: string }> = {
  accounts: { title: 'Accounts & net worth', description: 'Balances, assets and what is owed.' },
  investments: { title: 'Investments', description: 'Contributions at cost. Market value is not tracked.' },
  cards: { title: 'Credit Cards', description: 'Statement dues, payments and category rewards.' },
};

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
      <PageTitle {...HEADINGS[activeTab]} />
      <Tabs tabs={visibleTabs} active={activeTab} onChange={handleTabChange} idBase="wealth" label="Wealth sections" />
      <TabPanel idBase="wealth" id={activeTab}>
        {activeTab === 'accounts' ? <AccountsPanel /> : null}
        {activeTab === 'investments' ? <InvestmentsPanel /> : null}
        {activeTab === 'cards' ? <CreditCardsPanel /> : null}
      </TabPanel>
    </div>
  );
}
