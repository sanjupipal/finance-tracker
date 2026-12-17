import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getInboxSummary } from '../../services/api/dashboard';
import { PageTitle, TabStrip } from '../../components/common/ui';
import { LedgerPanel } from './LedgerPanel';
import { ReviewPanel } from './ReviewPanel';
import { SourcesPanel } from './SourcesPanel';

type TxTab = 'ledger' | 'review' | 'sources';

export function TransactionsPage({ defaultTab }: { defaultTab?: TxTab }) {
  const { isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const hasOAuthParams = Boolean(searchParams.get('connected') || searchParams.get('error'));
  const rawTab = searchParams.get('tab');
  const requestedTab: TxTab =
    rawTab === 'review' || rawTab === 'sources' || rawTab === 'ledger'
      ? rawTab
      : hasOAuthParams
        ? 'sources'
        : defaultTab || 'ledger';
  // Import & Sources is ADMIN-only (the backend returns 403 for everyone else).
  const activeTab: TxTab = !isAdmin && requestedTab === 'sources' ? 'ledger' : requestedTab;

  const [tab, setTab] = useState<TxTab>(activeTab);

  useEffect(() => {
    setTab(activeTab);
  }, [activeTab]);

  const inboxQuery = useQuery({
    queryKey: ['inbox-summary'],
    queryFn: getInboxSummary,
    staleTime: 20_000,
  });

  const actionCount = inboxQuery.data?.totalActionable ?? 0;

  const tabs = useMemo(
    () =>
      [
        { id: 'ledger', label: 'All Transactions' },
        { id: 'review', label: 'Needs Review & Duplicates', badge: actionCount },
        { id: 'sources', label: 'Import & Sources' },
      ].filter((t) => isAdmin || t.id !== 'sources') as { id: TxTab; label: string; badge?: number }[],
    [actionCount, isAdmin],
  );

  const handleTabChange = (next: TxTab) => {
    setTab(next);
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
      <TabStrip tabs={tabs} active={tab} onChange={handleTabChange} />
      {tab === 'ledger' ? <LedgerPanel /> : null}
      {tab === 'review' ? <ReviewPanel /> : null}
      {tab === 'sources' ? <SourcesPanel onOpenReview={() => handleTabChange('review')} /> : null}
    </div>
  );
}
