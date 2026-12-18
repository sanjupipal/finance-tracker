import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getNetWorth, updateAccountBalance } from '../../services/api/dashboard';
import { archiveAccount, createAccount, loadReferenceData, updateAccount } from '../../services/api/settings';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FinancialSummaryCard,
  LoadingState,
  Toast,
} from '../../components/common/ui';
import { FormField, Input, Select } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import { formatINR } from '../../utils/format';
import { PermissionGuard } from '../../security/PermissionGuard';
import type { Account } from '../../types/domain';

const ACCOUNT_TYPES = [
  'BANK',
  'SAVINGS',
  'CURRENT',
  'DEBIT_CARD',
  'UPI',
  'WALLET',
  'CASH',
  'CREDIT_CARD',
  'INVESTMENT',
  'LOAN',
];

export function AccountsPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const [personFilter, setPersonFilter] = useState('ALL');
  const [editing, setEditing] = useState<Account | null>(null);
  const [archiveId, setArchiveId] = useState<string | null>(null);
  const [quickBalId, setQuickBalId] = useState<string | null>(null);
  const [quickBalVal, setQuickBalVal] = useState('');

  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [accountType, setAccountType] = useState('BANK');
  const [personId, setPersonId] = useState('');
  const [currentBalance, setCurrentBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [includeSafe, setIncludeSafe] = useState(true);

  const settingsQuery = useQuery({ queryKey: ['reference-data'], queryFn: loadReferenceData });
  const nwQuery = useQuery({
    queryKey: ['net-worth', personFilter],
    queryFn: () => getNetWorth(personFilter),
  });

  const invalidateAll = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['settings'] }),
      client.invalidateQueries({ queryKey: ['reference-data'] }),
      client.invalidateQueries({ queryKey: ['net-worth'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
      client.invalidateQueries({ queryKey: ['transactions'] }),
    ]);
  };

  const resetForm = () => {
    setEditing(null);
    setName('');
    setInstitution('');
    setAccountType('BANK');
    setPersonId('');
    setCurrentBalance('');
    setCreditLimit('');
    setIncludeSafe(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        institution: institution.trim(),
        accountType,
        personId: personId || undefined,
        currentBalance: currentBalance !== '' ? Number(currentBalance) : undefined,
        creditLimit: creditLimit !== '' ? Number(creditLimit) : undefined,
        includeInSafeToSpend: includeSafe,
      };
      return editing
        ? updateAccount(editing.id, payload)
        : createAccount(payload.name, payload.institution, payload.accountType, payload);
    },
    onSuccess: async () => {
      await invalidateAll();
      resetForm();
      show(editing ? 'Account updated.' : 'Account created.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const quickBalMut = useMutation({
    mutationFn: ({ id, bal }: { id: string; bal: number }) =>
      updateAccountBalance(id, { currentBalance: bal }),
    onSuccess: async () => {
      setQuickBalId(null);
      setQuickBalVal('');
      await invalidateAll();
      show('Balance updated.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const archiveMut = useMutation({
    mutationFn: (id: string) => archiveAccount(id),
    onSuccess: async () => {
      setArchiveId(null);
      await invalidateAll();
      show('Account archived.');
    },
    onError: (e: Error) => {
      setArchiveId(null);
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

  const startEdit = (a: Account) => {
    setEditing(a);
    setName(a.name);
    setInstitution(a.institution);
    setAccountType(a.accountType);
    setPersonId(a.personId || '');
    setCurrentBalance(a.currentBalance != null ? String(a.currentBalance) : '');
    setCreditLimit(a.creditLimit != null ? String(a.creditLimit) : '');
    setIncludeSafe(a.includeInSafeToSpend ?? true);
  };

  return (
    <div className="stack-lg">
      <div className="flex-between">
        <span className="muted">{nw.valuationNote}</span>
        <Select value={personFilter} onChange={(e) => setPersonFilter(e.target.value)} aria-label="Filter net worth by member">
          <option value="ALL">Whole Household</option>
          {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          <option value="SHARED">Shared Only</option>
        </Select>
      </div>

      <div className="stat-grid">
        <FinancialSummaryCard
          eyebrow="Net Worth"
          value={formatINR(nw.netWorth)}
          tone={nw.netWorth < 0 ? 'danger' : 'positive'}
          subtitle={`${nw.trackedAccountsCount} balance-tracked account(s)`}
        />
        <FinancialSummaryCard eyebrow="Liquid Cash Assets" value={formatINR(nw.liquidAssets)} tone="positive" />
        <FinancialSummaryCard eyebrow="Invested Principal" value={formatINR(nw.investedPrincipal)} subtitle="Recorded contributions" />
        <FinancialSummaryCard
          eyebrow="Total Liabilities"
          value={formatINR(nw.totalLiabilities)}
          tone={nw.totalLiabilities > 0 ? 'warning' : 'default'}
          subtitle={`Cards ${formatINR(nw.cardLiabilities)} · Loans ${formatINR(nw.loanLiabilities)}`}
        />
      </div>

      {nw.untrackedAccountNames.length > 0 ? (
        <div className="action-banner">
          <span>
            <strong>Balances missing:</strong> {nw.untrackedAccountNames.join(', ')} — edit an account below to include it in Net Worth & Safe-to-Spend.
          </span>
        </div>
      ) : null}

      <PermissionGuard permission="accounts.manage">
      <Card>
        <div className="section-heading">
          <h2>{editing ? `Edit Account: ${editing.name}` : 'Add Bank, Wallet, Investment or Loan Account'}</h2>
          {editing ? <Button variant="ghost" size="sm" onClick={resetForm}>Cancel Edit</Button> : null}
        </div>
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !institution.trim()) {
              show('Account name and institution are required.', 'error');
              return;
            }
            saveMut.mutate();
          }}
        >
          <FormField label="Account Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. HDFC Savings" required />
          </FormField>
          <FormField label="Institution">
            <Input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="e.g. HDFC Bank" required />
          </FormField>
          <FormField label="Account Type">
            <Select value={accountType} onChange={(e) => setAccountType(e.target.value)}>
              {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </FormField>
          <FormField label="Owner">
            <Select value={personId} onChange={(e) => setPersonId(e.target.value)}>
              <option value="">Shared / Household</option>
              {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Current Balance (₹)">
            <Input type="number" step="0.01" value={currentBalance} onChange={(e) => setCurrentBalance(e.target.value)} placeholder="Optional" />
          </FormField>
          <FormField label="Credit Limit (₹)">
            <Input type="number" step="0.01" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} placeholder="Optional" />
          </FormField>
          <div style={{ alignSelf: 'end' }}>
            <label className="inline-actions" style={{ fontSize: '12.5px' }}>
              <input type="checkbox" checked={includeSafe} onChange={(e) => setIncludeSafe(e.target.checked)} />
              <span>Include in Safe-to-Spend</span>
            </label>
          </div>
          <div style={{ alignSelf: 'end' }}>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : editing ? 'Update Account' : 'Add Account'}
            </Button>
          </div>
        </form>
      </Card>
      </PermissionGuard>

      <Card>
        <h2 className="card-title">Household Accounts ({visibleAccounts.length})</h2>
        {visibleAccounts.length ? (
          <>
            <div className="table-wrap desktop-table-view tabular">
              <table>
                <thead>
                  <tr><th>Name</th><th>Institution</th><th>Type</th><th>Owner</th><th>Balance</th><th>Safe-to-Spend</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {visibleAccounts.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.name}</strong></td>
                      <td>{a.institution}</td>
                      <td><Badge>{a.accountType}</Badge></td>
                      <td>{persons.find((p) => p.id === a.personId)?.name || 'Shared'}</td>
                      <td className="strong">{a.currentBalance != null ? formatINR(a.currentBalance) : 'Not set'}</td>
                      <td>{a.includeInSafeToSpend !== false ? 'Yes' : 'No'}</td>
                      <td className="inline-actions">
                        {quickBalId === a.id ? (
                          <>
                            <Input
                              type="number"
                              step="0.01"
                              value={quickBalVal}
                              onChange={(e) => setQuickBalVal(e.target.value)}
                              aria-label={`Quick balance for ${a.name}`}
                            />
                            <Button
                              size="sm"
                              onClick={() => quickBalMut.mutate({ id: a.id, bal: Number(quickBalVal || 0) })}
                              disabled={quickBalMut.isPending}
                            >
                              Save
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setQuickBalId(null)}>Cancel</Button>
                          </>
                        ) : (
                          <>
                            <PermissionGuard permission="accounts.configure"><Button variant="ghost" size="sm" onClick={() => startEdit(a)}>Edit</Button></PermissionGuard>
                            <PermissionGuard permission="accounts.manage">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setQuickBalId(a.id);
                                  setQuickBalVal(a.currentBalance != null ? String(a.currentBalance) : '0');
                                }}
                              >
                                Quick Balance
                              </Button>
                            </PermissionGuard>
                            <PermissionGuard permission="accounts.configure"><Button variant="danger" size="sm" onClick={() => setArchiveId(a.id)}>Archive</Button></PermissionGuard>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mobile-card-list tabular">
              {visibleAccounts.map((a) => (
                <div key={a.id} className="mobile-card-item">
                  <div className="mobile-card-row">
                    <strong>{a.name}</strong>
                    <span className="strong">{a.currentBalance != null ? formatINR(a.currentBalance) : 'Not set'}</span>
                  </div>
                  <div className="mobile-card-row muted">
                    <span>{a.institution} · {a.accountType}</span>
                    <span>{persons.find((p) => p.id === a.personId)?.name || 'Shared'}</span>
                  </div>
                  <div className="inline-actions">
                    {quickBalId === a.id ? (
                      <>
                        <Input
                          type="number"
                          step="0.01"
                          value={quickBalVal}
                          onChange={(e) => setQuickBalVal(e.target.value)}
                          aria-label={`Quick balance for ${a.name}`}
                        />
                        <Button
                          size="sm"
                          onClick={() => quickBalMut.mutate({ id: a.id, bal: Number(quickBalVal || 0) })}
                          disabled={quickBalMut.isPending}
                        >
                          Save
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setQuickBalId(null)}>Cancel</Button>
                      </>
                    ) : (
                      <>
                        <PermissionGuard permission="accounts.configure"><Button variant="ghost" size="sm" onClick={() => startEdit(a)}>Edit</Button></PermissionGuard>
                        <PermissionGuard permission="accounts.manage">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setQuickBalId(a.id);
                              setQuickBalVal(a.currentBalance != null ? String(a.currentBalance) : '0');
                            }}
                          >
                            Quick Balance
                          </Button>
                        </PermissionGuard>
                        <PermissionGuard permission="accounts.configure"><Button variant="danger" size="sm" onClick={() => setArchiveId(a.id)}>Archive</Button></PermissionGuard>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : <EmptyState message="No accounts found for this filter." />}
      </Card>

      {archiveId ? (
        <ConfirmDialog
          title="Archive this account?"
          description="Archived accounts are hidden from active balances and Safe-to-Spend while keeping historical transactions intact."
          confirmLabel="Archive Account"
          onCancel={() => setArchiveId(null)}
          onConfirm={() => archiveMut.mutate(archiveId)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
