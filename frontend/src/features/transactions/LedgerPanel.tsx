import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAssistant } from '../../context/AssistantContext';
import {
  bulkTransactions,
  deleteTransaction,
  loadTransactionsView,
  searchTransactions,
} from '../../services/api/transactions';
import { invalidateLedgerWrites } from '../../services/queryKeys';
import type { ActionItem } from '../../components/ui/ActionMenu';
import { Amount } from '../../components/ui/Amount';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateText } from '../../components/ui/DateText';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { ErrorState, Skeleton } from '../../components/ui/Feedback';
import { FilterBar, type FilterChip } from '../../components/ui/FilterBar';
import { Field, Input, Select } from '../../components/ui/Form';
import { StatusPill } from '../../components/ui/StatusPill';
import { Toast } from '../../components/ui/Toast';
import { formatAmount, kindForType } from '../../lib/format/amount';
import { formatShortDate } from '../../lib/format/date';
import { useToast } from '../../hooks';
import type { TransactionResponse } from '../../types/domain';
import { PermissionGuard } from '../../security/PermissionGuard';
import { useAuthorization } from '../../security/useAuthorization';
import { codeLabel, sourceLabel } from './labels';
import { TRANSACTION_TYPES, TransactionDrawer, type DrawerTab } from './TransactionDrawer';

const STATUSES = ['CONFIRMED', 'NEEDS_REVIEW', 'REJECTED'];
const FILTER_KEYS = ['ids', 'merchant', 'category', 'type', 'status', 'account', 'person', 'from', 'to'] as const;

type BulkPayload = {
  action: 'CATEGORIZE' | 'CONFIRM' | 'DELETE' | 'SET_TYPE';
  categoryId?: string;
  type?: string;
};
type BulkRequest = BulkPayload & { ids: string[]; clear: () => void };

const merchantName = (t: TransactionResponse) => t.merchant || 'Unknown';

/** Names one row, e.g. "Sample Cafe, − ₹1,850.00, 8 Dec". */
const rowName = (t: TransactionResponse) =>
  `${merchantName(t)}, ${formatAmount(t.amount, { kind: kindForType(t.type), precision: 'paise' })}, ${formatShortDate(t.txDate)}`;

export function LedgerPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const { setQuickAddOpen } = useAssistant();
  const { can } = useAuthorization();
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) || ''])) as Record<
    (typeof FILTER_KEYS)[number],
    string
  >;
  const filterKey = FILTER_KEYS.map((key) => filters[key]).join('|');
  const urlTxId = searchParams.get('txId') || '';
  const idsList = filters.ids.split(',').map((s) => s.trim()).filter(Boolean);
  const hasFilters = FILTER_KEYS.some((key) => (key === 'ids' ? idsList.length > 0 : filters[key] !== ''));
  const [openedFiltered] = useState(hasFilters);

  const [active, setActive] = useState<{ tx: TransactionResponse; tab: DrawerTab } | null>(null);
  const [deleteTx, setDeleteTx] = useState<TransactionResponse | null>(null);
  const [bulkDelete, setBulkDelete] = useState<{ ids: string[]; clear: () => void } | null>(null);
  const [bulkCat, setBulkCat] = useState('');
  const [bulkType, setBulkType] = useState('');

  // A pending bulk delete must not outlive the rows it was chosen from.
  useEffect(() => {
    setBulkDelete(null);
  }, [filterKey]);

  const query = useQuery({ queryKey: ['transactions'], queryFn: loadTransactionsView });
  const searchQuery = useQuery({
    queryKey: ['transactions-search', ...FILTER_KEYS.map((key) => filters[key])],
    queryFn: () =>
      searchTransactions({
        ids: idsList.length ? idsList : undefined,
        merchant: filters.merchant || undefined,
        categoryId: filters.category || undefined,
        type: filters.type || undefined,
        status: filters.status || undefined,
        accountId: filters.account || undefined,
        personId: filters.person || undefined,
        fromDate: filters.from || undefined,
        toDate: filters.to || undefined,
        limit: 200,
      }),
    enabled: hasFilters,
    // Typing must not blank the table between two searches.
    placeholderData: keepPreviousData,
  });

  const deepLinkQuery = useQuery({
    queryKey: ['tx-deeplink', urlTxId],
    queryFn: () => searchTransactions({ ids: [urlTxId], limit: 1 }),
    enabled: Boolean(
      urlTxId
      && query.data
      && !query.data.transactions.some((t) => t.id === urlTxId)
      && !(searchQuery.data || []).some((t) => t.id === urlTxId),
    ),
  });

  useEffect(() => {
    if (!urlTxId) return;
    const pool = [
      ...(query.data?.transactions || []),
      ...(searchQuery.data || []),
      ...(deepLinkQuery.data || []),
    ];
    const found = pool.find((t) => t.id === urlTxId);
    if (found && active?.tx.id !== found.id) setActive({ tx: found, tab: 'edit' });
  }, [urlTxId, query.data, searchQuery.data, deepLinkQuery.data, active?.tx.id]);

  const setFilter = (next: Record<string, string>) => {
    const p = new URLSearchParams(searchParams);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setSearchParams(p, { replace: true });
  };

  const resetFilters = () => setFilter(Object.fromEntries(FILTER_KEYS.map((key) => [key, ''])));

  const closeDrawer = () => {
    setActive(null);
    if (urlTxId) setFilter({ txId: '' });
  };

  const bulkMut = useMutation({
    mutationFn: ({ ids, clear: _clear, ...payload }: BulkRequest) =>
      bulkTransactions({ transactionIds: ids, ...payload }),
    onSuccess: async (res, request) => {
      request.clear();
      setBulkDelete(null);
      await invalidateLedgerWrites(client);
      show(`Bulk ${codeLabel(res.action).toLowerCase()} completed (${res.updated} updated).`);
    },
    onError: (e: Error) => {
      setBulkDelete(null);
      show(e.message, 'error');
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteTransaction(id),
    onSuccess: async (_, id) => {
      await invalidateLedgerWrites(client);
      setDeleteTx(null);
      if (active?.tx.id === id) closeDrawer();
      show('Transaction deleted.');
    },
    onError: (error: Error) => {
      setDeleteTx(null);
      show(error.message, 'error');
    },
  });

  if (query.isLoading) {
    return (
      <Card>
        <Skeleton rows={5} />
      </Card>
    );
  }
  if (query.isError || !query.data) {
    return <ErrorState message="Unable to load transactions." onRetry={() => query.refetch()} />;
  }

  const { transactions: allTransactions, categories, persons, accounts } = query.data;
  const searchFailed = hasFilters && searchQuery.isError;
  // Until the first search answers, keep what was on screen; a filtered deep link had nothing yet.
  const rows: TransactionResponse[] = !hasFilters
    ? allTransactions
    : searchFailed
      ? []
      : (searchQuery.data ?? (openedFiltered ? [] : allTransactions));
  const stale = hasFilters && !searchFailed && (!searchQuery.data || searchQuery.isPlaceholderData);

  const nameOf = (list: ReadonlyArray<{ id: string; name: string }>, id: string) =>
    list.find((item) => item.id === id)?.name ?? id;
  const chip = (id: (typeof FILTER_KEYS)[number], label: string): FilterChip[] =>
    filters[id] ? [{ id, label, onRemove: () => setFilter({ [id]: '' }) }] : [];
  const chips: FilterChip[] = [
    ...(idsList.length ? chip('ids', `Linked evidence (${idsList.length})`) : []),
    ...chip('category', nameOf(categories, filters.category)),
    ...chip('type', codeLabel(filters.type)),
    ...chip('status', codeLabel(filters.status)),
    ...chip('account', nameOf(accounts, filters.account)),
    ...chip('person', filters.person === 'SHARED' ? 'Shared only' : nameOf(persons, filters.person)),
    ...chip('from', `From ${formatShortDate(filters.from)}`),
    ...chip('to', `To ${formatShortDate(filters.to)}`),
  ];

  const columns: Array<Column<TransactionResponse>> = [
    {
      id: 'merchant',
      header: 'Merchant',
      sortValue: (t) => merchantName(t).toLowerCase(),
      cell: (t) => (
        <span className="tx-merchant" title={merchantName(t)}>
          <button type="button" className="link-btn tx-name" onClick={() => setActive({ tx: t, tab: 'edit' })}>
            <span>{merchantName(t)}</span>
          </button>
          <span className="tx-meta">
            {codeLabel(t.type)} · {sourceLabel(t.source)}
            {t.split ? ' · Split' : ''}
          </span>
        </span>
      ),
    },
    { id: 'date', header: 'Date', sortValue: (t) => t.txDate, cell: (t) => <DateText value={t.txDate} /> },
    { id: 'category', header: 'Category', cell: (t) => t.categoryName || t.categoryId || 'Uncategorized' },
    { id: 'status', header: 'Status', cell: (t) => <StatusPill status={t.status} /> },
    {
      id: 'amount',
      header: 'Amount',
      align: 'end',
      sortValue: (t) => t.amount,
      cell: (t) => <Amount value={t.amount} kind={kindForType(t.type)} precision="paise" />,
    },
  ];

  const canUpdate = can('transactions.update');
  const canView = can('transactions.view');
  const canDelete = can('transactions.delete');
  const rowActions = (t: TransactionResponse): ActionItem[] => [
    ...(canUpdate ? [{ id: 'edit', label: 'Edit', onSelect: () => setActive({ tx: t, tab: 'edit' }) }] : []),
    ...(canView ? [{ id: 'inspect', label: 'Inspect', onSelect: () => setActive({ tx: t, tab: 'source' }) }] : []),
    ...(canDelete
      ? [{ id: 'delete', label: 'Delete', tone: 'danger' as const, onSelect: () => setDeleteTx(t) }]
      : []),
  ];

  const bulkBusy = bulkMut.isPending || stale;
  const bulkActions = (ids: string[], clearSelection: () => void) => {
    const run = (payload: BulkPayload) => bulkMut.mutate({ ...payload, ids, clear: clearSelection });
    return (
      <>
        <PermissionGuard permission="transactions.update">
          <Select value={bulkCat} onChange={(e) => setBulkCat(e.target.value)} aria-label="Bulk category">
            <option value="">Category...</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Button variant="secondary" onClick={() => run({ action: 'CATEGORIZE', categoryId: bulkCat })} disabled={!bulkCat || bulkBusy}>
            Categorize
          </Button>
          <Select value={bulkType} onChange={(e) => setBulkType(e.target.value)} aria-label="Bulk type">
            <option value="">Type...</option>
            {TRANSACTION_TYPES.filter((type) => type !== 'REFUND').map((type) => (
              <option key={type} value={type}>{codeLabel(type)}</option>
            ))}
          </Select>
          <Button variant="secondary" onClick={() => run({ action: 'SET_TYPE', type: bulkType })} disabled={!bulkType || bulkBusy}>
            Set Type
          </Button>
          <Button variant="secondary" onClick={() => run({ action: 'CONFIRM' })} disabled={bulkBusy}>
            Confirm
          </Button>
        </PermissionGuard>
        <PermissionGuard permission="transactions.delete">
          <Button variant="secondary" onClick={() => setBulkDelete({ ids, clear: clearSelection })} disabled={bulkBusy}>
            Delete
          </Button>
        </PermissionGuard>
        <Button variant="secondary" onClick={clearSelection}>
          Clear
        </Button>
      </>
    );
  };

  return (
    <div className="stack-lg">
      <Card className="stack-md">
        <h2 className="sr-only">Search &amp; Filter Ledger</h2>
        <FilterBar
          search={filters.merchant}
          searchLabel="Filter by merchant or notes"
          onSearchChange={(merchant) => setFilter({ merchant })}
          chips={chips}
          onClearAll={resetFilters}
        >
          <Field label="Category">
            <Select value={filters.category} onChange={(e) => setFilter({ category: e.target.value })}>
              <option value="">All Categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Type">
            <Select value={filters.type} onChange={(e) => setFilter({ type: e.target.value })}>
              <option value="">All Types</option>
              {TRANSACTION_TYPES.map((type) => <option key={type} value={type}>{codeLabel(type)}</option>)}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={filters.status} onChange={(e) => setFilter({ status: e.target.value })}>
              <option value="">All Statuses</option>
              {STATUSES.map((status) => <option key={status} value={status}>{codeLabel(status)}</option>)}
            </Select>
          </Field>
          <Field label="Account">
            <Select value={filters.account} onChange={(e) => setFilter({ account: e.target.value })}>
              <option value="">All Accounts</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
          <Field label="Household member">
            <Select value={filters.person} onChange={(e) => setFilter({ person: e.target.value })}>
              <option value="">Whole Household</option>
              {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value="SHARED">Shared Only</option>
            </Select>
          </Field>
          <Field label="From date">
            <Input type="date" value={filters.from} onChange={(e) => setFilter({ from: e.target.value })} />
          </Field>
          <Field label="To date">
            <Input type="date" value={filters.to} onChange={(e) => setFilter({ to: e.target.value })} />
          </Field>
        </FilterBar>

        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(t) => t.id}
          rowLabel={rowName}
          caption="Transactions"
          initialSort={{ id: 'date', direction: 'desc' }}
          actions={canUpdate || canView || canDelete ? rowActions : undefined}
          bulkActions={bulkActions}
          resetKey={filterKey}
          loading={hasFilters && searchQuery.isFetching}
          error={searchFailed}
          onRetry={() => searchQuery.refetch()}
          filtered={hasFilters}
          onClearFilters={resetFilters}
          emptyAction={
            <PermissionGuard permission="transactions.create">
              <Button onClick={() => setQuickAddOpen(true)}>Add transaction</Button>
            </PermissionGuard>
          }
        />
      </Card>

      {active ? (
        <TransactionDrawer
          key={active.tx.id}
          tx={active.tx}
          initialTab={active.tab}
          categories={categories}
          persons={persons}
          accounts={accounts}
          onClose={closeDrawer}
          onUpdated={(tx) => setActive((current) => (current ? { ...current, tx } : current))}
          notify={show}
        />
      ) : null}

      {deleteTx ? (
        <ConfirmDialog
          variant="danger"
          title={`Delete ${rowName(deleteTx)}?`}
          description="This will permanently remove the transaction and clear linked duplicate/raw-message pointers."
          confirmLabel="Delete"
          pending={remove.isPending}
          onCancel={() => setDeleteTx(null)}
          onConfirm={() => remove.mutate(deleteTx.id)}
        />
      ) : null}
      {bulkDelete ? (
        <ConfirmDialog
          variant="danger"
          title={`Delete ${bulkDelete.ids.length} transaction(s)?`}
          description="Selected transactions will be permanently removed."
          confirmLabel="Delete Selected"
          pending={bulkMut.isPending}
          onCancel={() => setBulkDelete(null)}
          onConfirm={() => bulkMut.mutate({ action: 'DELETE', ...bulkDelete })}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
