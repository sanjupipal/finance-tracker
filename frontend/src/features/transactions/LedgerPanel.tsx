import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAssistant } from '../../context/AssistantContext';
import {
  bulkTransactions,
  deleteTransaction,
  getTransactionSource,
  loadTransactionsView,
  searchTransactions,
  setTransactionSplits,
  updateTransaction,
} from '../../services/api/transactions';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DetailDrawer,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  Toast,
} from '../../components/common/ui';
import { FormField, Input, Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import type { TransactionResponse } from '../../types/domain';
import { formatINR } from '../../utils/format';
import { PermissionGuard } from '../../security/PermissionGuard';
import { useAuthorization } from '../../security/useAuthorization';

export function LedgerPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const { setQuickAddOpen, openAssistantWithPrompt } = useAssistant();
  const { can } = useAuthorization();
  const [searchParams, setSearchParams] = useSearchParams();

  const fIds = searchParams.get('ids') || '';
  const fMerchant = searchParams.get('merchant') || '';
  const fCategory = searchParams.get('category') || '';
  const fType = searchParams.get('type') || '';
  const fStatus = searchParams.get('status') || '';
  const fAccount = searchParams.get('account') || '';
  const fPerson = searchParams.get('person') || '';
  const fFrom = searchParams.get('from') || '';
  const fTo = searchParams.get('to') || '';
  const urlTxId = searchParams.get('txId') || '';

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCat, setBulkCat] = useState('');
  const [bulkType, setBulkType] = useState('');
  const [activeTx, setActiveTx] = useState<TransactionResponse | null>(null);
  const [drawerTab, setDrawerTab] = useState<'edit' | 'split' | 'source'>('edit');
  const [editState, setEditState] = useState<{
    txDate: string;
    merchant: string;
    amount: string;
    type: string;
    categoryId: string;
    accountId: string;
    personId: string;
    linkedTransactionId: string;
    notes: string;
    tagsText: string;
    saveRule: boolean;
  } | null>(null);
  const [splitRows, setSplitRows] = useState<Array<{ categoryId: string; amount: string; notes: string }>>([]);

  const query = useQuery({ queryKey: ['transactions'], queryFn: loadTransactionsView });
  const idsList = fIds ? fIds.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const hasFilters = Boolean(
    idsList.length || fMerchant || fCategory || fType || fStatus || fAccount || fPerson || fFrom || fTo,
  );

  const searchQuery = useQuery({
    queryKey: ['transactions-search', fIds, fMerchant, fCategory, fType, fStatus, fAccount, fPerson, fFrom, fTo],
    queryFn: () =>
      searchTransactions({
        ids: idsList.length ? idsList : undefined,
        merchant: fMerchant || undefined,
        categoryId: fCategory || undefined,
        type: fType || undefined,
        status: fStatus || undefined,
        accountId: fAccount || undefined,
        personId: fPerson || undefined,
        fromDate: fFrom || undefined,
        toDate: fTo || undefined,
        limit: 200,
      }),
    enabled: hasFilters,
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

  const drawerTabs = (['edit', 'split', 'source'] as const).filter((t) =>
    t === 'source' ? can('transactions.view') : can('transactions.update'),
  );
  const activeDrawerTab = drawerTabs.includes(drawerTab) ? drawerTab : drawerTabs[0];

  const sourceQuery = useQuery({
    queryKey: ['tx-source', activeTx?.id],
    queryFn: () => getTransactionSource(activeTx!.id),
    enabled: Boolean(activeTx && activeDrawerTab === 'source'),
  });

  const setFilter = (next: Record<string, string>) => {
    const p = new URLSearchParams(searchParams);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    setSearchParams(p, { replace: true });
  };

  const resetFilters = () => {
    const p = new URLSearchParams();
    const tab = searchParams.get('tab');
    if (tab) p.set('tab', tab);
    setSearchParams(p, { replace: true });
  };

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['transactions'] }),
      client.invalidateQueries({ queryKey: ['transactions-search'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
      client.invalidateQueries({ queryKey: ['review'] }),
      client.invalidateQueries({ queryKey: ['inbox-summary'] }),
      client.invalidateQueries({ queryKey: ['budgets'] }),
      client.invalidateQueries({ queryKey: ['insights'] }),
    ]);
  };

  const openDrawer = (t: TransactionResponse) => {
    setActiveTx(t);
    setDrawerTab('edit');
    setEditState({
      txDate: t.txDate ? t.txDate.slice(0, 16).replace(' ', 'T') : '',
      merchant: t.merchant || '',
      amount: String(t.amount),
      type: t.type,
      categoryId: t.categoryId || '',
      accountId: t.accountId || '',
      personId: t.personId || '',
      linkedTransactionId: t.linkedTransactionId || '',
      notes: t.notes || '',
      tagsText: (t.tags || []).join(', '),
      saveRule: false,
    });
    setSplitRows(
      t.splits && t.splits.length
        ? t.splits.map((s) => ({ categoryId: s.categoryId, amount: String(s.amount), notes: s.notes || '' }))
        : [{ categoryId: t.categoryId || '', amount: String(t.amount), notes: '' }],
    );
  };

  useEffect(() => {
    if (!urlTxId) return;
    const pool = [
      ...(query.data?.transactions || []),
      ...(searchQuery.data || []),
      ...(deepLinkQuery.data || []),
    ];
    const found = pool.find((t) => t.id === urlTxId);
    if (found && activeTx?.id !== found.id) {
      openDrawer(found);
    }
  }, [urlTxId, query.data, searchQuery.data, deepLinkQuery.data, activeTx?.id]);

  const closeDrawer = () => {
    setActiveTx(null);
    if (urlTxId) {
      const p = new URLSearchParams(searchParams);
      p.delete('txId');
      setSearchParams(p, { replace: true });
    }
  };

  const updateMut = useMutation({
    mutationFn: () =>
      updateTransaction(activeTx!.id, {
        txDate: editState!.txDate ? `${editState!.txDate}:00`.slice(0, 19) : undefined,
        amount: Number(editState!.amount),
        type: editState!.type,
        merchant: editState!.merchant,
        categoryId: editState!.categoryId,
        accountId: editState!.accountId,
        personId: editState!.personId,
        linkedTransactionId: editState!.linkedTransactionId,
        notes: editState!.notes,
        tags: editState!.tagsText.split(',').map((s) => s.trim()).filter(Boolean),
        saveRule: editState!.saveRule,
      }),
    onSuccess: async (updated) => {
      setActiveTx(updated);
      await refresh();
      show(editState?.saveRule ? 'Transaction updated & merchant rule saved.' : 'Transaction updated.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const splitMut = useMutation({
    mutationFn: () =>
      setTransactionSplits(
        activeTx!.id,
        splitRows.map((s) => ({ categoryId: s.categoryId, amount: Number(s.amount), notes: s.notes || undefined })),
      ),
    onSuccess: async (updated) => {
      setActiveTx(updated);
      await refresh();
      show('Transaction splits saved.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const bulkMut = useMutation({
    mutationFn: (payload: { action: 'CATEGORIZE' | 'CONFIRM' | 'DELETE' | 'SET_TYPE'; categoryId?: string; type?: string }) =>
      bulkTransactions({ transactionIds: selectedIds, ...payload }),
    onSuccess: async (res) => {
      setSelectedIds([]);
      setBulkDeleteConfirm(false);
      await refresh();
      show(`Bulk ${res.action.toLowerCase()} completed (${res.updated} updated).`);
    },
    onError: (e: Error) => {
      setBulkDeleteConfirm(false);
      show(e.message, 'error');
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteTransaction(id),
    onSuccess: async () => {
      await refresh();
      setDeleteId(null);
      if (activeTx?.id === deleteId) closeDrawer();
      show('Transaction deleted.');
    },
    onError: (error: Error) => {
      setDeleteId(null);
      show(error.message, 'error');
    },
  });

  if (query.isLoading) return <LoadingState label="Loading ledger..." />;
  if (query.isError || !query.data) {
    return <ErrorState message="Unable to load transactions." onRetry={() => query.refetch()} />;
  }

  const { transactions: allTransactions, categories, persons, accounts } = query.data;
  const transactions: TransactionResponse[] = hasFilters
    ? (searchQuery.data || [])
    : allTransactions;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const visibleIds = transactions.map((t) => t.id);
  const selectedVisibleCount = visibleIds.filter((id) => selectedIds.includes(id)).length;
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const splitSum = splitRows.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
  const splitRemaining = activeTx ? Number((activeTx.amount - splitSum).toFixed(2)) : 0;

  return (
    <div className="stack-lg">
      <Card>
        <div className="section-heading">
          <h2>Search & Filter Ledger</h2>
          <div className="inline-actions">
            {idsList.length > 0 ? (
              <Badge>Linked Evidence ({idsList.length} IDs)</Badge>
            ) : null}
            <PermissionGuard permission="transactions.create">
              <Button size="sm" onClick={() => setQuickAddOpen(true)}>+ Add Transaction</Button>
            </PermissionGuard>
          </div>
        </div>
        <div className="form-grid">
          <Input
            placeholder="Merchant or notes..."
            value={fMerchant}
            onChange={(e) => setFilter({ merchant: e.target.value })}
            aria-label="Filter by merchant or notes"
          />
          <Select value={fCategory} onChange={(e) => setFilter({ category: e.target.value })} aria-label="Filter by category">
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select value={fType} onChange={(e) => setFilter({ type: e.target.value })} aria-label="Filter by type">
            <option value="">All Types</option>
            <option>EXPENSE</option>
            <option>INCOME</option>
            <option>TRANSFER</option>
            <option>REFUND</option>
            <option>INVESTMENT</option>
          </Select>
          <Select value={fStatus} onChange={(e) => setFilter({ status: e.target.value })} aria-label="Filter by status">
            <option value="">All Statuses</option>
            <option>CONFIRMED</option>
            <option>NEEDS_REVIEW</option>
            <option>REJECTED</option>
          </Select>
          <Select value={fAccount} onChange={(e) => setFilter({ account: e.target.value })} aria-label="Filter by account">
            <option value="">All Accounts</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <Select value={fPerson} onChange={(e) => setFilter({ person: e.target.value })} aria-label="Filter by person">
            <option value="">Whole Household</option>
            {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="SHARED">Shared Only</option>
          </Select>
          <Input type="date" value={fFrom} onChange={(e) => setFilter({ from: e.target.value })} aria-label="From date" />
          <Input type="date" value={fTo} onChange={(e) => setFilter({ to: e.target.value })} aria-label="To date" />
        </div>
        {hasFilters ? (
          <div className="flex-between" style={{ marginTop: '12px' }}>
            <span className="muted">
              {searchQuery.isFetching ? 'Filtering...' : `Showing ${transactions.length} matching transaction(s)`}
            </span>
            <Button variant="ghost" size="sm" onClick={resetFilters}>Reset All Filters</Button>
          </div>
        ) : null}
        {searchQuery.isError ? (
          <div className="field-error" style={{ marginTop: '8px' }}>
            Unable to execute filtered search. Try resetting filters.
          </div>
        ) : null}
      </Card>

      <Card>
        <div className="section-heading" style={{ marginBottom: '10px' }}>
          <h2 className="card-title" style={{ marginBottom: 0 }}>
            Transactions ({transactions.length})
          </h2>
          <div className="inline-actions">
            {transactions.length > 0 ? (
              <Button
                size="sm"
                variant={allVisibleSelected ? 'dark' : 'ghost'}
                onClick={toggleSelectAll}
              >
                {allVisibleSelected ? 'Deselect All' : `Select All (${transactions.length})`}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="table-wrap desktop-table-view tabular">
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someVisibleSelected;
                    }}
                    onChange={toggleSelectAll}
                    disabled={!transactions.length}
                    aria-label="Select all visible transactions"
                  />
                </th>
                <th>Date</th><th>Type</th><th>Merchant</th><th>Amount</th><th>Category</th><th>Source</th><th>Status</th><th>Action</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((t) => (
                <tr key={t.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(t.id)}
                      onChange={() => toggleSelect(t.id)}
                      aria-label={`Select ${t.merchant}`}
                    />
                  </td>
                  <td>{t.txDate}</td>
                  <td><Badge>{t.type}</Badge></td>
                  <td>
                    <button type="button" className="link-btn" onClick={() => openDrawer(t)}>
                      {t.merchant || 'Unknown'} {t.split ? '(Split)' : ''}
                    </button>
                  </td>
                  <td className="strong">{formatINR(t.amount)}</td>
                  <td>{t.categoryName || t.categoryId || 'Uncategorized'}</td>
                  <td className="muted">{t.source || 'MANUAL'}</td>
                  <td><StatusPill status={t.status} /></td>
                  <td className="inline-actions">
                    <Button variant="ghost" size="sm" onClick={() => openDrawer(t)}>Inspect</Button>
                    <PermissionGuard permission="transactions.delete">
                      <Button variant="danger" size="sm" onClick={() => setDeleteId(t.id)} disabled={remove.isPending}>Delete</Button>
                    </PermissionGuard>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!transactions.length ? (
            <EmptyState
              message="No transactions match the current filters."
              action={hasFilters ? <Button variant="ghost" size="sm" onClick={resetFilters}>Reset Filters</Button> : undefined}
            />
          ) : null}
        </div>

        <div className="mobile-card-list tabular">
          {transactions.length ? transactions.map((t) => (
            <div key={t.id} className="mobile-card-item">
              <div className="mobile-card-row">
                <label className="inline-actions" style={{ fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(t.id)}
                    onChange={() => toggleSelect(t.id)}
                    aria-label={`Select ${t.merchant}`}
                  />
                  <span>{t.merchant || 'Unknown Merchant'}</span>
                </label>
                <span className="strong">{formatINR(t.amount)}</span>
              </div>
              <div className="mobile-card-row muted">
                <span>{t.txDate} · {t.type} · {t.source || 'MANUAL'}</span>
                <StatusPill status={t.status} />
              </div>
              <div className="mobile-card-row">
                <span>{t.categoryName || t.categoryId || 'Uncategorized'}</span>
                <div className="inline-actions">
                  <Button variant="ghost" size="sm" onClick={() => openDrawer(t)}>Edit</Button>
                  <PermissionGuard permission="transactions.delete">
                    <Button variant="danger" size="sm" onClick={() => setDeleteId(t.id)}>Delete</Button>
                  </PermissionGuard>
                </div>
              </div>
            </div>
          )) : (
            <EmptyState
              message="No transactions match the current filters."
              action={hasFilters ? <Button variant="ghost" size="sm" onClick={resetFilters}>Reset Filters</Button> : undefined}
            />
          )}
        </div>
      </Card>

      {selectedIds.length > 0 ? (
        <div className="bulk-bar">
          <span><strong>{selectedIds.length}</strong> selected</span>
          <div className="inline-actions">
            <PermissionGuard permission="transactions.update">
              <Select value={bulkCat} onChange={(e) => setBulkCat(e.target.value)} aria-label="Bulk category">
                <option value="">Category...</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Button size="sm" onClick={() => bulkCat && bulkMut.mutate({ action: 'CATEGORIZE', categoryId: bulkCat })} disabled={!bulkCat || bulkMut.isPending}>
                Categorize
              </Button>
              <Select value={bulkType} onChange={(e) => setBulkType(e.target.value)} aria-label="Bulk type">
                <option value="">Type...</option>
                <option>EXPENSE</option><option>INCOME</option><option>TRANSFER</option><option>INVESTMENT</option>
              </Select>
              <Button size="sm" variant="ghost" onClick={() => bulkType && bulkMut.mutate({ action: 'SET_TYPE', type: bulkType })} disabled={!bulkType || bulkMut.isPending}>
                Set Type
              </Button>
              <Button size="sm" variant="success" onClick={() => bulkMut.mutate({ action: 'CONFIRM' })} disabled={bulkMut.isPending}>Confirm</Button>
            </PermissionGuard>
            <PermissionGuard permission="transactions.delete">
              <Button size="sm" variant="danger" onClick={() => setBulkDeleteConfirm(true)} disabled={bulkMut.isPending}>Delete</Button>
            </PermissionGuard>
            {!allVisibleSelected && transactions.length > 0 ? (
              <Button size="sm" variant="ghost" onClick={toggleSelectAll} disabled={bulkMut.isPending}>
                Select All ({transactions.length})
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>Clear</Button>
          </div>
        </div>
      ) : null}

      <DetailDrawer
        open={Boolean(activeTx && editState)}
        title={activeTx?.merchant || 'Transaction Details'}
        onClose={closeDrawer}
      >
        {activeTx && editState ? (
          <>
            <div className="pill-tabs">
              {drawerTabs.map((t) => (
                <button key={t} type="button" className={`pill-btn ${activeDrawerTab === t ? 'active' : ''}`} onClick={() => setDrawerTab(t)}>
                  {t === 'edit' ? 'Edit & Rule' : t === 'split' ? 'Split Categories' : 'Source Evidence'}
                </button>
              ))}
            </div>

            {activeDrawerTab === 'edit' ? (
              <div className="stack-md">
                <FormField label="Date & Time">
                  <Input type="datetime-local" value={editState.txDate} onChange={(e) => setEditState({ ...editState, txDate: e.target.value })} />
                </FormField>
                <div className="grid-2">
                  <FormField label="Merchant">
                    <Input value={editState.merchant} onChange={(e) => setEditState({ ...editState, merchant: e.target.value })} />
                  </FormField>
                  <FormField label="Amount (₹)">
                    <Input type="number" step="0.01" value={editState.amount} onChange={(e) => setEditState({ ...editState, amount: e.target.value })} />
                  </FormField>
                </div>
                <div className="grid-2">
                  <FormField label="Type">
                    <Select value={editState.type} onChange={(e) => setEditState({ ...editState, type: e.target.value })}>
                      <option>EXPENSE</option><option>INCOME</option><option>TRANSFER</option><option>REFUND</option><option>INVESTMENT</option>
                    </Select>
                  </FormField>
                  <FormField label="Category">
                    <Select value={editState.categoryId} onChange={(e) => setEditState({ ...editState, categoryId: e.target.value })}>
                      <option value="">Uncategorized</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                  </FormField>
                </div>
                <div className="grid-2">
                  <FormField label="Account">
                    <Select value={editState.accountId} onChange={(e) => setEditState({ ...editState, accountId: e.target.value })}>
                      <option value="">No Account</option>
                      {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </Select>
                  </FormField>
                  <FormField label="Household Member">
                    <Select value={editState.personId} onChange={(e) => setEditState({ ...editState, personId: e.target.value })}>
                      <option value="">Shared / Household</option>
                      {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </Select>
                  </FormField>
                </div>
                {editState.type === 'REFUND' ? (
                  <FormField label="Linked Original Expense ID">
                    <Input value={editState.linkedTransactionId} onChange={(e) => setEditState({ ...editState, linkedTransactionId: e.target.value })} placeholder="Original expense ID" />
                  </FormField>
                ) : null}
                <FormField label="Tags (comma-separated)">
                  <Input value={editState.tagsText} onChange={(e) => setEditState({ ...editState, tagsText: e.target.value })} placeholder="goa-trip, reimbursable" />
                </FormField>
                <FormField label="Notes">
                  <Input value={editState.notes} onChange={(e) => setEditState({ ...editState, notes: e.target.value })} />
                </FormField>
                <label className="inline-actions" style={{ fontSize: '13px' }}>
                  <input type="checkbox" checked={editState.saveRule} onChange={(e) => setEditState({ ...editState, saveRule: e.target.checked })} />
                  <span>Always categorize “{editState.merchant || 'this merchant'}” with selected category</span>
                </label>
                <Button onClick={() => updateMut.mutate()} disabled={updateMut.isPending}>
                  {updateMut.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            ) : null}

            {activeDrawerTab === 'split' ? (
              <div className="stack-md">
                <p className="muted">
                  Parent Total: {formatINR(activeTx.amount)} · Remaining to allocate: <strong>{formatINR(splitRemaining)}</strong>
                </p>
                {splitRows.map((row, idx) => (
                  <div key={idx} className="inline-actions">
                    <Select
                      value={row.categoryId}
                      onChange={(e) => setSplitRows(splitRows.map((r, i) => (i === idx ? { ...r, categoryId: e.target.value } : r)))}
                    >
                      <option value="">Category</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                    <Input
                      type="number"
                      step="0.01"
                      value={row.amount}
                      onChange={(e) => setSplitRows(splitRows.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r)))}
                    />
                    <Button variant="ghost" size="sm" onClick={() => setSplitRows(splitRows.filter((_, i) => i !== idx))}>✕</Button>
                  </div>
                ))}
                <div className="inline-actions">
                  <Button variant="ghost" onClick={() => setSplitRows([...splitRows, { categoryId: '', amount: '0', notes: '' }])}>+ Add Split</Button>
                  <Button onClick={() => splitMut.mutate()} disabled={Math.abs(splitRemaining) > 0.01 || splitMut.isPending}>
                    Save Splits
                  </Button>
                </div>
              </div>
            ) : null}

            {activeDrawerTab === 'source' ? (
              <div className="stack-md">
                <div className="card-sub">
                  <strong>Source:</strong> {activeTx.source} {activeTx.paymentMethod ? `· ${activeTx.paymentMethod}` : ''}
                  {activeTx.referenceId ? <div><strong>Reference:</strong> <code>{activeTx.referenceId}</code></div> : null}
                </div>
                <pre style={{ whiteSpace: 'pre-wrap', fontSize: '12px', background: 'var(--surface-subtle)', padding: '12px', borderRadius: '8px', overflowX: 'auto' }}>
                  {sourceQuery.isLoading ? 'Loading source evidence...' : JSON.stringify(sourceQuery.data, null, 2)}
                </pre>
                {activeTx.merchant ? (
                  <PermissionGuard permission="assistant.access">
                    <Button
                      variant="ghost"
                      onClick={() => openAssistantWithPrompt(`Find receipts or transactions for ${activeTx.merchant}`)}
                    >
                      Ask AI for related receipts
                    </Button>
                  </PermissionGuard>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}
      </DetailDrawer>

      {deleteId ? (
        <ConfirmDialog
          title="Delete transaction?"
          description="This will permanently remove the transaction and clear linked duplicate/raw-message pointers."
          confirmLabel="Delete"
          onCancel={() => setDeleteId(null)}
          onConfirm={() => remove.mutate(deleteId)}
        />
      ) : null}
      {bulkDeleteConfirm ? (
        <ConfirmDialog
          title={`Delete ${selectedIds.length} transaction(s)?`}
          description="Selected transactions will be permanently removed from your ledger."
          confirmLabel="Delete Selected"
          onCancel={() => setBulkDeleteConfirm(false)}
          onConfirm={() => bulkMut.mutate({ action: 'DELETE' })}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
