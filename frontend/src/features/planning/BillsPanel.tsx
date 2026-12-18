import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createBill,
  deleteBill,
  listBills,
  listRecurringPatterns,
  markBillPaid,
  skipBill,
} from '../../services/api/bills';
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
import type { BillView, RecurringPattern } from '../../types/domain';

function dueLabel(bill: BillView): string {
  if (bill.status === 'PAID') return 'Paid';
  if (bill.daysUntilDue < 0) return `Overdue ${Math.abs(bill.daysUntilDue)}d`;
  if (bill.daysUntilDue === 0) return 'Due today';
  return `Due in ${bill.daysUntilDue}d`;
}

export function BillsPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();

  const [name, setName] = useState('');
  const [merchantPattern, setMerchantPattern] = useState('');
  const [amount, setAmount] = useState('');
  const [cadence, setCadence] = useState('MONTHLY');
  const [nextDueDate, setNextDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [autoPay, setAutoPay] = useState(false);
  const [selectedTxByBill, setSelectedTxByBill] = useState<Record<string, string>>({});
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const billsQuery = useQuery({ queryKey: ['bills'], queryFn: listBills });
  const recurringQuery = useQuery({ queryKey: ['recurring-patterns'], queryFn: listRecurringPatterns });
  const settingsQuery = useQuery({ queryKey: ['reference-data'], queryFn: loadReferenceData });

  const refreshAll = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['bills'] }),
      client.invalidateQueries({ queryKey: ['recurring-patterns'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
      client.invalidateQueries({ queryKey: ['zerobase'] }),
      client.invalidateQueries({ queryKey: ['insights'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: createBill,
    onSuccess: async () => {
      await refreshAll();
      setName('');
      setMerchantPattern('');
      setAmount('');
      show('Bill obligation saved.');
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const payMutation = useMutation({
    mutationFn: ({ id, txId }: { id: string; txId?: string }) => markBillPaid(id, txId),
    onSuccess: async () => {
      await refreshAll();
      show('Bill marked as paid and advanced to next cycle.');
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const skipMutation = useMutation({
    mutationFn: (id: string) => skipBill(id),
    onSuccess: async () => {
      await refreshAll();
      show('Skipped current cycle and advanced due date.');
    },
    onError: (err: Error) => show(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteBill(id),
    onSuccess: async () => {
      setDeleteId(null);
      await refreshAll();
      show('Bill deleted.');
    },
    onError: (err: Error) => {
      setDeleteId(null);
      show(err.message, 'error');
    },
  });

  if (billsQuery.isLoading || recurringQuery.isLoading) return <LoadingState label="Loading bills & recurring..." />;
  if (billsQuery.isError || !billsQuery.data) {
    return <ErrorState message="Unable to load bills and recurring payments." onRetry={() => billsQuery.refetch()} />;
  }

  const bills = billsQuery.data;
  const patterns = recurringQuery.data || [];
  const categories = settingsQuery.data?.categories || [];
  const accounts = settingsQuery.data?.accounts || [];

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!name.trim() || !Number.isFinite(numeric) || numeric <= 0 || !nextDueDate) {
      show('Enter bill name, positive INR amount, and due date.', 'error');
      return;
    }
    createMutation.mutate({
      name: name.trim(),
      merchantPattern: merchantPattern.trim() || name.trim(),
      amount: numeric,
      cadence,
      nextDueDate,
      categoryId: categoryId || undefined,
      accountId: accountId || undefined,
      autoPay,
    });
  };

  const trackPatternAsBill = (pattern: RecurringPattern) => {
    createMutation.mutate({
      name: pattern.merchant,
      merchantPattern: pattern.merchant,
      amount: pattern.estimatedAmount,
      cadence: pattern.cadence || 'MONTHLY',
      nextDueDate: pattern.nextExpectedDue,
      autoPay: false,
    });
  };

  const upcomingTotal = bills
    .filter((b) => b.status === 'UPCOMING' || b.status === 'DUE_SOON' || b.status === 'OVERDUE')
    .reduce((sum, b) => sum + Number(b.amount || 0), 0);

  return (
    <div className="stack-lg">
      <div className="stat-grid">
        <FinancialSummaryCard eyebrow="Active Tracked Bills" value={String(bills.length)} subtitle="Obligations deducted from Safe-to-Spend" />
        <FinancialSummaryCard eyebrow="Pending / Overdue" value={formatINR(upcomingTotal)} tone={upcomingTotal > 0 ? 'warning' : 'positive'} />
        <FinancialSummaryCard eyebrow="Detected Subscriptions" value={String(patterns.length)} subtitle="Cadence-verified recurring merchants" />
        <FinancialSummaryCard
          eyebrow="Untracked Patterns"
          value={String(patterns.filter((p) => !p.trackedAsBill).length)}
          subtitle="Convert in 1 click below"
        />
      </div>

      <PermissionGuard permission="bills.manage">
      <Card className="stack-md">
        <h2 className="card-title">Add Tracked Bill or Subscription</h2>
        <form className="form-grid" onSubmit={handleCreate}>
          <FormField label="Bill Name">
            <Input placeholder="e.g. BESCOM Electricity" value={name} onChange={(e) => setName(e.target.value)} required />
          </FormField>
          <FormField label="Merchant Match Pattern">
            <Input placeholder="Optional pattern" value={merchantPattern} onChange={(e) => setMerchantPattern(e.target.value)} />
          </FormField>
          <FormField label="Amount (₹)">
            <Input type="number" step="0.01" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </FormField>
          <FormField label="Cadence">
            <Select aria-label="Cadence" value={cadence} onChange={(e) => setCadence(e.target.value)}>
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="YEARLY">Yearly</option>
              <option value="WEEKLY">Weekly</option>
              <option value="ONE_TIME">One-Time</option>
            </Select>
          </FormField>
          <FormField label="Next Due Date">
            <Input type="date" aria-label="Next Due Date" value={nextDueDate} onChange={(e) => setNextDueDate(e.target.value)} required />
          </FormField>
          <FormField label="Category">
            <Select aria-label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Optional</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Account">
            <Select aria-label="Account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Optional</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </FormField>
          <div style={{ alignSelf: 'end' }} className="inline-actions">
            <label className="inline-actions" style={{ fontSize: '12.5px' }}>
              <input type="checkbox" checked={autoPay} onChange={(e) => setAutoPay(e.target.checked)} />
              <span>Auto-pay</span>
            </label>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Adding...' : 'Add Bill'}
            </Button>
          </div>
        </form>
      </Card>
      </PermissionGuard>

      <Card className="stack-md">
        <h2 className="card-title">Scheduled & Upcoming Bills</h2>
        {bills.length === 0 ? (
          <EmptyState message="No bills tracked yet. Add a recurring bill above or convert a detected subscription below." />
        ) : (
          <>
            <div className="table-wrap desktop-table-view tabular">
              <table>
                <thead>
                  <tr><th>Bill</th><th>Amount</th><th>Cadence</th><th>Next Due</th><th>Status</th><th>Candidate Match & Actions</th></tr>
                </thead>
                <tbody>
                  {bills.map((bill) => {
                    const cands = bill.candidatePayments || [];
                    const hasCandidates = cands.length > 0 || (bill.candidatePaymentTxIds && bill.candidatePaymentTxIds.length > 0);
                    const chosenTxId = selectedTxByBill[bill.id] ?? cands[0]?.id ?? bill.candidatePaymentTxIds?.[0];
                    return (
                      <tr key={bill.id}>
                        <td>
                          <strong>{bill.name}</strong>
                          {bill.merchantPattern && bill.merchantPattern !== bill.name ? (
                            <div className="muted">Match: {bill.merchantPattern}</div>
                          ) : null}
                        </td>
                        <td className="strong">{formatINR(bill.amount)}</td>
                        <td>{bill.cadence}</td>
                        <td>{bill.nextDueDate}</td>
                        <td>
                          <StatusPill status={bill.status} label={dueLabel(bill)} />
                          {bill.autoPay ? <span className="muted"> · Auto-pay</span> : null}
                        </td>
                        <td>
                          <PermissionGuard permission="bills.manage">
                            <div className="inline-actions">
                              {hasCandidates ? (
                                <Select
                                  aria-label={`Candidate transaction for ${bill.name}`}
                                  value={chosenTxId || ''}
                                  onChange={(e) => setSelectedTxByBill((prev) => ({ ...prev, [bill.id]: e.target.value }))}
                                >
                                  {cands.length > 0
                                    ? cands.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.txDate} · {c.merchant} · {formatINR(c.amount)}
                                      </option>
                                    ))
                                    : bill.candidatePaymentTxIds.map((txId) => (
                                      <option key={txId} value={txId}>Link Tx {txId.slice(0, 8)}…</option>
                                    ))}
                                </Select>
                              ) : null}
                              <Button
                                variant="success"
                                size="sm"
                                onClick={() => payMutation.mutate({ id: bill.id, txId: hasCandidates ? chosenTxId : undefined })}
                                disabled={payMutation.isPending}
                              >
                                {hasCandidates ? 'Confirm Paid' : 'Mark Paid'}
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => skipMutation.mutate(bill.id)} disabled={skipMutation.isPending}>
                                Skip
                              </Button>
                              <Button variant="danger" size="sm" onClick={() => setDeleteId(bill.id)} disabled={deleteMutation.isPending}>
                                Delete
                              </Button>
                            </div>
                          </PermissionGuard>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-card-list tabular">
              {bills.map((bill) => {
                const cands = bill.candidatePayments || [];
                const chosenTxId = selectedTxByBill[bill.id] ?? cands[0]?.id ?? bill.candidatePaymentTxIds?.[0];
                return (
                  <div key={bill.id} className="mobile-card-item">
                    <div className="mobile-card-row">
                      <strong>{bill.name}</strong>
                      <span className="strong">{formatINR(bill.amount)}</span>
                    </div>
                    <div className="mobile-card-row muted">
                      <span>{bill.cadence} · Due {bill.nextDueDate}</span>
                      <StatusPill status={bill.status} label={dueLabel(bill)} />
                    </div>
                    <PermissionGuard permission="bills.manage">
                      <div className="inline-actions">
                        <Button variant="success" size="sm" onClick={() => payMutation.mutate({ id: bill.id, txId: chosenTxId })}>
                          {chosenTxId ? 'Confirm Paid' : 'Mark Paid'}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => skipMutation.mutate(bill.id)}>Skip</Button>
                        <Button variant="danger" size="sm" onClick={() => setDeleteId(bill.id)}>Delete</Button>
                      </div>
                    </PermissionGuard>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>

      <Card className="stack-md">
        <h2 className="card-title">Cadence-Verified Recurring Commitments</h2>
        <p className="muted">Detected from confirmed expense transactions repeating across at least 2 billing cycles.</p>
        {patterns.length === 0 ? (
          <EmptyState message="No recurring spending cadence patterns detected yet." />
        ) : (
          <>
            <div className="table-wrap desktop-table-view tabular">
              <table>
                <thead>
                  <tr><th>Merchant</th><th>Est. Amount</th><th>Cadence</th><th>Occurrences</th><th>Next Expected</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {patterns.map((p) => (
                    <tr key={p.merchant}>
                      <td><strong>{p.merchant}</strong></td>
                      <td className="strong">{formatINR(p.estimatedAmount)}</td>
                      <td>{p.cadence}</td>
                      <td>{p.occurrences} (last {p.lastCharged})</td>
                      <td>{p.nextExpectedDue}</td>
                      <td>
                        {p.trackedAsBill ? (
                          <StatusPill status="confirmed" label="Tracked" />
                        ) : (
                          <PermissionGuard permission="bills.manage">
                            <Button size="sm" variant="ghost" onClick={() => trackPatternAsBill(p)} disabled={createMutation.isPending}>
                              + Track as Bill
                            </Button>
                          </PermissionGuard>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mobile-card-list tabular">
              {patterns.map((p) => (
                <div key={p.merchant} className="mobile-card-item">
                  <div className="mobile-card-row"><strong>{p.merchant}</strong><span className="strong">{formatINR(p.estimatedAmount)}</span></div>
                  <div className="mobile-card-row muted"><span>{p.cadence} · {p.occurrences}x</span><span>Next {p.nextExpectedDue}</span></div>
                  <div>
                    {p.trackedAsBill ? (
                      <StatusPill status="confirmed" label="Tracked" />
                    ) : (
                      <PermissionGuard permission="bills.manage">
                        <Button size="sm" variant="ghost" onClick={() => trackPatternAsBill(p)}>+ Track as Bill</Button>
                      </PermissionGuard>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {deleteId ? (
        <ConfirmDialog
          title="Delete tracked bill?"
          description="This removes the scheduled bill obligation and unlinks any previously matched transaction tag."
          confirmLabel="Delete Bill"
          onCancel={() => setDeleteId(null)}
          onConfirm={() => deleteMutation.mutate(deleteId)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
