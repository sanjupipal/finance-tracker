import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchAccountPrefs, updateAccountPref, updateCardPref, type AccountPrefView } from '../../../services/api/settingsCenter';
import { getCreditCards, type CreditCard } from '../../../services/api/creditCards';
import { Badge, EmptyState } from '../../../components/common/ui';
import { humanize } from '../formatting';
import { SectionCard } from '../components/SectionCard';
import type { Category } from '../../../types/domain';

interface Props {
  categories: Category[];
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function AccountsCardsSection({ categories, onNotify }: Props) {
  const client = useQueryClient();
  const accountsQuery = useQuery({ queryKey: ['settings-accounts'], queryFn: fetchAccountPrefs });
  const cardsQuery = useQuery({ queryKey: ['credit-cards'], queryFn: getCreditCards });

  const acctMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<AccountPrefView> }) =>
      updateAccountPref(id, payload),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['settings-accounts'] }),
        client.invalidateQueries({ queryKey: ['net-worth'] }),
        client.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      onNotify('Account preference updated.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const cardMut = useMutation({
    mutationFn: ({ id, payload }: {
      id: string;
      payload: {
        warningThresholdPct?: number;
        defaultPaymentAccountId?: string;
        reminderEnabled?: boolean;
        billingCycleDay?: number;
        dueDay?: number;
      };
    }) => updateCardPref(id, payload),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['credit-cards'] });
      onNotify('Credit card settings updated.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const accounts = accountsQuery.data || [];
  const cards = cardsQuery.data || [];

  return (
    <div className="stack-md">
      <SectionCard
        title="Accounts Preferences"
        subtitle="Add accounts and update balances under Accounts & net worth; set how each one is counted and synced here."
        right={<Link className="btn btn-ghost btn-sm" to="/wealth?tab=accounts">Accounts & net worth →</Link>}
      >
        {accounts.length === 0 ? (
          <EmptyState message="No accounts configured. Add accounts under Accounts & net worth first." />
        ) : (
          <div className="table-wrap table-stack">
            <table className="table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Group</th>
                  <th>Default Category</th>
                  <th>Sync Mode</th>
                  <th>Scope Flags</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="strong">{a.displayName || a.name}</div>
                      <div className="muted">{a.institution} · {humanize(a.accountType)}</div>
                    </td>
                    <td data-label="Group">
                      <select
                        className="field"
                        aria-label={`Group for ${a.displayName || a.name}`}
                        value={a.accountGroup || 'BANKING'}
                        onChange={(e) => acctMut.mutate({ id: a.id, payload: { accountGroup: e.target.value } })}
                      >
                        <option value="BANKING">Banking</option>
                        <option value="CREDIT">Credit</option>
                        <option value="INVESTMENT">Investment</option>
                        <option value="CASH">Cash</option>
                      </select>
                    </td>
                    <td data-label="Default Category">
                      <select
                        className="field"
                        aria-label={`Default category for ${a.displayName || a.name}`}
                        value={a.defaultCategoryId || ''}
                        onChange={(e) => acctMut.mutate({ id: a.id, payload: { defaultCategoryId: e.target.value } })}
                      >
                        <option value="">None (use rules)</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Sync Mode">
                      <select
                        className="field"
                        aria-label={`Sync mode for ${a.displayName || a.name}`}
                        value={a.syncPreference || 'MANUAL_AND_AUTO'}
                        onChange={(e) => acctMut.mutate({ id: a.id, payload: { syncPreference: e.target.value } })}
                      >
                        <option value="MANUAL_AND_AUTO">Auto + Manual</option>
                        <option value="STATEMENT_ONLY">Statement Only</option>
                        <option value="PAUSED">Paused</option>
                      </select>
                    </td>
                    <td data-label="Scope Flags">
                      <div className="inline-actions">
                        <label className="chip-check">
                          <input
                            type="checkbox"
                            checked={a.includeInNetWorth}
                            onChange={(e) => acctMut.mutate({ id: a.id, payload: { includeInNetWorth: e.target.checked } })}
                          />
                          <span>Net Worth</span>
                        </label>
                        <label className="chip-check">
                          <input
                            type="checkbox"
                            checked={a.includeInCashFlow}
                            onChange={(e) => acctMut.mutate({ id: a.id, payload: { includeInCashFlow: e.target.checked } })}
                          />
                          <span>Cash Flow</span>
                        </label>
                        <label className="chip-check">
                          <input
                            type="checkbox"
                            checked={a.active}
                            onChange={(e) => acctMut.mutate({ id: a.id, payload: { active: e.target.checked } })}
                          />
                          <span>Active</span>
                        </label>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Credit Card Cycles, Payment Accounts & Utilization Thresholds"
        subtitle="Configure due-date reminders without inventing balances"
      >
        {cards.length === 0 ? (
          <EmptyState message="No credit cards configured. Add them on the Credit Cards page." />
        ) : (
          <div className="table-wrap table-stack">
            <table className="table">
              <thead>
                <tr>
                  <th>Card</th>
                  <th>Cycle Day</th>
                  <th>Due Day</th>
                  <th>Utilization Warn %</th>
                  <th>Payment Account</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((c: CreditCard) => (
                  <tr key={c.id}>
                    <td>
                      <div className="strong">{c.cardName}</div>
                      <div className="muted">{c.bankName} · ••{c.last4} <Badge>{c.cardNetwork}</Badge></div>
                    </td>
                    <td data-label="Cycle Day">
                      <input
                        className="field settings-day-input"
                        type="number"
                        min={1}
                        max={31}
                        aria-label={`Cycle day for ${c.cardName}`}
                        defaultValue={c.billingCycleDay || 1}
                        onBlur={(e) => {
                          // Leaving an untouched box must not write its placeholder value.
                          if (e.target.value === e.target.defaultValue) return;
                          cardMut.mutate({ id: c.id, payload: { billingCycleDay: Number(e.target.value) } });
                        }}
                      />
                    </td>
                    <td data-label="Due Day">
                      <input
                        className="field settings-day-input"
                        type="number"
                        min={1}
                        max={31}
                        aria-label={`Due day for ${c.cardName}`}
                        defaultValue={c.dueDay || 18}
                        onBlur={(e) => {
                          // Leaving an untouched box must not write its placeholder value.
                          if (e.target.value === e.target.defaultValue) return;
                          cardMut.mutate({ id: c.id, payload: { dueDay: Number(e.target.value) } });
                        }}
                      />
                    </td>
                    <td data-label="Utilization Warn %">
                      <input
                        className="field settings-day-input"
                        type="number"
                        min={10}
                        max={100}
                        aria-label={`Utilization warning percent for ${c.cardName}`}
                        defaultValue={30}
                        onBlur={(e) => {
                          // Leaving an untouched box must not write its placeholder value.
                          if (e.target.value === e.target.defaultValue) return;
                          cardMut.mutate({ id: c.id, payload: { warningThresholdPct: Number(e.target.value) } });
                        }}
                      />
                    </td>
                    <td data-label="Payment Account">
                      <select
                        className="field"
                        aria-label={`Payment account for ${c.cardName}`}
                        defaultValue={c.accountId || ''}
                        onChange={(e) => cardMut.mutate({ id: c.id, payload: { defaultPaymentAccountId: e.target.value } })}
                      >
                        <option value="">Select payment bank</option>
                        {accounts.filter((a) => a.accountType !== 'CREDIT_CARD').map((a) => (
                          <option key={a.id} value={a.id}>{a.displayName || a.name}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
