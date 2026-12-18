import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getInboxSummary } from '../../services/api/dashboard';
import { PageTitle } from '../../components/ui/Card';
import { TabPanel, Tabs } from '../../components/ui/Tabs';
import { useAuthorization, useTabAccess, type TabDescriptor } from '../../security/useAuthorization';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { LedgerPanel } from './LedgerPanel';
import { ReviewPanel } from './ReviewPanel';
import { SourcesPanel } from './SourcesPanel';

type TxTab = 'ledger' | 'review' | 'sources';

/** The `h1` follows the open tab and matches the navigation label. */
const HEADINGS: Record<TxTab, { title: string; description: string }> = {
  ledger: { title: 'Transactions', description: 'Everything you have recorded, imported and approved.' },
  review: { title: 'Review', description: 'Entries and possible duplicates waiting for your decision.' },
  sources: { title: 'Import & sources', description: 'Statements, messages and mail that feed your ledger.' },
};

export function TransactionsPage({ defaultTab }: { defaultTab?: TxTab }) {
  const { can } = useAuthorization();
  const [searchParams, setSearchParams] = useSearchParams();
  const hasOAuthParams = Boolean(searchParams.get('connected') || searchParams.get('error'));
  const rawTab = searchParams.get('tab');
  const requestedTab: TxTab =
    rawTab === 'review' || rawTab === 'sources' || rawTab === 'ledger'
      ? rawTab
      : hasOAuthParams
        ? 'sources'
        : defaultTab || 'ledger';

  const inboxQuery = useQuery({
    queryKey: ['inbox-summary'],
    queryFn: getInboxSummary,
    staleTime: 20_000,
    enabled: can('transactions.review'),
  });

  // The same count as the navigation badge: the two review queues.
  const queueCount = (inboxQuery.data?.needsReviewCount ?? 0) + (inboxQuery.data?.pendingDuplicatesCount ?? 0);

  const allTabs = useMemo<TabDescriptor<TxTab>[]>(
    () => [
      { id: 'ledger', label: 'All Transactions' },
      { id: 'review', label: 'Needs Review & Duplicates', badge: queueCount },
      { id: 'sources', label: 'Import & Sources' },
    ],
    [queueCount],
  );

  // Only tabs the role may open are shown; an unpermitted ?tab= falls back to the first permitted one.
  const { visibleTabs, activeTab } = useTabAccess('/transactions', allTabs, requestedTab);

  if (activeTab === null) return <ForbiddenPage />;

  const handleTabChange = (next: TxTab) => {
    if (!visibleTabs.some((t) => t.id === next)) return;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    if (next !== 'ledger') {
      nextParams.delete('txId');
    }
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <div className="stack-lg">
      <PageTitle {...HEADINGS[activeTab]} />
      <Tabs idBase="tx" label="Transactions sections" tabs={visibleTabs} active={activeTab} onChange={handleTabChange} />
      <TabPanel idBase="tx" id={activeTab}>
        {activeTab === 'ledger' ? <LedgerPanel /> : null}
        {activeTab === 'review' ? <ReviewPanel /> : null}
        {activeTab === 'sources' ? <SourcesPanel onOpenReview={() => handleTabChange('review')} /> : null}
      </TabPanel>
    </div>
  );
}
