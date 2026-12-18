import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { approveTransaction, loadReview, rejectTransaction } from '../../services/api/review';
import { listDuplicates, resolveDuplicate } from '../../services/api/imports';
import { updateTransaction } from '../../services/api/transactions';
import { invalidateLedgerWrites } from '../../services/queryKeys';
import { Amount } from '../../components/ui/Amount';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateText } from '../../components/ui/DateText';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/Feedback';
import { Checkbox, Select } from '../../components/ui/Form';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Badge, StatusPill } from '../../components/ui/StatusPill';
import { Toast } from '../../components/ui/Toast';
import { formatAmount, kindForType } from '../../lib/format/amount';
import { useToast } from '../../hooks';
import { PermissionGuard } from '../../security/PermissionGuard';
import type { TransactionResponse } from '../../types/domain';
import { codeLabel, sourceLabel } from './labels';

type Queue = 'review' | 'duplicates';

export function ReviewPanel() {
  const client = useQueryClient();
  const [searchParams] = useSearchParams();
  const { toast, show, clear } = useToast();
  const [subTab, setSubTab] = useState<Queue>(searchParams.get('sub') === 'duplicates' ? 'duplicates' : 'review');
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [saveRuleMap, setSaveRuleMap] = useState<Record<string, boolean>>({});
  const [rejecting, setRejecting] = useState<TransactionResponse | null>(null);

  const query = useQuery({ queryKey: ['review'], queryFn: loadReview });
  const dupQuery = useQuery({ queryKey: ['duplicates'], queryFn: listDuplicates });

  const refresh = async () => {
    await Promise.all([
      invalidateLedgerWrites(client),
      client.invalidateQueries({ queryKey: ['settings'] }),
      client.invalidateQueries({ queryKey: ['reference-data'] }),
    ]);
  };

  const action = useMutation({
    mutationFn: ({
      type,
      id,
      categoryId,
      saveRule,
    }: {
      type: 'approve' | 'reject' | 'recategorize' | 'transfer';
      id: string;
      categoryId?: string;
      saveRule?: boolean;
    }) =>
      type === 'approve'
        ? approveTransaction(id)
        : type === 'reject'
          ? rejectTransaction(id)
          : type === 'transfer'
            ? updateTransaction(id, { type: 'TRANSFER', status: 'CONFIRMED' }).then(() => undefined)
            : updateTransaction(id, { categoryId, status: 'CONFIRMED', saveRule }).then(() => undefined),
    onSuccess: async () => {
      setRejecting(null);
      await refresh();
      show('Review queue updated.');
    },
    onError: (e: Error) => {
      setRejecting(null);
      show(e.message, 'error');
    },
  });

  const dupAction = useMutation({
    mutationFn: ({ id, resolution }: { id: string; resolution: 'MERGE' | 'KEPT_BOTH' | 'DISMISS' }) =>
      resolveDuplicate(id, resolution),
    onSuccess: async () => {
      await refresh();
      show('Duplicate candidate resolved.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  if (query.isLoading) return <LoadingState label="Loading review queue..." />;
  if (query.isError || !query.data) {
    return <ErrorState message="Unable to load the review queue." onRetry={() => query.refetch()} />;
  }

  const { rows, categories } = query.data;
  const duplicates = dupQuery.data || [];

  const columns: Array<Column<TransactionResponse>> = [
    {
      id: 'merchant',
      header: 'Merchant',
      sortValue: (row) => (row.merchant || '').toLowerCase(),
      cell: (row) => <strong>{row.merchant || 'Unknown'}</strong>,
    },
    { id: 'date', header: 'Date', sortValue: (row) => row.txDate, cell: (row) => <DateText value={row.txDate} /> },
    {
      id: 'type',
      header: 'Type',
      cell: (row) => {
        const extra = [row.flowDirection, row.economicClass].filter((v) => v && v !== 'UNKNOWN');
        return (
          <span className="tx-merchant">
            <span>{codeLabel(row.type)}</span>
            {extra.length ? <span className="tx-meta">{extra.map((v) => codeLabel(v)).join(' · ')}</span> : null}
          </span>
        );
      },
    },
    {
      id: 'confidence',
      header: 'Confidence',
      cell: (row) => <Badge>{row.confidence != null ? `${Math.round(row.confidence * 100)}%` : '—'}</Badge>,
    },
    { id: 'category', header: 'Category', cell: (row) => row.categoryName || row.categoryId || 'Uncategorized' },
    {
      id: 'amount',
      header: 'Amount',
      align: 'end',
      sortValue: (row) => row.amount,
      cell: (row) => <Amount value={row.amount} kind={kindForType(row.type)} precision="paise" />,
    },
    {
      id: 'decide',
      header: 'Decide',
      cell: (row) => (
        <div className="review-actions">
          <div className="inline-actions">
            <PermissionGuard permission="transactions.review">
              <Button size="sm" onClick={() => action.mutate({ type: 'approve', id: row.id })} disabled={action.isPending}>
                Approve
              </Button>
            </PermissionGuard>
            <PermissionGuard permission="transactions.update">
              <Button variant="secondary" size="sm" onClick={() => action.mutate({ type: 'transfer', id: row.id })} disabled={action.isPending}>
                Transfer
              </Button>
            </PermissionGuard>
            <PermissionGuard permission="transactions.review">
              <Button variant="secondary" size="sm" onClick={() => setRejecting(row)} disabled={action.isPending}>
                Reject
              </Button>
            </PermissionGuard>
          </div>
          <PermissionGuard permission="transactions.update">
            <div className="inline-actions">
              <Select
                value={selected[row.id] || ''}
                onChange={(e) => setSelected((c) => ({ ...c, [row.id]: e.target.value }))}
                aria-label={`Category for ${row.merchant}`}
              >
                <option value="">Category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Checkbox
                label="Rule"
                checked={Boolean(saveRuleMap[row.id])}
                onChange={(e) => setSaveRuleMap((c) => ({ ...c, [row.id]: e.target.checked }))}
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  action.mutate({
                    type: 'recategorize',
                    id: row.id,
                    categoryId: selected[row.id],
                    saveRule: Boolean(saveRuleMap[row.id]),
                  })
                }
                disabled={action.isPending || !selected[row.id]}
              >
                Fix
              </Button>
            </div>
          </PermissionGuard>
        </div>
      ),
    },
  ];

  return (
    <div className="stack-lg">
      <SegmentedControl<Queue>
        label="Review queue"
        value={subTab}
        onChange={setSubTab}
        options={[
          { value: 'review', label: `Needs Review (${rows.length})` },
          { value: 'duplicates', label: `Duplicate Candidates (${duplicates.length})` },
        ]}
      />

      {subTab === 'review' ? (
        <Card>
          {rows.length ? (
            <div className="review-table">
              <DataTable
                rows={rows}
                columns={columns}
                rowKey={(row) => row.id}
                rowLabel={(row) => row.merchant || 'Unknown'}
                caption="Transactions awaiting review"
                noun="transactions to review"
                cap={Number.POSITIVE_INFINITY}
              />
            </div>
          ) : (
            <EmptyState message="All caught up — no transactions awaiting review." />
          )}
        </Card>
      ) : (
        <div className="stack-md">
          {dupQuery.isError ? (
            <ErrorState message="Unable to load duplicate candidates." onRetry={() => dupQuery.refetch()} />
          ) : duplicates.length ? duplicates.map((d) => (
            <Card key={d.id}>
              <div className="flex-between">
                <strong>{/^[A-Z_]+$/.test(d.matchReason) ? codeLabel(d.matchReason) : d.matchReason}</strong>
                <Badge>Match {Math.round(d.matchScore * 100)}%</Badge>
              </div>
              <div className="grid-2 duplicate-pair">
                {([['Primary', d.primaryTx], ['Incoming', d.candidateTx]] as const).map(([role, tx]) => (
                  <div key={role} className="card-sub">
                    <div className="eyebrow">{role} · {sourceLabel(tx.source)}</div>
                    <strong>
                      {tx.merchant} · <Amount value={tx.amount} kind={kindForType(tx.type)} precision="paise" />
                    </strong>
                    <div className="muted">
                      <DateText value={tx.txDate} /> <StatusPill status={tx.status} />
                    </div>
                  </div>
                ))}
              </div>
              <PermissionGuard permission="transactions.review">
                <div className="inline-actions">
                  <Button onClick={() => dupAction.mutate({ id: d.id, resolution: 'MERGE' })} disabled={dupAction.isPending}>Merge Sources</Button>
                  <Button variant="secondary" onClick={() => dupAction.mutate({ id: d.id, resolution: 'KEPT_BOTH' })} disabled={dupAction.isPending}>Keep Both</Button>
                  <Button variant="secondary" onClick={() => dupAction.mutate({ id: d.id, resolution: 'DISMISS' })} disabled={dupAction.isPending}>Dismiss</Button>
                </div>
              </PermissionGuard>
            </Card>
          )) : <Card><EmptyState message="No pending duplicate candidates." /></Card>}
        </div>
      )}

      {rejecting ? (
        <ConfirmDialog
          title={`Reject ${rejecting.merchant || 'Unknown'}, ${formatAmount(rejecting.amount, { kind: kindForType(rejecting.type), precision: 'paise' })}?`}
          description="Marks this transaction as rejected and removes it from the review queue."
          confirmLabel="Reject transaction"
          pending={action.isPending}
          onCancel={() => setRejecting(null)}
          onConfirm={() => action.mutate({ type: 'reject', id: rejecting.id })}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
