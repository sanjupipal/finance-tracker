import { useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { getNetWorth, updateAccountBalance } from '../../services/api/dashboard';
import { archiveAccount, createAccount, loadReferenceData, updateAccount } from '../../services/api/settings';
import { invalidateLedgerWrites } from '../../services/queryKeys';
import { Amount } from '../../components/ui/Amount';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { ConfirmDialog, Dialog, Drawer } from '../../components/ui/Dialog';
import { EmptyState, ErrorState, InlineAlert, LoadingState } from '../../components/ui/Feedback';
import { Checkbox, Field, Input, MoneyInput, Select } from '../../components/ui/Form';
import { MetricCard } from '../../components/ui/MetricCard';
import { Toast } from '../../components/ui/Toast';
import { zodResolver } from '../../components/ui/zodResolver';
import { useToast } from '../../hooks';
import { formatAmount } from '../../lib/format/amount';
import { useAuthorization } from '../../security/useAuthorization';
import type { Account, Person } from '../../types/domain';
import { optionalAmount, requiredBalance } from '../planning/money';

const ACCOUNT_TYPES: Record<string, string> = {
  BANK: 'Bank',
  SAVINGS: 'Savings',
  CURRENT: 'Current',
  DEBIT_CARD: 'Debit card',
  UPI: 'UPI',
  WALLET: 'Wallet',
  CASH: 'Cash',
  CREDIT_CARD: 'Credit card',
  INVESTMENT: 'Investment',
  LOAN: 'Loan',
};

const accountSchema = z.object({
  name: z.string().trim().min(1, 'Enter an account name.'),
  institution: z.string().trim().min(1, 'Enter the institution.'),
  accountType: z.string(),
  personId: z.string(),
  currentBalance: optionalAmount,
  creditLimit: optionalAmount,
  includeInSafeToSpend: z.boolean(),
});
type AccountForm = z.infer<typeof accountSchema>;

async function invalidateAccounts(client: QueryClient) {
  await Promise.all([
    invalidateLedgerWrites(client),
    client.invalidateQueries({ queryKey: ['settings'] }),
    client.invalidateQueries({ queryKey: ['reference-data'] }),
  ]);
}

function AccountDrawer({
  editing,
  persons,
  saving,
  onClose,
  onSave,
}: {
  editing: Account | null;
  persons: Person[];
  saving: boolean;
  onClose: () => void;
  onSave: (values: AccountForm) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AccountForm>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      name: editing?.name ?? '',
      institution: editing?.institution ?? '',
      accountType: editing?.accountType ?? 'BANK',
      personId: editing?.personId ?? '',
      currentBalance: editing?.currentBalance != null ? String(editing.currentBalance) : '',
      creditLimit: editing?.creditLimit != null ? String(editing.creditLimit) : '',
      includeInSafeToSpend: editing?.includeInSafeToSpend ?? true,
    },
  });
  return (
    <Drawer title={editing ? `Edit Account: ${editing.name}` : 'Add a bank, wallet, investment or loan account'} onClose={onClose}>
      <form className="stack-md" onSubmit={handleSubmit(onSave)} noValidate>
        <Field label="Account name" required error={errors.name?.message}>
          <Input {...register('name')} />
        </Field>
        <Field label="Institution" required error={errors.institution?.message}>
          <Input {...register('institution')} />
        </Field>
        <Field label="Account type">
          <Select {...register('accountType')}>
            {Object.entries(ACCOUNT_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Owner">
          <Select {...register('personId')}>
            <option value="">Shared / Household</option>
            {persons.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Current balance" hint="Optional" error={errors.currentBalance?.message}>
          <MoneyInput {...register('currentBalance')} />
        </Field>
        <Field label="Credit limit" hint="Optional" error={errors.creditLimit?.message}>
          <MoneyInput {...register('creditLimit')} />
        </Field>
        <Checkbox label="Include in Safe to spend" {...register('includeInSafeToSpend')} />
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {editing ? 'Update Account' : 'Save account'}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

const balanceSchema = z.object({ balance: requiredBalance });

function BalanceDialog({
  account,
  saving,
  onClose,
  onSave,
}: {
  account: Account;
  saving: boolean;
  onClose: () => void;
  onSave: (balance: number) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof balanceSchema>>({
    resolver: zodResolver(balanceSchema),
    defaultValues: { balance: account.currentBalance != null ? String(account.currentBalance) : '' },
  });
  return (
    <Dialog title={`Update balance · ${account.name}`} onClose={onClose}>
      <form className="stack-md" onSubmit={handleSubmit((values) => onSave(Number(values.balance)))} noValidate>
        <Field label="Current balance" required error={errors.balance?.message}>
          <MoneyInput {...register('balance')} />
        </Field>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save balance
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function AccountsPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const { can } = useAuthorization();
  const canManage = can('accounts.manage');
  const canConfigure = can('accounts.configure');
  const [personFilter, setPersonFilter] = useState('ALL');
  const [form, setForm] = useState<{ editing: Account | null } | null>(null);
  const [archiving, setArchiving] = useState<Account | null>(null);
  const [balanceFor, setBalanceFor] = useState<Account | null>(null);

  const settingsQuery = useQuery({ queryKey: ['reference-data'], queryFn: loadReferenceData });
  const nwQuery = useQuery({ queryKey: ['net-worth', personFilter], queryFn: () => getNetWorth(personFilter) });

  const saveMut = useMutation({
    mutationFn: (values: AccountForm) => {
      const payload = {
        ...values,
        personId: values.personId || undefined,
        currentBalance: values.currentBalance !== '' ? Number(values.currentBalance) : undefined,
        creditLimit: values.creditLimit !== '' ? Number(values.creditLimit) : undefined,
      };
      return form?.editing
        ? updateAccount(form.editing.id, payload)
        : createAccount(payload.name, payload.institution, payload.accountType, payload);
    },
    onSuccess: async () => {
      const edited = Boolean(form?.editing);
      setForm(null);
      await invalidateAccounts(client);
      show(edited ? 'Account updated.' : 'Account created.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const balanceMut = useMutation({
    mutationFn: ({ id, currentBalance }: { id: string; currentBalance: number }) =>
      updateAccountBalance(id, { currentBalance }),
    onSuccess: async () => {
      setBalanceFor(null);
      await invalidateAccounts(client);
      show('Balance updated.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const archiveMut = useMutation({
    mutationFn: (id: string) => archiveAccount(id),
    onSuccess: async () => {
      setArchiving(null);
      await invalidateAccounts(client);
      show('Account archived.');
    },
    onError: (e: Error) => {
      setArchiving(null);
      show(e.message, 'error');
    },
  });

  if (settingsQuery.isLoading || nwQuery.isLoading) return <LoadingState label="Loading net worth & accounts..." />;
  if (settingsQuery.isError || !settingsQuery.data || nwQuery.isError || !nwQuery.data) {
    return (
      <ErrorState
        message="Unable to load accounts and net worth."
        onRetry={() => { void settingsQuery.refetch(); void nwQuery.refetch(); }}
      />
    );
  }

  const { persons, accounts } = settingsQuery.data;
  const nw = nwQuery.data;
  const visibleAccounts = accounts.filter((a) => {
    if (personFilter === 'ALL') return true;
    if (personFilter === 'SHARED') return !a.personId;
    return a.personId === personFilter;
  });
  const owner = (a: Account) => persons.find((p) => p.id === a.personId)?.name || 'Shared';

  const columns: Column<Account>[] = [
    {
      id: 'name',
      header: 'Account',
      sortValue: (a) => a.name,
      cell: (a) => (
        <>
          <span className="cell-title">{a.name}</span>
          <span className="cell-meta">
            {a.institution} · {ACCOUNT_TYPES[a.accountType] ?? 'Other'}
          </span>
        </>
      ),
    },
    {
      id: 'balance',
      header: 'Balance',
      align: 'end',
      sortValue: (a) => a.currentBalance ?? 0,
      cell: (a) => (a.currentBalance != null ? <Amount value={a.currentBalance} precision="paise" /> : 'Not set'),
    },
    { id: 'owner', header: 'Owner', cell: owner },
    { id: 'safe', header: 'Safe to spend', cell: (a) => (a.includeInSafeToSpend !== false ? 'Included' : 'Excluded') },
    ...(canManage || canConfigure
      ? [
          {
            id: 'actions',
            header: 'Actions',
            cell: (a: Account) => (
              <div className="inline-actions wealth-row-actions">
                {canManage ? (
                  <Button variant="secondary" size="sm" aria-label={`Update balance, ${a.name}`} onClick={() => setBalanceFor(a)}>
                    Update balance
                  </Button>
                ) : null}
                {canConfigure ? (
                  <>
                    <Button variant="ghost" size="sm" aria-label={`Edit, ${a.name}`} onClick={() => setForm({ editing: a })}>
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" aria-label={`Archive, ${a.name}`} onClick={() => setArchiving(a)}>
                      Archive
                    </Button>
                  </>
                ) : null}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="wealth stack-lg">
      <div className="page-toolbar">
        <Field label="Member">
          <Select value={personFilter} onChange={(e) => setPersonFilter(e.target.value)}>
            <option value="ALL">Whole household</option>
            {persons.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="SHARED">Shared only</option>
          </Select>
        </Field>
        {canManage ? <Button onClick={() => setForm({ editing: null })}>Add Account</Button> : null}
      </div>
      <p className="muted">{nw.valuationNote}</p>

      <div className="stat-grid">
        <MetricCard label="Net worth" value={nw.netWorth} context={`${nw.trackedAccountsCount} accounts with a balance`} />
        <MetricCard label="Bank & wallets" value={nw.liquidAssets} />
        <MetricCard label="Invested (at cost)" value={nw.investedPrincipal} context="Amounts contributed, not market value" />
        <MetricCard
          label="Total liabilities"
          value={nw.totalLiabilities}
          context={`Cards ${formatAmount(nw.cardLiabilities)} · Loans ${formatAmount(nw.loanLiabilities)}`}
        />
      </div>

      {nw.untrackedAccountNames.length > 0 ? (
        <InlineAlert variant="warning">
          Excludes {nw.untrackedAccountNames.join(', ')}: no balance. Update the balance to include it in net worth and
          safe to spend.
        </InlineAlert>
      ) : null}

      <Card className="stack-md">
        <h2 className="card-title">Accounts ({visibleAccounts.length})</h2>
        {visibleAccounts.length ? (
          <DataTable
            caption="Accounts"
            noun="accounts"
            cap={Infinity}
            resetKey={personFilter}
            rows={visibleAccounts}
            columns={columns}
            rowKey={(a) => a.id}
            rowLabel={(a) => a.name}
          />
        ) : (
          <EmptyState message={personFilter === 'ALL' ? 'No accounts yet.' : 'No accounts for this member.'} />
        )}
      </Card>

      {form ? (
        <AccountDrawer
          editing={form.editing}
          persons={persons}
          saving={saveMut.isPending}
          onClose={() => setForm(null)}
          onSave={(values) => saveMut.mutate(values)}
        />
      ) : null}
      {balanceFor ? (
        <BalanceDialog
          account={balanceFor}
          saving={balanceMut.isPending}
          onClose={() => setBalanceFor(null)}
          onSave={(currentBalance) => balanceMut.mutate({ id: balanceFor.id, currentBalance })}
        />
      ) : null}
      {archiving ? (
        <ConfirmDialog
          title={`Archive ${archiving.name}?`}
          description="Archived accounts are left out of balances and Safe to spend. Their transactions are kept."
          confirmLabel="Archive account"
          pending={archiveMut.isPending}
          onCancel={() => setArchiving(null)}
          onConfirm={() => archiveMut.mutate(archiving.id)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
