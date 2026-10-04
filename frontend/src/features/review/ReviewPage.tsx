import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { approveTransaction, loadReview, recategorizeTransaction, rejectTransaction } from '../../services/api/review';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';

export function ReviewPage() {
  const client = useQueryClient(); const { toast, show, clear } = useToast(); const [selected, setSelected] = useState<Record<string, string>>({});
  const query = useQuery({ queryKey: ['review'], queryFn: loadReview });
  const action = useMutation({ mutationFn: ({ type, id, categoryId }: { type: 'approve' | 'reject' | 'recategorize'; id: string; categoryId?: string }) => type === 'approve' ? approveTransaction(id) : type === 'reject' ? rejectTransaction(id) : recategorizeTransaction(id, categoryId || ''), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['review'] }); await client.invalidateQueries({ queryKey: ['transactions'] }); await client.invalidateQueries({ queryKey: ['dashboard'] }); show('Review queue updated.'); }, onError: (e: Error) => show(e.message, 'error') });
  if (query.isLoading) return <LoadingState />; if (query.isError || !query.data) return <ErrorState message="Unable to load the review queue." onRetry={() => query.refetch()} />;
  const { rows, categories } = query.data;
  return <div className="stack-lg"><PageTitle title="Review Queue" />
    <Card><div className="table-wrap"><table><thead><tr><th>Date</th><th>Merchant</th><th>Amount</th><th>Type</th><th>Category</th><th>Actions</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.txDate}</td><td>{row.merchant}</td><td className="strong">₹{row.amount.toLocaleString('en-IN')}</td><td>{row.type}</td><td>{row.categoryName || row.categoryId || '—'}</td><td><div className="inline-actions"><Button variant="success" onClick={() => action.mutate({ type: 'approve', id: row.id })} disabled={action.isPending}>Approve</Button><Button variant="dark" onClick={() => action.mutate({ type: 'reject', id: row.id })} disabled={action.isPending}>Reject</Button><Select value={selected[row.id] || ''} onChange={(e) => setSelected((current) => ({ ...current, [row.id]: e.target.value }))} aria-label={`Category for ${row.merchant}`}><option value="">Category</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select><Button onClick={() => action.mutate({ type: 'recategorize', id: row.id, categoryId: selected[row.id] })} disabled={action.isPending || !selected[row.id]}>Fix</Button></div></td></tr>)}</tbody></table>{!rows.length ? <EmptyState message="No transactions are waiting for review." /> : null}</div></Card>
    {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
  </div>;
}
