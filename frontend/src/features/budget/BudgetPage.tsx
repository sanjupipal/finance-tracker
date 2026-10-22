import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { createOrUpdateBudget, deleteBudget, getBudgets, getZeroBaseBudget } from '../../services/api/budgets';
import { loadSettings } from '../../services/api/settings';
import { Button, Card, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { FieldError, Input, Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';

const schema = z.object({
  categoryId: z.string().min(1, 'Category is required'),
  budgetAmount: z.string().min(1, 'Amount is required').refine((v) => Number(v) > 0, 'Enter a positive amount'),
});
type FormData = z.infer<typeof schema>;

export function BudgetPage() {
  const queryClient = useQueryClient();
  const { toast, show, clear } = useToast();
  const [yearMonth, setYearMonth] = useState<string>('2026-09');

  const budgetsQuery = useQuery({
    queryKey: ['budgets', yearMonth],
    queryFn: () => getBudgets(yearMonth),
  });

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: loadSettings,
  });

  const zeroBaseQuery = useQuery({
    queryKey: ['zerobase', yearMonth],
    queryFn: () => getZeroBaseBudget(yearMonth),
  });

  const form = useForm<FormData>();

  const saveMutation = useMutation({
    mutationFn: (data: FormData) =>
      createOrUpdateBudget({
        categoryId: data.categoryId,
        yearMonth,
        budgetAmount: Number(data.budgetAmount),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['budgets', yearMonth] });
      form.reset({ categoryId: '', budgetAmount: '' });
      show('Budget saved successfully.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteBudget(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['budgets', yearMonth] });
      show('Budget removed.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  if (budgetsQuery.isLoading || settingsQuery.isLoading) return <LoadingState />;
  if (budgetsQuery.isError || !budgetsQuery.data || settingsQuery.isError || !settingsQuery.data) {
    return <ErrorState message="Unable to load budget data." onRetry={() => { budgetsQuery.refetch(); settingsQuery.refetch(); }} />;
  }

  const categories = settingsQuery.data.categories || [];
  const budgets = budgetsQuery.data;

  const totalBudgeted = budgets.reduce((acc, b) => acc + b.budgetAmount, 0);
  const totalSpent = budgets.reduce((acc, b) => acc + b.actualSpent, 0);

  const onSubmit = (values: FormData) => {
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      show(parsed.error.issues[0]?.message || 'Check form.', 'error');
      return;
    }
    saveMutation.mutate(parsed.data);
  };

  return (
    <div className="stack-lg">
      <div className="flex-between">
        <PageTitle title="Monthly Budget" />
        <div className="inline-form">
          <label className="text-sm font-medium">Month:</label>
          <Input
            type="month"
            value={yearMonth}
            onChange={(e) => setYearMonth(e.target.value || '2026-09')}
          />
        </div>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <Card>
          <div className="muted">Total Income</div>
          <div className="text-2xl font-bold">₹{(zeroBaseQuery.data?.totalIncome ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
        </Card>
        <Card>
          <div className="muted">Total Allocated</div>
          <div className="text-2xl font-bold">₹{totalBudgeted.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
        </Card>
        <Card>
          <div className="muted">Total Spent</div>
          <div className="text-2xl font-bold">₹{totalSpent.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
        </Card>
        <Card>
          <div className="muted">Unallocated Surplus</div>
          <div className={`text-2xl font-bold ${(zeroBaseQuery.data?.unallocated ?? 0) < 0 ? 'text-red-600' : 'text-green-600'}`}>
            ₹{(zeroBaseQuery.data?.unallocated ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </Card>
      </div>

      <Card>
        <h3 className="section-title">Set Category Budget</h3>
        <form className="form-grid" onSubmit={form.handleSubmit(onSubmit)}>
          <div>
            <Select {...form.register('categoryId')} aria-label="Category">
              <option value="">Select Category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.groupType || 'General'})
                </option>
              ))}
            </Select>
            <FieldError message={form.formState.errors.categoryId?.message} />
          </div>
          <div>
            <Input type="number" step="0.01" placeholder="Monthly Limit (₹)" {...form.register('budgetAmount')} />
            <FieldError message={form.formState.errors.budgetAmount?.message} />
          </div>
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving...' : 'Save Budget'}
          </Button>
        </form>
      </Card>

      <div className="stack-md">
        <h3 className="section-title">Category Envelopes for {yearMonth}</h3>
        {budgets.length === 0 ? (
          <Card>
            <div className="empty-state">No budgets set for {yearMonth}. Add one above.</div>
          </Card>
        ) : (
          <div className="grid-2">
            {budgets.map((b) => {
              const isOver = b.percentage > 100;
              const isWarn = b.percentage >= 80 && !isOver;
              const barColor = isOver ? '#ef4444' : isWarn ? '#eab308' : '#22c55e';
              return (
                <Card key={b.id}>
                  <div className="flex-between">
                    <strong>{b.categoryName}</strong>
                    <button
                      className="text-red-500 text-sm hover:underline"
                      onClick={() => deleteMutation.mutate(b.id)}
                      disabled={deleteMutation.isPending}
                    >
                      Delete
                    </button>
                  </div>
                  <div className="muted mt-2">
                    Spent: ₹{b.actualSpent.toLocaleString('en-IN', { minimumFractionDigits: 2 })} / ₹{b.budgetAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="progress mt-2" style={{ background: '#e2e8f0', height: '10px', borderRadius: '5px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, b.percentage)}%`, background: barColor, height: '100%' }} />
                  </div>
                  <div className="flex-between text-sm mt-2">
                    <span>{b.percentage.toFixed(1)}% used</span>
                    <span className={b.remaining < 0 ? 'text-red-600 font-bold' : 'muted'}>
                      {b.remaining < 0 ? `Over by ₹${Math.abs(b.remaining).toLocaleString('en-IN')}` : `₹{b.remaining.toLocaleString('en-IN')} left`}
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
