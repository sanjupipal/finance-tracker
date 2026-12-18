import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  createCreditCard,
  deleteCreditCard,
  getCreditCards,
  recommendCreditCard,
  updateCreditCard,
  type CreditCard,
} from '../../services/api/creditCards';
import { getSafeToSpend } from '../../services/api/dashboard';
import { loadReferenceData } from '../../services/api/settings';
import { invalidateLedgerWrites } from '../../services/queryKeys';
import { Amount } from '../../components/ui/Amount';
import { Button, IconButton } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { ConfirmDialog, Drawer } from '../../components/ui/Dialog';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/Feedback';
import { Field, Input, MoneyInput, Select } from '../../components/ui/Form';
import { FinancialSummaryCard, MetricCard } from '../../components/ui/MetricCard';
import { StatusPill, labelFor } from '../../components/ui/StatusPill';
import { Toast } from '../../components/ui/Toast';
import { zodResolver } from '../../components/ui/zodResolver';
import { useToast } from '../../hooks';
import { formatAmount } from '../../lib/format/amount';
import { useAuthorization } from '../../security/useAuthorization';
import type { Account, Person } from '../../types/domain';
import { CardPaymentDialog } from './CardPaymentDialog';
import { optionalAmount, positiveAmount, sumMoney } from '../planning/money';

const REWARD_CATEGORIES: Record<string, string> = {
  DINING: 'Dining & restaurants',
  GROCERIES: 'Groceries & supermarket',
  SHOPPING: 'Online & retail shopping',
  TRAVEL: 'Travel & hotels',
  FUEL: 'Fuel & transit',
  UTILITIES: 'Utilities & bills',
  DEFAULT: 'Other / general',
};
const NETWORKS: Record<string, string> = { VISA: 'Visa', MASTERCARD: 'Mastercard', RUPAY: 'RuPay', AMEX: 'Amex' };

interface RewardRow {
  category: string;
  ratePct: string;
}

const NEW_CARD_REWARDS: RewardRow[] = [
  { category: 'DINING', ratePct: '5' },
  { category: 'GROCERIES', ratePct: '3' },
  { category: 'DEFAULT', ratePct: '1' },
];

function parseRewardRows(raw?: string): RewardRow[] {
  const fallback = [{ category: 'DEFAULT', ratePct: '1' }];
  if (!raw) return NEW_CARD_REWARDS;
  try {
    const entries = Object.entries(JSON.parse(raw) as Record<string, number>).map(([category, r]) => ({
      category,
      ratePct: String(Number((r * 100).toFixed(2))),
    }));
    return entries.length ? entries : fallback;
  } catch {
    return fallback;
  }
}

function serializeRewardRows(rows: RewardRow[]): string {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const key = r.category.trim().toUpperCase();
    const pct = Number(r.ratePct);
    if (key && Number.isFinite(pct) && pct >= 0) out[key] = Number((pct / 100).toFixed(4));
  }
  return JSON.stringify(out);
}

const cardSchema = z.object({
  cardName: z.string().trim().min(1, 'Enter the card name.'),
  bankName: z.string().trim().min(1, 'Enter the bank name.'),
  holderName: z.string(),
  cardNetwork: z.string(),
  last4: z.string().trim().regex(/^\d{4}$/, 'Enter the last 4 digits.'),
  expiryDate: z.string(),
  annualFee: optionalAmount,
  dueDay: z.string().refine((v) => v === '' || (/^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 31), 'Enter a day from 1 to 31.'),
  statementBalance: optionalAmount,
  minDue: optionalAmount,
  creditLimit: optionalAmount,
  accountId: z.string(),
  rewards: z.array(
    z.object({
      category: z.string(),
      ratePct: z.string().refine((v) => v === '' || (Number(v) >= 0 && Number(v) <= 100), 'Enter 0 to 100.'),
    }),
  ),
});
type CardForm = z.infer<typeof cardSchema>;

const text = (value: number | null | undefined, fallback = '') => (value != null ? String(value) : fallback);

function CardDrawer({
  editing,
  persons,
  accounts,
  saving,
  onClose,
  onSave,
}: {
  editing: CreditCard | null;
  persons: Person[];
  accounts: Account[];
  saving: boolean;
  onClose: () => void;
  onSave: (values: CardForm) => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CardForm>({
    resolver: zodResolver(cardSchema),
    defaultValues: {
      cardName: editing?.cardName ?? '',
      bankName: editing?.bankName ?? '',
      holderName: editing?.holderName ?? persons[0]?.id ?? 'Household',
      cardNetwork: editing?.cardNetwork ?? 'VISA',
      last4: editing?.last4 ?? '',
      expiryDate: editing?.expiryDate ?? '',
      annualFee: text(editing?.annualFee, '0'),
      dueDay: editing ? text(editing.dueDay) : '5',
      statementBalance: text(editing?.statementBalance, '0'),
      minDue: text(editing?.minDue, '0'),
      creditLimit: text(editing?.creditLimit),
      accountId: editing?.accountId ?? '',
      rewards: editing ? parseRewardRows(editing.rewardRules) : NEW_CARD_REWARDS,
    },
  });
  const rewards = useFieldArray({ control, name: 'rewards' });
  return (
    <Drawer title={editing ? `Edit card: ${editing.cardName}` : 'Add Credit Card'} onClose={onClose}>
      <form className="stack-md" onSubmit={handleSubmit(onSave)} noValidate>
        <Field label="Card name" required error={errors.cardName?.message}>
          <Input {...register('cardName')} />
        </Field>
        <Field label="Bank name" required error={errors.bankName?.message}>
          <Input {...register('bankName')} />
        </Field>
        <Field label="Cardholder">
          <Select {...register('holderName')}>
            {persons.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="Household">Household shared</option>
          </Select>
        </Field>
        <Field label="Network">
          <Select {...register('cardNetwork')}>
            {Object.entries(NETWORKS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Last 4 digits" required error={errors.last4?.message}>
          <Input maxLength={4} inputMode="numeric" {...register('last4')} />
        </Field>
        <Field label="Expiry (MM/YY)" hint="Optional">
          <Input {...register('expiryDate')} />
        </Field>
        <Field label="Linked account">
          <Select {...register('accountId')}>
            <option value="">None</option>
            {accounts
              .filter((a) => a.accountType === 'CREDIT_CARD')
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Credit limit" hint="Optional" error={errors.creditLimit?.message}>
          <MoneyInput {...register('creditLimit')} />
        </Field>
        <Field label="Statement balance" error={errors.statementBalance?.message}>
          <MoneyInput {...register('statementBalance')} />
        </Field>
        <Field label="Minimum due" error={errors.minDue?.message}>
          <MoneyInput {...register('minDue')} />
        </Field>
        <Field label="Due day of month (1-31)" error={errors.dueDay?.message}>
          <Input type="number" min={1} max={31} {...register('dueDay')} />
        </Field>
        <Field label="Annual fee" error={errors.annualFee?.message}>
          <MoneyInput {...register('annualFee')} />
        </Field>

        <fieldset className="wealth-rewards">
          <legend className="field-label">Reward rates (%)</legend>
          {rewards.fields.map((row, index) => (
            <div key={row.id} className="wealth-reward-row">
              <Select aria-label={`Reward category ${index + 1}`} {...register(`rewards.${index}.category`)}>
                {Object.keys(REWARD_CATEGORIES).map((value) => (
                  <option key={value} value={value}>
                    {REWARD_CATEGORIES[value]}
                  </option>
                ))}
              </Select>
              <Input
                type="number"
                step="0.1"
                aria-label={`Reward rate ${index + 1}`}
                aria-invalid={errors.rewards?.[index]?.ratePct ? true : undefined}
                {...register(`rewards.${index}.ratePct`)}
              />
              <IconButton aria-label={`Remove reward rate ${index + 1}`} onClick={() => rewards.remove(index)}>
                ✕
              </IconButton>
              {errors.rewards?.[index]?.ratePct ? (
                <span className="field-error">{errors.rewards[index]?.ratePct?.message}</span>
              ) : null}
            </div>
          ))}
          <Button variant="secondary" onClick={() => rewards.append({ category: 'TRAVEL', ratePct: '2' })}>
            Add category rate
          </Button>
        </fieldset>

        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {editing ? 'Update card' : 'Save card'}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

/** "Which card to use?" for a purchase. */
function CardLookup({ persons, hasCards }: { persons: Person[]; hasCards: boolean }) {
  const [category, setCategory] = useState('DINING');
  const [amount, setAmount] = useState('1500');
  const [error, setError] = useState('');
  const lookup = useMutation({
    mutationFn: () => recommendCreditCard(category, Number(amount)),
    onError: (e: Error) => setError(e.message),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const valid = positiveAmount.safeParse(amount).success;
    setError(valid ? '' : 'Enter an amount greater than 0.');
    if (valid) lookup.mutate();
  };
  return (
    <Card className="stack-md">
      <h2 className="card-title">Which card to use?</h2>
      <form onSubmit={submit} className="wealth-lookup" noValidate>
        <Field label="Spending category">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            {Object.entries(REWARD_CATEGORIES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Purchase amount" error={error || undefined}>
          <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Button type="submit" variant="secondary" loading={lookup.isPending} disabled={!hasCards}>
          Find best card
        </Button>
      </form>
      <div aria-live="polite">
        {!lookup.data ? null : lookup.data.length === 0 ? (
          <EmptyState message="No active cards found. Add a card to get recommendations." />
        ) : (
          <ol className="stack-sm wealth-recommendations">
            {lookup.data.map((rec, index) => (
              <li key={rec.cardId} className="card-sub flex-between">
                <div>
                  <div className="inline-actions">
                    {index === 0 ? <StatusPill status="success" label="Best choice" /> : null}
                    <strong>{rec.cardName}</strong>
                    <span className="cell-meta">
                      {rec.bankName} •••• {rec.last4}
                    </span>
                  </div>
                  <span className="cell-meta">
                    Holder: {persons.find((p) => p.id === rec.holderName)?.name || rec.holderName} · {rec.reason}
                  </span>
                </div>
                <div className="num">
                  <strong>{(rec.rewardRate * 100).toFixed(1)}% return</strong>
                  <span className="cell-meta">
                    Estimated reward <Amount value={rec.estimatedRewardAmount} precision="paise" />
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Card>
  );
}

export function CreditCardsPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const canManage = useAuthorization().can('creditcards.manage');

  const [form, setForm] = useState<{ editing: CreditCard | null } | null>(null);
  const [deleting, setDeleting] = useState<CreditCard | null>(null);
  const [paying, setPaying] = useState<CreditCard | null>(null);

  const cardsQuery = useQuery({ queryKey: ['credit-cards'], queryFn: getCreditCards });
  const settingsQuery = useQuery({ queryKey: ['reference-data'], queryFn: loadReferenceData });
  // Only the server knows which card dues are overdue; without it the rows simply show "Due".
  const safeQuery = useQuery({ queryKey: ['dashboard', 'safe-to-spend'], queryFn: getSafeToSpend });

  const saveMut = useMutation({
    mutationFn: ({ rewards, ...values }: CardForm) => {
      const editing = form?.editing;
      const payload: Partial<CreditCard> = {
        ...values,
        expiryDate: values.expiryDate.trim() || undefined,
        annualFee: Number(values.annualFee) || 0,
        billingCycleDay: editing?.billingCycleDay ?? 15,
        dueDay: values.dueDay ? Number(values.dueDay) : undefined,
        statementBalance: Number(values.statementBalance) || 0,
        minDue: Number(values.minDue) || 0,
        creditLimit: values.creditLimit ? Number(values.creditLimit) : undefined,
        accountId: values.accountId || undefined,
        status: editing?.status || 'ACTIVE',
        rewardRules: serializeRewardRows(rewards),
      };
      return editing ? updateCreditCard(editing.id, payload) : createCreditCard(payload);
    },
    onSuccess: async () => {
      const edited = Boolean(form?.editing);
      setForm(null);
      await invalidateLedgerWrites(client);
      show(edited ? 'Credit card updated.' : 'Credit card added.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteCreditCard(id),
    onSuccess: async () => {
      setDeleting(null);
      await invalidateLedgerWrites(client);
      show('Credit card removed.');
    },
    onError: (e: Error) => {
      setDeleting(null);
      show(e.message, 'error');
    },
  });

  if (cardsQuery.isLoading) return <LoadingState label="Loading credit cards..." />;
  if (cardsQuery.isError || !cardsQuery.data) {
    return <ErrorState message="Unable to load credit cards." onRetry={() => cardsQuery.refetch()} />;
  }

  const cards = cardsQuery.data;
  const persons = settingsQuery.data?.persons || [];
  const accounts = settingsQuery.data?.accounts || [];
  const overdue = new Set(
    (safeQuery.data?.overdueItems ?? []).filter((item) => item.kind === 'CARD').map((item) => item.id),
  );
  const holder = (card: CreditCard) => persons.find((p) => p.id === card.holderName)?.name || card.holderName;
  const cardLabel = (card: CreditCard) => `${card.cardName} •••• ${card.last4}`;

  const columns: Column<CreditCard>[] = [
    {
      id: 'name',
      header: 'Card',
      sortValue: (c) => c.cardName,
      cell: (c) => (
        <>
          <span className="cell-title">{c.cardName}</span>
          <span className="cell-meta">
            {c.bankName} · {NETWORKS[c.cardNetwork] ?? c.cardNetwork} •••• {c.last4}
          </span>
        </>
      ),
    },
    { id: 'holder', header: 'Holder', cell: holder },
    {
      id: 'due',
      header: 'Statement due',
      align: 'end',
      sortValue: (c) => c.statementBalance ?? 0,
      cell: (c) => (
        <>
          <Amount
            value={c.statementBalance ?? 0}
            kind="liability"
            precision="paise"
            tone={overdue.has(c.id) ? 'negative' : undefined}
          />
          {c.creditLimit ? <span className="cell-meta">Limit {formatAmount(c.creditLimit)}</span> : null}
        </>
      ),
    },
    {
      id: 'dueDay',
      header: 'Due',
      cell: (c) => (
        <span className="inline-actions">
          {c.dueDay ? `Day ${c.dueDay}` : 'Not set'}
          {overdue.has(c.id) ? (
            <StatusPill status="OVERDUE" />
          ) : (c.statementBalance ?? 0) > 0 ? (
            <StatusPill status="DUE" />
          ) : null}
        </span>
      ),
    },
    { id: 'status', header: 'Status', cell: (c) => labelFor(c.status) },
    ...(canManage
      ? [
          {
            id: 'pay',
            header: 'Payment',
            cell: (c: CreditCard) => (
              <Button variant="secondary" size="sm" aria-label={`Pay, ${cardLabel(c)}`} onClick={() => setPaying(c)}>
                Pay
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="wealth stack-lg">
      <div className="page-toolbar">
        <span className="muted">Track card statement dues (deducted in Safe to spend) and compare category rewards.</span>
        {canManage ? <Button onClick={() => setForm({ editing: null })}>Add Credit Card</Button> : null}
      </div>

      <div className="stat-grid">
        <FinancialSummaryCard eyebrow="Active cards" value={String(cards.filter((c) => c.status === 'ACTIVE').length)} />
        <MetricCard label="Statement dues" value={sumMoney(cards.map((c) => c.statementBalance))} />
        <MetricCard label="Total annual fees" value={sumMoney(cards.map((c) => c.annualFee))} />
      </div>

      <Card className="stack-md">
        <h2 className="card-title">Your cards ({cards.length})</h2>
        {cards.length === 0 ? (
          <EmptyState message="No credit cards yet. Add a card to track its dues and rewards." />
        ) : (
          <DataTable
            caption="Credit cards"
            noun="cards"
            cap={Infinity}
            rows={cards}
            columns={columns}
            rowKey={(c) => c.id}
            rowLabel={cardLabel}
            actions={
              canManage
                ? (card) => [
                    { id: 'edit', label: 'Edit', onSelect: () => setForm({ editing: card }) },
                    { id: 'delete', label: 'Delete', tone: 'danger', onSelect: () => setDeleting(card) },
                  ]
                : undefined
            }
          />
        )}
      </Card>

      <CardLookup persons={persons} hasCards={cards.length > 0} />

      {form ? (
        <CardDrawer
          editing={form.editing}
          persons={persons}
          accounts={accounts}
          saving={saveMut.isPending}
          onClose={() => setForm(null)}
          onSave={(values) => saveMut.mutate(values)}
        />
      ) : null}
      {paying ? (
        <CardPaymentDialog card={paying} accounts={accounts} onClose={() => setPaying(null)} notify={show} />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          variant="danger"
          title={`Delete ${cardLabel(deleting)}?`}
          description="Removes the card and its reward rules. Transactions are kept."
          confirmLabel="Delete card"
          pending={deleteMut.isPending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => deleteMut.mutate(deleting.id)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
