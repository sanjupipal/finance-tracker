import { useState, type CSSProperties, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { contributeGoal, createGoal, deleteGoal, listGoals, updateGoal } from '../../services/api/goals';
import { ActionMenu } from '../../components/ui/ActionMenu';
import { Amount } from '../../components/ui/Amount';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DateText } from '../../components/ui/DateText';
import { ConfirmDialog, Drawer } from '../../components/ui/Dialog';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/Feedback';
import { Field, Input, MoneyInput } from '../../components/ui/Form';
import { ScopeChip } from '../../components/ui/PeriodSelector';
import { StatusPill } from '../../components/ui/StatusPill';
import { Toast } from '../../components/ui/Toast';
import { zodResolver } from '../../components/ui/zodResolver';
import { useToast } from '../../hooks';
import { formatAmount } from '../../lib/format/amount';
import { useAuthorization } from '../../security/useAuthorization';
import type { GoalSummary } from '../../types/domain';
import { optionalAmount, positiveAmount } from './money';

const goalSchema = z.object({
  name: z.string().trim().min(1, 'Enter a goal name.'),
  targetAmount: positiveAmount,
  monthlyContribution: optionalAmount,
  targetDate: z.string(),
});
type GoalForm = z.infer<typeof goalSchema>;

function GoalDrawer({
  editing,
  saving,
  onClose,
  onSave,
}: {
  editing: GoalSummary | null;
  saving: boolean;
  onClose: () => void;
  onSave: (values: GoalForm) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<GoalForm>({
    resolver: zodResolver(goalSchema),
    defaultValues: {
      name: editing?.name ?? '',
      targetAmount: editing ? String(editing.targetAmount) : '',
      monthlyContribution: editing?.monthlyContribution ? String(editing.monthlyContribution) : '',
      targetDate: editing?.targetDate ?? '',
    },
  });
  return (
    <Drawer title={editing ? `Edit goal: ${editing.name}` : 'Create Savings Goal'} onClose={onClose}>
      <form className="stack-md" onSubmit={handleSubmit(onSave)} noValidate>
        <Field label="Goal name" required error={errors.name?.message}>
          <Input {...register('name')} />
        </Field>
        <Field label="Target amount" required error={errors.targetAmount?.message}>
          <MoneyInput {...register('targetAmount')} />
        </Field>
        <Field label="Monthly target" hint="Optional" error={errors.monthlyContribution?.message}>
          <MoneyInput {...register('monthlyContribution')} />
        </Field>
        <Field label="Target date" hint="Optional">
          <Input type="date" {...register('targetDate')} />
        </Field>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {editing ? 'Update goal' : 'Add goal'}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

function ContributeForm({
  goal,
  pending,
  onContribute,
}: {
  goal: GoalSummary;
  pending: boolean;
  onContribute: (amount: string, onSaved: () => void) => void;
}) {
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = positiveAmount.safeParse(amount);
    setError(parsed.success ? '' : 'Enter a contribution greater than 0.');
    if (parsed.success) onContribute(amount, () => setAmount(''));
  };
  return (
    <form className="plan-contribute" onSubmit={submit} noValidate>
      <Field label={`Contribution for ${goal.name}`} error={error || undefined}>
        <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Button type="submit" variant="secondary" loading={pending}>
        Contribute
      </Button>
    </form>
  );
}

export function GoalsPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const canManage = useAuthorization().can('goals.manage');
  const [form, setForm] = useState<{ editing: GoalSummary | null } | null>(null);
  const [deleting, setDeleting] = useState<GoalSummary | null>(null);

  const query = useQuery({ queryKey: ['goals'], queryFn: listGoals });

  const invalidateAll = async () => {
    await Promise.all(
      ['goals', 'dashboard', 'zerobase'].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
  };

  const saveMut = useMutation({
    mutationFn: (data: GoalForm) => {
      const payload = {
        name: data.name,
        targetAmount: Number(data.targetAmount),
        monthlyContribution: data.monthlyContribution ? Number(data.monthlyContribution) : undefined,
        targetDate: data.targetDate || undefined,
      };
      return form?.editing ? updateGoal(form.editing.id, payload) : createGoal(payload);
    },
    onSuccess: async () => {
      const edited = Boolean(form?.editing);
      setForm(null);
      await invalidateAll();
      show(edited ? 'Goal updated.' : 'Goal created.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const addMut = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: string }) => contributeGoal(id, Number(amount)),
    onSuccess: async () => {
      await invalidateAll();
      show('Contribution added.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteGoal(id),
    onSuccess: async () => {
      setDeleting(null);
      await invalidateAll();
      show('Goal deleted.');
    },
    onError: (e: Error) => {
      setDeleting(null);
      show(e.message, 'error');
    },
  });

  if (query.isLoading) return <LoadingState label="Loading savings goals..." />;
  if (query.isError || !query.data) {
    return <ErrorState message="Unable to load goals." onRetry={() => query.refetch()} />;
  }

  return (
    <div className="planning stack-lg">
      <div className="page-toolbar">
        <ScopeChip>Household-wide</ScopeChip>
        {canManage ? <Button onClick={() => setForm({ editing: null })}>Create Savings Goal</Button> : null}
      </div>

      {query.data.length === 0 ? (
        <Card>
          <EmptyState message="No savings goals yet. A goal tracks your progress towards a target amount." />
        </Card>
      ) : (
        <div className="grid-2 tabular">
          {query.data.map((goal) => {
            const progress = goal.targetAmount ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100) : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const monthsLeft =
              goal.monthlyContribution > 0 && remaining > 0 ? Math.ceil(remaining / goal.monthlyContribution) : null;
            return (
              <Card key={goal.id} className="stack-sm">
                <div className="plan-card-head">
                  <h2>{goal.name}</h2>
                  <StatusPill status={goal.status} />
                  {canManage ? (
                    <ActionMenu
                      label={`Actions for ${goal.name}`}
                      items={[
                        { id: 'edit', label: 'Edit', onSelect: () => setForm({ editing: goal }) },
                        { id: 'delete', label: 'Delete', tone: 'danger', onSelect: () => setDeleting(goal) },
                      ]}
                    />
                  ) : null}
                </div>
                <span className="cell-meta">
                  <Amount value={goal.currentAmount} /> of <Amount value={goal.targetAmount} />
                  {goal.monthlyContribution > 0 ? ` · ${formatAmount(goal.monthlyContribution)} a month` : ''}
                  {goal.targetDate ? (
                    <>
                      {' · Target '}
                      <DateText value={goal.targetDate} />
                    </>
                  ) : null}
                </span>
                <div
                  className="plan-progress"
                  role="progressbar"
                  aria-label={`${goal.name} progress`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress)}
                >
                  <span style={{ '--pct': `${progress}%` } as CSSProperties} />
                </div>
                <span className="cell-meta">
                  {Math.round(progress)}% funded ·{' '}
                  {remaining === 0
                    ? 'Goal reached'
                    : `${formatAmount(remaining)} remaining${monthsLeft ? `, about ${monthsLeft} months` : ''}`}
                </span>
                {canManage ? (
                  <ContributeForm
                    goal={goal}
                    pending={addMut.isPending && addMut.variables?.id === goal.id}
                    onContribute={(amount, onSaved) => addMut.mutate({ id: goal.id, amount }, { onSuccess: onSaved })}
                  />
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      {form ? (
        <GoalDrawer
          editing={form.editing}
          saving={saveMut.isPending}
          onClose={() => setForm(null)}
          onSave={(values) => saveMut.mutate(values)}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          variant="danger"
          title={`Delete the goal ${deleting.name}, ${formatAmount(deleting.targetAmount)}?`}
          description="Permanently deletes this goal and its progress."
          confirmLabel="Delete goal"
          pending={deleteMut.isPending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => deleteMut.mutate(deleting.id)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
