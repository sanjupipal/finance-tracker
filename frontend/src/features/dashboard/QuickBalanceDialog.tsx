import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState, InlineAlert } from '../../components/ui/Feedback';
import { Field, MAX_MONEY, MoneyInput } from '../../components/ui/Form';
import { updateAccountBalance } from '../../services/api/dashboard';
import { invalidateLedgerWrites } from '../../services/queryKeys';
import type { AccountOverview } from '../../types/domain';
import { GatedLink } from './GatedLink';

/** Balances for the accounts that count towards safe to spend (spec D2). */
export function QuickBalanceDialog({ accounts, onClose }: { accounts: AccountOverview[]; onClose: () => void }) {
  const included = accounts.filter((account) => account.includeInSafeToSpend);
  return (
    <Dialog title="Account balances" onClose={onClose}>
      {included.length ? (
        <div className="stack-md">
          {included.map((account) => (
            <BalanceRow key={account.id} account={account} />
          ))}
        </div>
      ) : (
        <EmptyState
          message="No account counts towards safe to spend yet."
          action={<GatedLink to="/wealth?tab=accounts">Accounts &amp; net worth</GatedLink>}
        />
      )}
    </Dialog>
  );
}

function BalanceRow({ account }: { account: AccountOverview }) {
  const client = useQueryClient();
  const [value, setValue] = useState(account.currentBalance === null ? '' : String(account.currentBalance));
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const mutation = useMutation({
    mutationFn: (currentBalance: number) => updateAccountBalance(account.id, { currentBalance }),
    onSuccess: async () => {
      setSaved(true);
      await invalidateLedgerWrites(client);
    },
    onError: (e: Error) => setError(e.message),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    const balance = Number(value);
    // An empty box is not a zero balance.
    if (value.trim() === '' || !Number.isFinite(balance) || Math.abs(balance) > MAX_MONEY) {
      setError('Enter an amount.');
      return;
    }
    setError('');
    mutation.mutate(balance);
  };

  return (
    <form className="balance-row" onSubmit={submit} noValidate>
      <Field label={account.name} error={error || undefined}>
        <MoneyInput
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setSaved(false);
          }}
        />
      </Field>
      <Button type="submit" variant="secondary" loading={mutation.isPending} aria-label={`Save ${account.name}`}>
        Save
      </Button>
      {saved ? <InlineAlert variant="success">Saved</InlineAlert> : null}
    </form>
  );
}
