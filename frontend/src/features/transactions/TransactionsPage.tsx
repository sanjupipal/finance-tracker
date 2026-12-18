import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getInboxSummary } from '../../services/api/dashboard';
import { PageTitle, TabStrip } from '../../components/common/ui';
import { useAuthorization, useTabAccess, type TabDescriptor } from '../../security/useAuthorization';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { LedgerPanel } from './LedgerPanel';
import { ReviewPanel } from './ReviewPanel';
import { SourcesPanel } from './SourcesPanel';

type TxTab = 'ledger' | 'review' | 'sources';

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

  const actionCount = inboxQuery.data?.totalActionable ?? 0;

  const allTabs = useMemo<TabDescriptor<TxTab>[]>(
    () => [
      { id: 'ledger', label: 'All Transactions' },
      { id: 'review', label: 'Needs Review & Duplicates', badge: actionCount },
      { id: 'sources', label: 'Import & Sources' },
    ],
    [actionCount],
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
      <PageTitle
        title="Transactions & Data Pipeline"
        description="Unified ledger connecting manual entries, Gmail statements, SMS/CSV/PDF imports, and review approvals."
      />
      <TabStrip tabs={visibleTabs} active={activeTab} onChange={handleTabChange} />
      {activeTab === 'ledger' ? <LedgerPanel /> : null}
      {activeTab === 'review' ? <ReviewPanel /> : null}
      {activeTab === 'sources' ? <SourcesPanel onOpenReview={() => handleTabChange('review')} /> : null}
    </div>
  );
}
