import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCreditCard,
  deleteCreditCard,
  getCreditCards,
  recommendCreditCard,
  recordCardPayment,
  updateCreditCard,
  type CardRecommendation,
  type CreditCard,
} from '../../services/api/creditCards';
import { loadReferenceData } from '../../services/api/settings';
import {
  Button,
  Card,
  ConfirmDialog,
  DetailDrawer,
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

interface RewardRateRow {
  category: string;
  ratePct: string;
}

function parseRewardRows(raw?: string): RewardRateRow[] {
  if (!raw) return [{ category: 'DINING', ratePct: '5' }, { category: 'DEFAULT', ratePct: '1' }];
  try {
    const obj = JSON.parse(raw) as Record<string, number>;
    const entries = Object.entries(obj).map(([category, r]) => ({
      category,
      ratePct: String(Number((r * 100).toFixed(2))),
    }));
    return entries.length ? entries : [{ category: 'DEFAULT', ratePct: '1' }];
  } catch {
    return [{ category: 'DEFAULT', ratePct: '1' }];
  }
}

function serializeRewardRows(rows: RewardRateRow[]): string {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const key = r.category.trim().toUpperCase();
    const pct = Number(r.ratePct);
    if (key && Number.isFinite(pct) && pct >= 0) {
      out[key] = Number((pct / 100).toFixed(4));
    }
  }
  return JSON.stringify(out);
}

export function CreditCardsPanel() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CreditCard | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [payCard, setPayCard] = useState<CreditCard | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState('');

  const [cardName, setCardName] = useState('');
  const [bankName, setBankName] = useState('');
  const [holderName, setHolderName] = useState('');
  const [cardNetwork, setCardNetwork] = useState('VISA');
  const [last4, setLast4] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [annualFee, setAnnualFee] = useState('0');
  const [billingCycleDay, setBillingCycleDay] = useState('15');
  const [dueDay, setDueDay] = useState('5');
  const [statementBalance, setStatementBalance] = useState('0');
  const [minDue, setMinDue] = useState('0');
  const [creditLimit, setCreditLimit] = useState('');
  const [accountId, setAccountId] = useState('');
  const [rewardRows, setRewardRows] = useState<RewardRateRow[]>([
    { category: 'DINING', ratePct: '5' },
    { category: 'GROCERIES', ratePct: '3' },
    { category: 'DEFAULT', ratePct: '1' },
  ]);

  const [recCategory, setRecCategory] = useState('DINING');
  const [recAmount, setRecAmount] = useState('1500');
  const [recommendations, setRecommendations] = useState<CardRecommendation[] | null>(null);
  const [loadingRecs, setLoadingRecs] = useState(false);

  const cardsQuery = useQuery({ queryKey: ['credit-cards'], queryFn: getCreditCards });
  const settingsQuery = useQuery({ queryKey: ['reference-data'], queryFn: loadReferenceData });

  const invalidateAll = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['credit-cards'] }),
      client.invalidateQueries({ queryKey: ['net-worth'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
      client.invalidateQueries({ queryKey: ['transactions'] }),
    ]);
  };

  const resetForm = () => {
    setEditing(null);
    setFormOpen(false);
    setCardName('');
    setBankName('');
    setHolderName(settingsQuery.data?.persons?.[0]?.id || 'Household');
    setCardNetwork('VISA');
    setLast4('');
    setExpiryDate('');
    setAnnualFee('0');
    setBillingCycleDay('15');
    setDueDay('5');
    setStatementBalance('0');
    setMinDue('0');
    setCreditLimit('');
    setAccountId('');
    setRewardRows([
      { category: 'DINING', ratePct: '5' },
      { category: 'GROCERIES', ratePct: '3' },
      { category: 'DEFAULT', ratePct: '1' },
    ]);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload: Partial<CreditCard> = {
        cardName: cardName.trim(),
        bankName: bankName.trim(),
        holderName: holderName || settingsQuery.data?.persons?.[0]?.id || 'Household',
        cardNetwork,
        last4: last4.trim(),
        expiryDate: expiryDate.trim() || undefined,
        annualFee: Number(annualFee) || 0,
        billingCycleDay: Number(billingCycleDay) || 15,
        dueDay: dueDay ? Number(dueDay) : undefined,
        statementBalance: Number(statementBalance) || 0,
        minDue: Number(minDue) || 0,
        creditLimit: creditLimit ? Number(creditLimit) : undefined,
        accountId: accountId || undefined,
        status: editing?.status || 'ACTIVE',
        rewardRules: serializeRewardRows(rewardRows),
      };
      return editing ? updateCreditCard(editing.id, payload) : createCreditCard(payload);
    },
    onSuccess: async () => {
      await invalidateAll();
      show(editing ? 'Credit card updated.' : 'Credit card added.');
      resetForm();
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteCreditCard(id),
    onSuccess: async () => {
      setDeleteId(null);
      await invalidateAll();
      show('Credit card removed.');
    },
    onError: (e: Error) => {
      setDeleteId(null);
      show(e.message, 'error');
    },
  });

  const payMut = useMutation({
    mutationFn: () =>
      recordCardPayment(payCard!.id, {
        amount: Number(payAmount),
        sourceAccountId: payAccountId || undefined,
      }),
    onSuccess: async () => {
      setPayCard(null);
      setPayAmount('');
      await invalidateAll();
      show('Card payment recorded & statement balance updated.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const handleRecommend = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setLoadingRecs(true);
      setRecommendations(await recommendCreditCard(recCategory, parseFloat(recAmount) || 1000));
    } catch (err: unknown) {
      show(err instanceof Error ? err.message : 'Failed to fetch recommendation', 'error');
    } finally {
      setLoadingRecs(false);
    }
  };

  if (cardsQuery.isLoading) return <LoadingState label="Loading credit cards..." />;
  if (cardsQuery.isError || !cardsQuery.data) {
    return <ErrorState message="Unable to load credit cards." onRetry={() => cardsQuery.refetch()} />;
  }

  const cards = cardsQuery.data;
  const persons = settingsQuery.data?.persons || [];
  const accounts = settingsQuery.data?.accounts || [];
  const totalDues = cards.reduce((s, c) => s + (Number(c.statementBalance) || 0), 0);
  const totalFees = cards.reduce((s, c) => s + (Number(c.annualFee) || 0), 0);

  const startEdit = (c: CreditCard) => {
    setEditing(c);
    setFormOpen(true);
    setCardName(c.cardName);
    setBankName(c.bankName);
    setHolderName(c.holderName);
    setCardNetwork(c.cardNetwork);
    setLast4(c.last4);
    setExpiryDate(c.expiryDate || '');
    setAnnualFee(String(c.annualFee ?? 0));
    setBillingCycleDay(String(c.billingCycleDay ?? 15));
    setDueDay(String(c.dueDay ?? 5));
    setStatementBalance(String(c.statementBalance ?? 0));
    setMinDue(String(c.minDue ?? 0));
    setCreditLimit(c.creditLimit != null ? String(c.creditLimit) : '');
    setAccountId(c.accountId || '');
    setRewardRows(parseRewardRows(c.rewardRules));
  };

  return (
    <div className="stack-lg">
      <div className="flex-between">
        <span className="muted">Track card statement dues (deducted in Safe-to-Spend) and optimize category rewards.</span>
        <PermissionGuard permission="creditcards.manage">
          <Button onClick={() => { if (formOpen) resetForm(); else { setHolderName(persons[0]?.id || 'Household'); setFormOpen(true); } }}>
            {formOpen ? 'Cancel' : '+ Add Credit Card'}
          </Button>
        </PermissionGuard>
      </div>

      <div className="stat-grid">
        <FinancialSummaryCard eyebrow="Active Cards" value={String(cards.filter((c) => c.status === 'ACTIVE').length)} />
        <FinancialSummaryCard eyebrow="Statement Dues" value={formatINR(totalDues)} tone={totalDues > 0 ? 'warning' : 'positive'} />
        <FinancialSummaryCard eyebrow="Total Annual Fees" value={formatINR(totalFees)} />
      </div>

      <Card className="stack-md">
        <h2 className="card-title">“Which Card to Use?” Checkout Lookup</h2>
        <form onSubmit={handleRecommend} className="form-grid">
          <FormField label="Spending Category">
            <Select value={recCategory} onChange={(e) => setRecCategory(e.target.value)}>
              <option value="DINING">Dining & Restaurants</option>
              <option value="GROCERIES">Groceries & Supermarket</option>
              <option value="SHOPPING">Online & Retail Shopping</option>
              <option value="TRAVEL">Travel & Hotels</option>
              <option value="FUEL">Fuel & Transit</option>
              <option value="UTILITIES">Utilities & Bills</option>
              <option value="DEFAULT">Other / General</option>
            </Select>
          </FormField>
          <FormField label="Purchase Amount (₹)">
            <Input type="number" step="1" value={recAmount} onChange={(e) => setRecAmount(e.target.value)} required />
          </FormField>
          <div style={{ alignSelf: 'end' }}>
            <Button type="submit" disabled={loadingRecs || !cards.length}>
              {loadingRecs ? 'Calculating...' : 'Find Best Card'}
            </Button>
          </div>
        </form>

        {recommendations !== null ? (
          recommendations.length === 0 ? (
            <EmptyState message="No active cards found. Add a card below to get recommendations." />
          ) : (
            <div className="stack-sm tabular">
              {recommendations.map((rec, idx) => (
                <div
                  key={rec.cardId}
                  className="card-sub flex-between"
                  style={idx === 0 ? { borderColor: 'var(--primary)', background: 'var(--primary-soft)' } : undefined}
                >
                  <div>
                    <div className="inline-actions">
                      {idx === 0 ? <StatusPill status="completed" label="Best Choice" /> : null}
                      <strong>{rec.cardName}</strong>
                      <span className="muted">({rec.bankName} •••• {rec.last4})</span>
                    </div>
                    <div className="muted">
                      Holder: {persons.find((p) => p.id === rec.holderName)?.name || rec.holderName} · {rec.reason}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="strong text-positive">{(rec.rewardRate * 100).toFixed(1)}% Return</div>
                    <div className="muted">Est. Reward: {formatINR(rec.estimatedRewardAmount)}</div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : null}
      </Card>

      {formOpen ? (
        <Card className="stack-md">
          <h2 className="card-title">{editing ? `Edit Card: ${editing.cardName}` : 'Add Credit Card'}</h2>
          <form
            className="stack-md"
            onSubmit={(e) => {
              e.preventDefault();
              if (!cardName.trim() || !bankName.trim() || !/^\d{4}$/.test(last4.trim())) {
                show('Enter card name, bank name, and 4-digit last4.', 'error');
                return;
              }
              saveMut.mutate();
            }}
          >
            <div className="form-grid">
              <FormField label="Card Name"><Input value={cardName} onChange={(e) => setCardName(e.target.value)} placeholder="Regalia Gold" required /></FormField>
              <FormField label="Bank Name"><Input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="HDFC Bank" required /></FormField>
              <FormField label="Cardholder">
                <Select value={holderName} onChange={(e) => setHolderName(e.target.value)}>
                  {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  <option value="Household">Household Shared</option>
                </Select>
              </FormField>
              <FormField label="Network">
                <Select value={cardNetwork} onChange={(e) => setCardNetwork(e.target.value)}>
                  <option value="VISA">VISA</option><option value="MASTERCARD">MASTERCARD</option>
                  <option value="RUPAY">RuPay</option><option value="AMEX">Amex</option>
                </Select>
              </FormField>
              <FormField label="Last 4 Digits"><Input maxLength={4} value={last4} onChange={(e) => setLast4(e.target.value)} placeholder="4092" required /></FormField>
              <FormField label="Expiry (MM/YY)"><Input value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} placeholder="12/28" /></FormField>
              <FormField label="Linked Account">
                <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  <option value="">None</option>
                  {accounts.filter((a) => a.accountType === 'CREDIT_CARD').map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Credit Limit (₹)"><Input type="number" step="0.01" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} placeholder="200000" /></FormField>
              <FormField label="Statement Balance (₹)"><Input type="number" step="0.01" value={statementBalance} onChange={(e) => setStatementBalance(e.target.value)} /></FormField>
              <FormField label="Minimum Due (₹)"><Input type="number" step="0.01" value={minDue} onChange={(e) => setMinDue(e.target.value)} /></FormField>
              <FormField label="Due Day (1-31)"><Input type="number" min={1} max={31} value={dueDay} onChange={(e) => setDueDay(e.target.value)} /></FormField>
              <FormField label="Annual Fee (₹)"><Input type="number" step="0.01" value={annualFee} onChange={(e) => setAnnualFee(e.target.value)} /></FormField>
            </div>

            <div className="stack-sm">
              <div className="flex-between">
                <span className="field-label">Reward Multipliers (%)</span>
                <Button variant="ghost" size="sm" onClick={() => setRewardRows([...rewardRows, { category: 'TRAVEL', ratePct: '2' }])}>
                  + Add Category Rate
                </Button>
              </div>
              {rewardRows.map((row, idx) => (
                <div key={idx} className="inline-actions">
                  <Select
                    value={row.category}
                    onChange={(e) => setRewardRows(rewardRows.map((r, i) => (i === idx ? { ...r, category: e.target.value } : r)))}
                  >
                    <option value="DINING">DINING</option>
                    <option value="GROCERIES">GROCERIES</option>
                    <option value="SHOPPING">SHOPPING</option>
                    <option value="TRAVEL">TRAVEL</option>
                    <option value="FUEL">FUEL</option>
                    <option value="UTILITIES">UTILITIES</option>
                    <option value="DEFAULT">DEFAULT</option>
                  </Select>
                  <Input
                    type="number"
                    step="0.1"
                    value={row.ratePct}
                    onChange={(e) => setRewardRows(rewardRows.map((r, i) => (i === idx ? { ...r, ratePct: e.target.value } : r)))}
                    placeholder="% return"
                  />
                  <Button variant="ghost" size="sm" onClick={() => setRewardRows(rewardRows.filter((_, i) => i !== idx))}>✕</Button>
                </div>
              ))}
            </div>

            <div className="inline-actions" style={{ justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={resetForm}>Cancel</Button>
              <Button type="submit" disabled={saveMut.isPending}>{saveMut.isPending ? 'Saving...' : editing ? 'Update Card' : 'Save Card'}</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        <h2 className="card-title">Card Portfolio ({cards.length})</h2>
        {cards.length === 0 ? (
          <EmptyState message="No credit cards configured yet. Click + Add Credit Card above to start tracking rewards & dues." />
        ) : (
          <>
            <div className="table-wrap desktop-table-view tabular">
              <table>
                <thead>
                  <tr><th>Card</th><th>Holder</th><th>Statement Due</th><th>Due Day</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {cards.map((card) => (
                    <tr key={card.id}>
                      <td>
                        <strong>{card.cardName}</strong>
                        <div className="muted">{card.bankName} · {card.cardNetwork} •••• {card.last4}</div>
                      </td>
                      <td>{persons.find((p) => p.id === card.holderName)?.name || card.holderName}</td>
                      <td>
                        <strong>{formatINR(card.statementBalance ?? 0)}</strong>
                        {card.creditLimit ? <div className="muted">Limit {formatINR(card.creditLimit, 0)}</div> : null}
                      </td>
                      <td>{card.dueDay ? `Day ${card.dueDay}` : '—'}</td>
                      <td><StatusPill status={card.status} /></td>
                      <td className="inline-actions">
                        <PermissionGuard permission="creditcards.manage">
                          <Button variant="success" size="sm" onClick={() => { setPayCard(card); setPayAmount(String(card.statementBalance ?? 0)); }}>
                            Pay
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => startEdit(card)}>Edit</Button>
                          <Button variant="danger" size="sm" onClick={() => setDeleteId(card.id)}>Delete</Button>
                        </PermissionGuard>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mobile-card-list tabular">
              {cards.map((card) => (
                <div key={card.id} className="mobile-card-item">
                  <div className="mobile-card-row"><strong>{card.cardName} (•••• {card.last4})</strong><StatusPill status={card.status} /></div>
                  <div className="mobile-card-row muted"><span>Due: {formatINR(card.statementBalance ?? 0)}</span><span>{card.dueDay ? `Day ${card.dueDay}` : 'No due day'}</span></div>
                  <PermissionGuard permission="creditcards.manage">
                    <div className="inline-actions">
                      <Button variant="success" size="sm" onClick={() => { setPayCard(card); setPayAmount(String(card.statementBalance ?? 0)); }}>Pay</Button>
                      <Button variant="ghost" size="sm" onClick={() => startEdit(card)}>Edit</Button>
                      <Button variant="danger" size="sm" onClick={() => setDeleteId(card.id)}>Delete</Button>
                    </div>
                  </PermissionGuard>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      <DetailDrawer open={Boolean(payCard)} title={`Record Payment · ${payCard?.cardName || ''}`} onClose={() => setPayCard(null)}>
        {payCard ? (
          <div className="stack-md">
            <p className="muted">Records a CC_PAYMENT transfer (excluded from Expenses) and reduces your card statement balance.</p>
            <FormField label="Payment Amount (₹)">
              <Input type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </FormField>
            <FormField label="Paid From Account">
              <Select value={payAccountId} onChange={(e) => setPayAccountId(e.target.value)}>
                <option value="">Select Bank Account (optional)</option>
                {accounts.filter((a) => a.accountType !== 'CREDIT_CARD').map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </FormField>
            <Button onClick={() => Number(payAmount) > 0 && payMut.mutate()} disabled={payMut.isPending || Number(payAmount) <= 0}>
              {payMut.isPending ? 'Recording...' : 'Confirm Payment'}
            </Button>
          </div>
        ) : null}
      </DetailDrawer>

      {deleteId ? (
        <ConfirmDialog
          title="Remove credit card?"
          description="This removes the credit card metadata and reward rules from your portfolio."
          confirmLabel="Remove Card"
          onCancel={() => setDeleteId(null)}
          onConfirm={() => deleteMut.mutate(deleteId)}
        />
      ) : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
