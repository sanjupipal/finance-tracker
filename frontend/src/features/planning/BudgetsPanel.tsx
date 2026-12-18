import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAssistant } from '../../context/AssistantContext';
import {
  copyPreviousBudgets,
  createOrUpdateBudget,
  deleteBudget,
  getBudgets,
  getZeroBaseBudget,
} from '../../services/api/budgets';
import { loadReferenceData } from '../../services/api/settings';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FinancialSummaryCard,
  LoadingState,
  StatusPill,
  Toast,
} from '../../components/common/ui';
import { FormField, Input, Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import { formatINR } from '../../utils/format';
import { PermissionGuard } from '../../security/PermissionGuard';

const schema = z.object({
  categoryId: z.string().min(1, 'Category is required'),
  budgetAmount: z.string().min(1, 'Amount is required').refine((v) => Number(v) > 0, 'Enter a positive amount'),
});
type FormData = z.infer<typeof schema>;

export function BudgetsPanel() {
  const queryClient = useQueryClient();
  const { toast, show, clear } = useToast();
  const { openAssistantWithPrompt } = useAssistant();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentMonth = new Date().toISOString().slice(0, 7);
  const yearMonth = searchParams.get('month') || currentMonth;
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const budgetsQuery = useQuery({ queryKey: ['budgets', yearMonth], queryFn: () => getBudgets(yearMonth) });
  const settingsQuery = useQuery({ queryKey: ['reference-data'], queryFn: loadReferenceData });
  const zeroBaseQuery = useQuery({ queryKey: ['zerobase', yearMonth], queryFn: () => getZeroBaseBudget(yearMonth) });

  const form = useForm<FormData>();

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['budgets', yearMonth] }),
      queryClient.invalidateQueries({ queryKey: ['zerobase', yearMonth] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['insights'] }),
    ]);
  };

  const saveMutation = useMutation({
    mutationFn: (data: FormData) =>
      createOrUpdateBudget({
        categoryId: data.categoryId,
        yearMonth,
        budgetAmount: Number(data.budgetAmount),
      }),
    onSuccess: async () => {
      await invalidateAll();
      form.reset({ categoryId: '', budgetAmount: '' });
      show('Budget envelope saved.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteBudget(id),
    onSuccess: async () => {
      setDeleteId(null);
      await invalidateAll();
      show('Budget removed.');
    },
    onError: (e: Error) => {
      setDeleteId(null);
      show(e.message, 'error');
    },
  });

  const copyMutation = useMutation({
    mutationFn: () => copyPreviousBudgets(yearMonth),
    onSuccess: async () => {
      await invalidateAll();
      show(`Copied previous month budgets into ${yearMonth}.`);
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  if (budgetsQuery.isLoading || settingsQuery.isLoading) return <LoadingState label="Loading budgets..." />;
  if (budgetsQuery.isError || !budgetsQuery.data || settingsQuery.isError || !settingsQuery.data) {
    return (
      <ErrorState
        message="Unable to load budget data."
        onRetry={() => { void budgetsQuery.refetch(); void settingsQuery.refetch(); }}
      />
    );
  }

  const categories = settingsQuery.data.categories || [];
  const budgets = budgetsQuery.data;
  const zb = zeroBaseQuery.data;
  const totalBudgeted = budgets.reduce((acc, b) => acc + b.budgetAmount, 0);
  const totalSpent = budgets.reduce((acc, b) => acc + b.actualSpent, 0);
  const planningIncome = zb?.planningIncome ?? zb?.totalIncome ?? 0;
  const unallocated = zb?.unallocated ?? 0;
  const monthStart = `${yearMonth}-01`;
  const [y, m] = yearMonth.split('-').map(Number);
  const monthEnd = `${yearMonth}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;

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
      <Card>
        <div className="flex-between">
          <div>
            <strong>Budget Period</strong>
            <div className="muted">Zero-base allocation connects income, bills, goals, and category limits.</div>
          </div>
          <div className="inline-actions">
            <Input
              type="month"
              value={yearMonth}
              aria-label="Budget month"
              onChange={(e) => {
                const p = new URLSearchParams(searchParams);
                p.set('month', e.target.value || currentMonth);
                setSearchParams(p, { replace: true });
              }}
            />
            <PermissionGuard permission="budgets.manage">
              <Button variant="ghost" onClick={() => copyMutation.mutate()} disabled={copyMutation.isPending}>
                {copyMutation.isPending ? 'Copying...' : 'Copy Previous Month'}
              </Button>
            </PermissionGuard>
          </div>
        </div>
      </Card>

      <div className="stat-grid">
        <FinancialSummaryCard
          eyebrow="Planning Income"
          value={formatINR(planningIncome)}
          subtitle={`Realized MTD: ${formatINR(zb?.totalIncome ?? 0)}`}
          tone="positive"
        />
        <FinancialSummaryCard
          eyebrow="Category Budgets"
          value={formatINR(totalBudgeted)}
          subtitle={`Spent so far: ${formatINR(totalSpent)}`}
        />
        <FinancialSummaryCard
          eyebrow="Bills + Goal Targets"
          value={formatINR((zb?.committedBills ?? 0) + (zb?.goalTargets ?? 0))}
          subtitle={`Bills ${formatINR(zb?.committedBills ?? 0)} · Goals ${formatINR(zb?.goalTargets ?? 0)}`}
        />
        <FinancialSummaryCard
          eyebrow="Unallocated Surplus"
          value={formatINR(unallocated)}
          tone={unallocated < 0 ? 'danger' : 'positive'}
          subtitle={unallocated < 0 ? 'Over-allocated vs planning income' : 'Available to assign'}
        />
      </div>

      <PermissionGuard permission="budgets.manage">
      <Card>
        <h2 className="card-title">Set or Update Category Budget</h2>
        <form className="form-grid" onSubmit={form.handleSubmit(onSubmit)}>
          <FormField label="Category" error={form.formState.errors.categoryId?.message}>
            <Select {...form.register('categoryId')} aria-label="Category">
              <option value="">Select Category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.groupType || 'General'})
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Monthly Limit (₹)" error={form.formState.errors.budgetAmount?.message}>
            <Input type="number" step="0.01" placeholder="e.g. 12000" {...form.register('budgetAmount')} />
          </FormField>
          <div style={{ alignSelf: 'end' }}>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save Budget'}
            </Button>
          </div>
        </form>
      </Card>
      </PermissionGuard>

      <div className="stack-md">
        <div className="section-heading">
          <h2>Category Envelopes ({yearMonth})</h2>
          <span>{budgets.length} envelope(s)</span>
        </div>
        {budgets.length === 0 ? (
          <Card>
            <EmptyState message={`No budgets set for ${yearMonth}. Add a category limit above or copy from last month.`} />
          </Card>
        ) : (
          <div className="grid-2 tabular">
            {budgets.map((b) => {
              const isOver = b.percentage > 100;
              const isWarn = b.percentage >= 80 && !isOver;
              const barColor = isOver ? '#dc2626' : isWarn ? '#d97706' : '#059669';
              return (
                <Card key={b.id}>
                  <div className="flex-between">
                    <strong>{b.categoryName}</strong>
                    <div className="inline-actions">
                      {isOver ? (
                        <StatusPill status="danger" label="Over Budget" />
                      ) : isWarn ? (
                        <StatusPill status="warning" label="80%+ Alert" />
                      ) : (
                        <StatusPill status="completed" label="On Track" />
                      )}
                      <PermissionGuard permission="budgets.manage">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            form.setValue('categoryId', b.categoryId);
                            form.setValue('budgetAmount', String(b.budgetAmount));
                          }}
                        >
                          Edit
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => setDeleteId(b.id)}>
                          Delete
                        </Button>
                      </PermissionGuard>
                    </div>
                  </div>
                  <div className="muted" style={{ marginTop: '8px' }}>
                    Spent: <strong>{formatINR(b.actualSpent)}</strong> of {formatINR(b.budgetAmount)}
                  </div>
                  <div className="progress big">
                    <div style={{ width: `${Math.min(100, b.percentage)}%`, background: barColor }} />
                  </div>
                  <div className="flex-between" style={{ marginTop: '8px', fontSize: '12.5px' }}>
                    <span>{b.percentage.toFixed(1)}% used</span>
                    <span className={b.remaining < 0 ? 'text-negative strong' : 'muted'}>
                      {b.remaining < 0 ? `Over by ${formatINR(Math.abs(b.remaining))}` : `${formatINR(b.remaining)} left`}
                    </span>
                  </div>
                  <div className="inline-actions" style={{ marginTop: '10px' }}>
                    <Link
                      to={`/transactions?category=${encodeURIComponent(b.categoryId)}&from=${monthStart}&to=${monthEnd}`}
                      className="cite-pill"
                    >
                      View Transactions →
                    </Link>
                    {(isWarn || isOver) ? (
                      <PermissionGuard permission="assistant.access">
                        <button
                          type="button"
                          className="cite-pill"
                          onClick={() =>
                            openAssistantWithPrompt(
                              `Why did ${b.categoryName} reach ${b.percentage.toFixed(0)}% of its ${yearMonth} budget?`,
                              { yearMonth, categoryId: b.categoryId },
                            )
                          }
                        >
                          Ask AI why
                        </button>
                      </PermissionGuard>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {deleteId ? (
        <ConfirmDialog
          title="Delete category budget?"
          description="This removes the monthly limit for this category. Underlying transactions remain unaffected."
          confirmLabel="Delete Budget"
          onCancel={() => setDeleteId(null)}
          onConfirm={() => deleteMutation.mutate(deleteId)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
