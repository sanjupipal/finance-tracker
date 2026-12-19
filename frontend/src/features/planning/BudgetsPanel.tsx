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
  type ZeroBaseResponse,
} from '../../services/api/budgets';
import { loadReferenceData } from '../../services/api/settings';
import { ActionMenu } from '../../components/ui/ActionMenu';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog, Drawer } from '../../components/ui/Dialog';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/Feedback';
import { Field, Input, MoneyInput, Select } from '../../components/ui/Form';
import { Meter } from '../../components/ui/Meter';
import { MetricCard } from '../../components/ui/MetricCard';
import { ScopeChip } from '../../components/ui/PeriodSelector';
import { StatusPill } from '../../components/ui/StatusPill';
import { Toast } from '../../components/ui/Toast';
import { zodResolver } from '../../components/ui/zodResolver';
import { useToast } from '../../hooks';
import { formatAmount } from '../../lib/format/amount';
import { monthName } from '../../lib/format/date';
import { localDateISO } from '../../lib/format/localDate';
import { PermissionGuard } from '../../security/PermissionGuard';
import { useAuthorization } from '../../security/useAuthorization';
import type { BudgetResponse, Category } from '../../types/domain';
import { positiveAmount, sumMoney } from './money';

const budgetSchema = z.object({
  categoryId: z.string().min(1, 'Choose a category.'),
  budgetAmount: positiveAmount,
});
type BudgetForm = z.infer<typeof budgetSchema>;

function budgetStatus(percentage: number): string {
  if (percentage >= 100) return 'OVER_BUDGET';
  return percentage >= 80 ? 'NEAR_LIMIT' : 'ON_TRACK';
}

/** The server takes the larger of the configured household income and the income received. */
function planningIncomeContext(zb: ZeroBaseResponse): string {
  const received = formatAmount(zb.totalIncome);
  if (zb.configuredIncome === undefined) return `Received this month ${received}`;
  if (zb.configuredIncome === 0) return 'Received this month. No household income is configured.';
  if ((zb.planningIncome ?? zb.totalIncome) > zb.configuredIncome) {
    return `Received this month, which is more than the configured ${formatAmount(zb.configuredIncome)}`;
  }
  return `Configured household income · received this month ${received}`;
}

/** Goal contributions are set aside from the surplus alongside bills, but are not part of this figure. */
function goalContext(targets: number): string {
  return targets > 0 ? `Goals set aside a further ${formatAmount(targets)}` : 'No goal contributions set aside';
}

function BudgetDrawer({
  editing,
  categories,
  saving,
  onClose,
  onSave,
}: {
  editing: BudgetResponse | null;
  categories: Category[];
  saving: boolean;
  onClose: () => void;
  onSave: (values: BudgetForm) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<BudgetForm>({
    resolver: zodResolver(budgetSchema),
    defaultValues: { categoryId: editing?.categoryId ?? '', budgetAmount: editing ? String(editing.budgetAmount) : '' },
  });
  return (
    <Drawer title={editing ? `Edit budget · ${editing.categoryName}` : 'Add budget'} onClose={onClose}>
      <form className="stack-md" onSubmit={handleSubmit(onSave)} noValidate>
        {editing ? null : (
          <Field label="Category" required error={errors.categoryId?.message}>
            <Select {...register('categoryId')}>
              <option value="">Select category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Monthly limit" required error={errors.budgetAmount?.message}>
          <MoneyInput {...register('budgetAmount')} />
        </Field>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save budget
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

export function BudgetsPanel() {
  const queryClient = useQueryClient();
  const { toast, show, clear } = useToast();
  const { openAssistantWithPrompt } = useAssistant();
  const canManage = useAuthorization().can('budgets.manage');
  const [searchParams, setSearchParams] = useSearchParams();
  const currentMonth = localDateISO().slice(0, 7);
  const yearMonth = searchParams.get('month') || currentMonth;
  const [form, setForm] = useState<{ editing: BudgetResponse | null } | null>(null);
  const [deleting, setDeleting] = useState<BudgetResponse | null>(null);

  const budgetsQuery = useQuery({ queryKey: ['budgets', yearMonth], queryFn: () => getBudgets(yearMonth) });
  const settingsQuery = useQuery({ queryKey: ['reference-data'], queryFn: loadReferenceData });
  const zeroBaseQuery = useQuery({ queryKey: ['zerobase', yearMonth], queryFn: () => getZeroBaseBudget(yearMonth) });

  const [year, month] = yearMonth.split('-').map(Number);
  const monthLabel = `${monthName(month - 1)} ${year}`;

  const invalidateAll = async () => {
    await Promise.all(
      [['budgets', yearMonth], ['zerobase', yearMonth], ['dashboard'], ['insights']].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  };

  const saveMutation = useMutation({
    mutationFn: (data: BudgetForm) =>
      createOrUpdateBudget({ categoryId: data.categoryId, yearMonth, budgetAmount: Number(data.budgetAmount) }),
    onSuccess: async () => {
      setForm(null);
      await invalidateAll();
      show('Budget saved.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteBudget(id),
    onSuccess: async () => {
      setDeleting(null);
      await invalidateAll();
      show('Budget removed.');
    },
    onError: (e: Error) => {
      setDeleting(null);
      show(e.message, 'error');
    },
  });

  const copyMutation = useMutation({
    mutationFn: () => copyPreviousBudgets(yearMonth),
    onSuccess: async () => {
      await invalidateAll();
      show(`Copied the previous month's budgets into ${monthLabel}.`);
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
  const monthEnd = `${yearMonth}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
  const summary = {
    loading: zeroBaseQuery.isLoading,
    error: zeroBaseQuery.isError,
    onRetry: () => void zeroBaseQuery.refetch(),
  };

  return (
    <div className="planning stack-lg">
      <div className="page-toolbar">
        <Field label="Budget Period">
          <Input
            type="month"
            value={yearMonth}
            onChange={(e) => {
              const p = new URLSearchParams(searchParams);
              p.set('month', e.target.value || currentMonth);
              setSearchParams(p, { replace: true });
            }}
          />
        </Field>
        {canManage ? (
          <div className="inline-actions">
            <Button variant="secondary" loading={copyMutation.isPending} onClick={() => copyMutation.mutate()}>
              Copy previous month
            </Button>
            <Button onClick={() => setForm({ editing: null })}>Add budget</Button>
          </div>
        ) : null}
      </div>

      <div className="stat-grid">
        <MetricCard
          {...summary}
          label="Planning income"
          value={zb ? (zb.planningIncome ?? zb.totalIncome) : null}
          context={zb ? planningIncomeContext(zb) : undefined}
          scope="Household-wide"
        />
        <MetricCard
          {...summary}
          label="Category budgets"
          value={zb?.totalAllocated ?? sumMoney(budgets.map((b) => b.budgetAmount))}
          context={`Spent so far ${formatAmount(sumMoney(budgets.map((b) => b.actualSpent)))}`}
        />
        <MetricCard
          {...summary}
          label="Committed bills"
          value={zb ? (zb.committedBills ?? 0) : null}
          context={zb ? goalContext(zb.goalTargets ?? 0) : undefined}
          scope="Household-wide"
        />
        <MetricCard
          {...summary}
          label="Unallocated surplus"
          value={zb ? zb.unallocated : null}
          context={zb && zb.unallocated < 0 ? 'Over-allocated against planning income' : 'Available to assign'}
        />
      </div>

      <div className="stack-md">
        <div className="section-heading">
          <h2>Budgets for {monthLabel}</h2>
          <ScopeChip>Household-wide</ScopeChip>
        </div>
        {budgets.length === 0 ? (
          <Card>
            <EmptyState message={`No budgets set for ${monthLabel}. Add a budget or copy the previous month.`} />
          </Card>
        ) : (
          <div className="grid-2 tabular">
            {budgets.map((b) => (
              <Card key={b.id} className="stack-sm">
                <div className="plan-card-head">
                  <h3>{b.categoryName}</h3>
                  <StatusPill status={budgetStatus(b.percentage)} />
                  {canManage ? (
                    <ActionMenu
                      label={`Actions for ${b.categoryName} budget`}
                      items={[
                        { id: 'edit', label: 'Edit', onSelect: () => setForm({ editing: b }) },
                        { id: 'delete', label: 'Delete', tone: 'danger', onSelect: () => setDeleting(b) },
                      ]}
                    />
                  ) : null}
                </div>
                <Meter value={b.actualSpent} max={b.budgetAmount} percentage={b.percentage} label={`${b.categoryName} budget`} />
                <span className="cell-meta">
                  {Math.round(b.percentage)}% used
                  {b.remaining >= 0 ? ` · ${formatAmount(b.remaining)} left` : ''}
                </span>
                <div className="inline-actions">
                  <Link
                    to={`/transactions?category=${encodeURIComponent(b.categoryId)}&from=${yearMonth}-01&to=${monthEnd}`}
                    className="btn btn-secondary"
                  >
                    View transactions
                  </Link>
                  {b.percentage >= 80 ? (
                    <PermissionGuard permission="assistant.access">
                      <button
                        type="button"
                        className="btn btn-quiet"
                        onClick={() =>
                          openAssistantWithPrompt(
                            `Why did ${b.categoryName} reach ${b.percentage.toFixed(0)}% of its ${monthLabel} budget?`,
                            { yearMonth, categoryId: b.categoryId },
                          )
                        }
                      >
                        Ask why
                      </button>
                    </PermissionGuard>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {form ? (
        <BudgetDrawer
          editing={form.editing}
          categories={categories}
          saving={saveMutation.isPending}
          onClose={() => setForm(null)}
          onSave={(values) => saveMutation.mutate(values)}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          variant="danger"
          title={`Delete the ${deleting.categoryName} budget, ${formatAmount(deleting.budgetAmount)}?`}
          description="Removes this month's limit for the category. Transactions are kept."
          confirmLabel="Delete budget"
          pending={deleteMutation.isPending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => deleteMutation.mutate(deleting.id)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
