import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { createTransaction, deleteTransaction, loadTransactionsView, searchTransactions } from '../../services/api/transactions';
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { FieldError, Input, Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import type { TransactionResponse } from '../../types/domain';

const transactionSchema = z.object({ amount: z.string().min(1, 'Amount is required').refine((v) => Number(v) > 0, 'Enter an amount greater than 0'), type: z.string().min(1), merchant: z.string().optional(), categoryId: z.string().optional(), personId: z.string().optional(), accountId: z.string().optional(), notes: z.string().optional() });
type TransactionForm = z.infer<typeof transactionSchema>;

export function TransactionsPage() {
  const client = useQueryClient(); const { toast, show, clear } = useToast(); const [deleteId, setDeleteId] = useState<string | null>(null);
  const [searchMerchant, setSearchMerchant] = useState('');
  const [searchCategory, setSearchCategory] = useState('');

  const query = useQuery({ queryKey: ['transactions'], queryFn: loadTransactionsView });
  const searchMutation = useQuery({
    queryKey: ['transactions-search', searchMerchant, searchCategory],
    queryFn: () => searchTransactions({ merchant: searchMerchant || undefined, categoryId: searchCategory || undefined }),
    enabled: Boolean(searchMerchant || searchCategory),
  });

  const form = useForm<TransactionForm>({ defaultValues: { type: 'EXPENSE', amount: '' } });
  const create = useMutation({ mutationFn: (values: TransactionForm) => createTransaction({ amount: Number(values.amount), type: values.type, merchant: values.merchant || undefined, categoryId: values.categoryId || undefined, personId: values.personId || undefined, accountId: values.accountId || undefined, notes: values.notes || undefined }), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['transactions'] }); await client.invalidateQueries({ queryKey: ['dashboard'] }); form.reset({ type: 'EXPENSE', amount: '' }); show('Transaction added successfully.'); }, onError: (error: Error) => show(error.message, 'error') });
  const remove = useMutation({ mutationFn: (id: string) => deleteTransaction(id), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['transactions'] }); await client.invalidateQueries({ queryKey: ['dashboard'] }); setDeleteId(null); show('Transaction deleted successfully.'); }, onError: (error: Error) => { setDeleteId(null); show(error.message, 'error'); } });

  if (query.isLoading) return <LoadingState />;
  if (query.isError || !query.data) return <ErrorState message="Unable to load transactions." onRetry={() => query.refetch()} />;
  const { transactions: allTransactions, categories, persons, accounts } = query.data;

  const transactions: TransactionResponse[] = (searchMerchant || searchCategory) && searchMutation.data ? searchMutation.data : allTransactions;

  const submit = (values: TransactionForm) => { const parsed = transactionSchema.safeParse(values); if (!parsed.success) { show(parsed.error.issues[0]?.message || 'Please check the form.', 'error'); return; } create.mutate(parsed.data); };
  return <div className="stack-lg"><PageTitle title="Transactions & Search" />
    <Card><form className="form-grid" onSubmit={form.handleSubmit(submit)}>
      <div><Input type="number" step="0.01" placeholder="Amount" {...form.register('amount')} /><FieldError message={form.formState.errors.amount?.message} /></div>
      <Select {...form.register('type')}><option>EXPENSE</option><option>INCOME</option><option>INVESTMENT</option><option>TRANSFER</option><option>REFUND</option></Select>
      <Input placeholder="Merchant" {...form.register('merchant')} />
      <Select {...form.register('categoryId')}><option value="">Category</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
      <Select {...form.register('personId')}><option value="">Person</option>{persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
      <Select {...form.register('accountId')}><option value="">Account</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
      <Input placeholder="Notes" {...form.register('notes')} />
      <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Adding...' : 'Add'}</Button>
    </form></Card>

    <Card>
      <div className="section-heading mb-3"><h3>Search & Filter</h3></div>
      <div className="form-grid compact">
        <Input placeholder="Filter by merchant..." value={searchMerchant} onChange={(e) => setSearchMerchant(e.target.value)} />
        <Select value={searchCategory} onChange={(e) => setSearchCategory(e.target.value)}>
          <option value="">All Categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Button variant="dark" onClick={() => { setSearchMerchant(''); setSearchCategory(''); }}>Reset</Button>
      </div>
    </Card>

    <Card>
      <div className="table-wrap desktop-table-view">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Merchant</th>
              <th>Amount</th>
              <th>Category</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id}>
                <td>{t.txDate}</td>
                <td>{t.type}</td>
                <td>{t.merchant}</td>
                <td className="strong">₹{t.amount.toLocaleString('en-IN')}</td>
                <td>{t.categoryName || t.categoryId || '—'}</td>
                <td><BadgeStatus value={t.status} /></td>
                <td><Button variant="danger" onClick={() => setDeleteId(t.id)} disabled={remove.isPending}>Delete</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!transactions.length ? <EmptyState message="No transactions found." /> : null}
      </div>

      <div className="mobile-card-list">
        {transactions.map((t) => (
          <div key={t.id} className="mobile-card-item">
            <div className="mobile-card-row">
              <span className="font-bold">{t.merchant || 'Unknown Merchant'}</span>
              <span className="strong text-brand-600">₹{t.amount.toLocaleString('en-IN')}</span>
            </div>
            <div className="mobile-card-row text-xs text-muted">
              <span>{t.txDate} • {t.type}</span>
              <BadgeStatus value={t.status} />
            </div>
            <div className="mobile-card-row">
              <span className="text-xs text-slate-600">{t.categoryName || t.categoryId || 'Uncategorized'}</span>
              <Button variant="danger" onClick={() => setDeleteId(t.id)} disabled={remove.isPending}>Delete</Button>
            </div>
          </div>
        ))}
        {!transactions.length ? <EmptyState message="No transactions found." /> : null}
      </div>
    </Card>
    {deleteId ? <ConfirmDialog title="Delete transaction?" description="This will permanently delete the selected transaction from the backend." confirmLabel="Delete" onCancel={() => setDeleteId(null)} onConfirm={() => remove.mutate(deleteId)} /> : null}
    {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
  </div>;
}
function BadgeStatus({ value }: { value: string }) { return <span className={`status-pill ${value.toLowerCase()}`}>{value}</span>; }
