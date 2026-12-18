import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { contributeGoal, createGoal, deleteGoal, listGoals, updateGoal } from '../../services/api/goals';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  Toast,
} from '../../components/common/ui';
import { FormField, Input } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import { formatINR } from '../../utils/format';
import { PermissionGuard } from '../../security/PermissionGuard';
import type { GoalSummary } from '../../types/domain';

const createSchema = z.object({
  name: z.string().min(1, 'Goal name is required'),
  targetAmount: z.string().min(1, 'Target is required').refine((v) => Number(v) > 0, 'Enter a positive target'),
  monthlyContribution: z.string().optional(),
  targetDate: z.string().optional(),
});
type CreateData = z.infer<typeof createSchema>;

export function GoalsPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const [contribution, setContribution] = useState<Record<string, string>>({});
  const [editingGoal, setEditingGoal] = useState<GoalSummary | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const query = useQuery({ queryKey: ['goals'], queryFn: listGoals });
  const form = useForm<CreateData>({
    defaultValues: { name: '', targetAmount: '', monthlyContribution: '', targetDate: '' },
  });

  const invalidateAll = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['goals'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
      client.invalidateQueries({ queryKey: ['zerobase'] }),
    ]);
  };

  const saveMut = useMutation({
    mutationFn: (data: CreateData) => {
      const payload = {
        name: data.name,
        targetAmount: Number(data.targetAmount),
        monthlyContribution: data.monthlyContribution ? Number(data.monthlyContribution) : undefined,
        targetDate: data.targetDate || undefined,
      };
      return editingGoal ? updateGoal(editingGoal.id, payload) : createGoal(payload);
    },
    onSuccess: async () => {
      await invalidateAll();
      setEditingGoal(null);
      form.reset({ name: '', targetAmount: '', monthlyContribution: '', targetDate: '' });
      show(editingGoal ? 'Goal updated.' : 'Goal created.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const addMut = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: string }) => contributeGoal(id, Number(amount)),
    onSuccess: async () => {
      await invalidateAll();
      show('Goal contribution added.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteGoal(id),
    onSuccess: async () => {
      setDeleteId(null);
      await invalidateAll();
      show('Goal deleted.');
    },
    onError: (e: Error) => {
      setDeleteId(null);
      show(e.message, 'error');
    },
  });

  if (query.isLoading) return <LoadingState label="Loading savings goals..." />;
  if (query.isError || !query.data) {
    return <ErrorState message="Unable to load goals." onRetry={() => query.refetch()} />;
  }

  const submit = (values: CreateData) => {
    const parsed = createSchema.safeParse(values);
    if (!parsed.success) {
      show(parsed.error.issues[0]?.message || 'Check the form.', 'error');
      return;
    }
    saveMut.mutate(parsed.data);
  };

  const startEdit = (g: GoalSummary) => {
    setEditingGoal(g);
    form.reset({
      name: g.name,
      targetAmount: String(g.targetAmount),
      monthlyContribution: g.monthlyContribution ? String(g.monthlyContribution) : '',
      targetDate: g.targetDate || '',
    });
  };

  return (
    <div className="stack-lg">
      <PermissionGuard permission="goals.manage">
      <Card>
        <div className="section-heading">
          <h2>{editingGoal ? `Edit Goal: ${editingGoal.name}` : 'Create Savings Goal'}</h2>
          {editingGoal ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditingGoal(null);
                form.reset({ name: '', targetAmount: '', monthlyContribution: '', targetDate: '' });
              }}
            >
              Cancel Edit
            </Button>
          ) : null}
        </div>
        <form className="form-grid" onSubmit={form.handleSubmit(submit)}>
          <FormField label="Goal Name" error={form.formState.errors.name?.message}>
            <Input placeholder="e.g. Emergency Fund" {...form.register('name')} />
          </FormField>
          <FormField label="Target Amount (₹)" error={form.formState.errors.targetAmount?.message}>
            <Input type="number" step="0.01" placeholder="500000" {...form.register('targetAmount')} />
          </FormField>
          <FormField label="Monthly Target (₹)" error={form.formState.errors.monthlyContribution?.message}>
            <Input type="number" step="0.01" placeholder="Optional" {...form.register('monthlyContribution')} />
          </FormField>
          <FormField label="Target Date">
            <Input type="date" {...form.register('targetDate')} />
          </FormField>
          <div>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : editingGoal ? 'Update Goal' : 'Add Goal'}
            </Button>
          </div>
        </form>
      </Card>
      </PermissionGuard>

      {query.data.length === 0 ? (
        <Card>
          <EmptyState message="No savings goals created yet. Add a target above to track your progress." />
        </Card>
      ) : (
        <div className="grid-2 tabular">
          {query.data.map((goal) => {
            const progress = goal.targetAmount ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100) : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const monthsLeft =
              goal.monthlyContribution > 0 && remaining > 0
                ? Math.ceil(remaining / goal.monthlyContribution)
                : null;
            return (
              <Card key={goal.id}>
                <div className="flex-between">
                  <strong style={{ fontSize: '16px' }}>{goal.name}</strong>
                  <div className="inline-actions">
                    <StatusPill status={goal.status} />
                    <PermissionGuard permission="goals.manage">
                      <Button variant="ghost" size="sm" onClick={() => startEdit(goal)}>Edit</Button>
                      <Button variant="danger" size="sm" onClick={() => setDeleteId(goal.id)}>Delete</Button>
                    </PermissionGuard>
                  </div>
                </div>
                <div className="muted" style={{ marginTop: '6px' }}>
                  <strong>{formatINR(goal.currentAmount)}</strong> of {formatINR(goal.targetAmount)}
                  {goal.monthlyContribution > 0 ? ` · ${formatINR(goal.monthlyContribution)}/mo` : ''}
                  {goal.targetDate ? ` · Target ${goal.targetDate}` : ''}
                </div>
                <div className="progress big">
                  <div style={{ width: `${progress}%` }} />
                </div>
                <div className="flex-between" style={{ marginTop: '8px', fontSize: '12px' }}>
                  <span>{progress.toFixed(0)}% funded</span>
                  <span className="muted">
                    {remaining === 0
                      ? 'Goal reached!'
                      : monthsLeft
                        ? `~${monthsLeft} mo left (${formatINR(remaining)} remaining)`
                        : `${formatINR(remaining)} remaining`}
                  </span>
                </div>
                <PermissionGuard permission="goals.manage">
                  <div className="inline-form">
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="Add contribution (₹)"
                      aria-label={`Contribution for ${goal.name}`}
                      value={contribution[goal.id] || ''}
                      onChange={(e) => setContribution((c) => ({ ...c, [goal.id]: e.target.value }))}
                    />
                    <Button
                      onClick={() => {
                        const amount = contribution[goal.id] || '';
                        if (Number(amount) <= 0) {
                          show('Enter a contribution greater than 0.', 'error');
                          return;
                        }
                        addMut.mutate({ id: goal.id, amount });
                        setContribution((c) => ({ ...c, [goal.id]: '' }));
                      }}
                      disabled={addMut.isPending}
                    >
                      Contribute
                    </Button>
                  </div>
                </PermissionGuard>
              </Card>
            );
          })}
        </div>
      )}

      {deleteId ? (
        <ConfirmDialog
          title="Delete savings goal?"
          description="This permanently deletes this goal target."
          confirmLabel="Delete Goal"
          onCancel={() => setDeleteId(null)}
          onConfirm={() => deleteMut.mutate(deleteId)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
