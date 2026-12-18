import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { approveTransaction, loadReview, rejectTransaction } from '../../services/api/review';
import { listDuplicates, resolveDuplicate } from '../../services/api/imports';
import { updateTransaction } from '../../services/api/transactions';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Toast,
} from '../../components/common/ui';
import { Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import { formatINR } from '../../utils/format';
import { PermissionGuard } from '../../security/PermissionGuard';

export function ReviewPanel() {
  const client = useQueryClient();
  const [searchParams] = useSearchParams();
  const { toast, show, clear } = useToast();
  const [subTab, setSubTab] = useState<'review' | 'duplicates'>(
    searchParams.get('sub') === 'duplicates' ? 'duplicates' : 'review',
  );
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [saveRuleMap, setSaveRuleMap] = useState<Record<string, boolean>>({});

  const query = useQuery({ queryKey: ['review'], queryFn: loadReview });
  const dupQuery = useQuery({ queryKey: ['duplicates'], queryFn: listDuplicates });

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['review'] }),
      client.invalidateQueries({ queryKey: ['duplicates'] }),
      client.invalidateQueries({ queryKey: ['transactions'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
      client.invalidateQueries({ queryKey: ['inbox-summary'] }),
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
      await refresh();
      show('Review queue updated.');
    },
    onError: (e: Error) => show(e.message, 'error'),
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

  return (
    <div className="stack-lg">
      <div className="pill-tabs">
        <button type="button" className={`pill-btn ${subTab === 'review' ? 'active' : ''}`} onClick={() => setSubTab('review')}>
          Needs Review ({rows.length})
        </button>
        <button type="button" className={`pill-btn ${subTab === 'duplicates' ? 'active' : ''}`} onClick={() => setSubTab('duplicates')}>
          Duplicate Candidates ({duplicates.length})
        </button>
      </div>

      {subTab === 'review' ? (
        <Card>
          <div className="table-wrap desktop-table-view tabular">
            <table>
              <thead>
                <tr><th>Date</th><th>Merchant</th><th>Amount</th><th>Type</th><th>Confidence</th><th>Category</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.txDate}</td>
                    <td><strong>{row.merchant || 'Unknown'}</strong></td>
                    <td className="strong">{formatINR(row.amount)}</td>
                    <td>
                      <div>{row.type}</div>
                      {(row.flowDirection && row.flowDirection !== 'UNKNOWN') || (row.economicClass && row.economicClass !== 'UNKNOWN') ? (
                        <div className="muted" style={{ fontSize: '11px' }}>
                          {row.flowDirection || '—'} · {row.economicClass || '—'}
                        </div>
                      ) : null}
                    </td>
                    <td><Badge>{row.confidence != null ? `${Math.round(row.confidence * 100)}%` : '—'}</Badge></td>
                    <td>{row.categoryName || row.categoryId || 'Uncategorized'}</td>
                    <td>
                      <div className="inline-actions">
                        <PermissionGuard permission="transactions.review">
                          <Button variant="success" size="sm" onClick={() => action.mutate({ type: 'approve', id: row.id })} disabled={action.isPending}>Approve</Button>
                        </PermissionGuard>
                        <PermissionGuard permission="transactions.update">
                          <Button variant="ghost" size="sm" onClick={() => action.mutate({ type: 'transfer', id: row.id })} disabled={action.isPending}>Transfer</Button>
                        </PermissionGuard>
                        <PermissionGuard permission="transactions.review">
                          <Button variant="dark" size="sm" onClick={() => action.mutate({ type: 'reject', id: row.id })} disabled={action.isPending}>Reject</Button>
                        </PermissionGuard>
                        <PermissionGuard permission="transactions.update">
                        <Select
                          value={selected[row.id] || ''}
                          onChange={(e) => setSelected((c) => ({ ...c, [row.id]: e.target.value }))}
                          aria-label={`Category for ${row.merchant}`}
                        >
                          <option value="">Category</option>
                          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </Select>
                        <label className="inline-actions" style={{ fontSize: '11.5px' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(saveRuleMap[row.id])}
                            onChange={(e) => setSaveRuleMap((c) => ({ ...c, [row.id]: e.target.checked }))}
                          />
                          <span>Rule</span>
                        </label>
                        <Button
                          size="sm"
                          onClick={() => action.mutate({
                            type: 'recategorize',
                            id: row.id,
                            categoryId: selected[row.id],
                            saveRule: Boolean(saveRuleMap[row.id]),
                          })}
                          disabled={action.isPending || !selected[row.id]}
                        >
                          Fix
                        </Button>
                        </PermissionGuard>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length ? <EmptyState message="All caught up — no transactions awaiting review." /> : null}
          </div>

          <div className="mobile-card-list tabular">
            {rows.length ? rows.map((row) => (
              <div key={row.id} className="mobile-card-item">
                <div className="mobile-card-row">
                  <strong>{row.merchant || 'Unknown'}</strong>
                  <span className="strong">{formatINR(row.amount)}</span>
                </div>
                <div className="mobile-card-row muted">
                  <span>
                    {row.txDate} · {row.type}
                    {row.economicClass && row.economicClass !== 'UNKNOWN' ? ` (${row.flowDirection || ''} ${row.economicClass})` : ''}
                  </span>
                  <Badge>{row.confidence != null ? `${Math.round(row.confidence * 100)}%` : '—'}</Badge>
                </div>
                <div className="inline-actions">
                  <PermissionGuard permission="transactions.review">
                    <Button variant="success" size="sm" onClick={() => action.mutate({ type: 'approve', id: row.id })} disabled={action.isPending}>Approve</Button>
                  </PermissionGuard>
                  <PermissionGuard permission="transactions.update">
                    <Button variant="ghost" size="sm" onClick={() => action.mutate({ type: 'transfer', id: row.id })} disabled={action.isPending}>Transfer</Button>
                  </PermissionGuard>
                  <PermissionGuard permission="transactions.review">
                    <Button variant="dark" size="sm" onClick={() => action.mutate({ type: 'reject', id: row.id })} disabled={action.isPending}>Reject</Button>
                  </PermissionGuard>
                </div>
                <PermissionGuard permission="transactions.update">
                <div className="inline-actions">
                  <Select
                    value={selected[row.id] || ''}
                    onChange={(e) => setSelected((c) => ({ ...c, [row.id]: e.target.value }))}
                    aria-label={`Category for ${row.merchant}`}
                  >
                    <option value="">Fix Category...</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                  <Button
                    size="sm"
                    onClick={() => action.mutate({ type: 'recategorize', id: row.id, categoryId: selected[row.id], saveRule: true })}
                    disabled={action.isPending || !selected[row.id]}
                  >
                    Fix & Rule
                  </Button>
                </div>
                </PermissionGuard>
              </div>
            )) : <EmptyState message="All caught up — no transactions awaiting review." />}
          </div>
        </Card>
      ) : (
        <div className="stack-md">
          {dupQuery.isError ? (
            <ErrorState message="Unable to load duplicate candidates." onRetry={() => dupQuery.refetch()} />
          ) : duplicates.length ? duplicates.map((d) => (
            <Card key={d.id}>
              <div className="flex-between" style={{ marginBottom: '10px' }}>
                <strong>{d.matchReason}</strong>
                <Badge>Match {Math.round(d.matchScore * 100)}%</Badge>
              </div>
              <div className="grid-2 tabular">
                <div className="card-sub">
                  <div className="eyebrow">Primary ({d.primaryTx.source})</div>
                  <strong>{d.primaryTx.merchant} · {formatINR(d.primaryTx.amount)}</strong>
                  <div className="muted">{d.primaryTx.txDate} · {d.primaryTx.status}</div>
                </div>
                <div className="card-sub">
                  <div className="eyebrow">Incoming ({d.candidateTx.source})</div>
                  <strong>{d.candidateTx.merchant} · {formatINR(d.candidateTx.amount)}</strong>
                  <div className="muted">{d.candidateTx.txDate} · {d.candidateTx.status}</div>
                </div>
              </div>
              <PermissionGuard permission="transactions.review">
                <div className="inline-actions" style={{ marginTop: '12px' }}>
                  <Button size="sm" onClick={() => dupAction.mutate({ id: d.id, resolution: 'MERGE' })} disabled={dupAction.isPending}>Merge Sources</Button>
                  <Button variant="success" size="sm" onClick={() => dupAction.mutate({ id: d.id, resolution: 'KEPT_BOTH' })} disabled={dupAction.isPending}>Keep Both</Button>
                  <Button variant="ghost" size="sm" onClick={() => dupAction.mutate({ id: d.id, resolution: 'DISMISS' })} disabled={dupAction.isPending}>Dismiss</Button>
                </div>
              </PermissionGuard>
            </Card>
          )) : <Card><EmptyState message="No pending duplicate candidates." /></Card>}
        </div>
      )}

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
