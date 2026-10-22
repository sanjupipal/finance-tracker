import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getCreditCards, createCreditCard, deleteCreditCard, recommendCreditCard, CreditCard, CardRecommendation } from '../../services/api/creditCards';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { useToast } from '../../hooks';

export function CreditCardsPage() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const [showAddModal, setShowAddModal] = useState(false);

  // Form state
  const [cardName, setCardName] = useState('');
  const [bankName, setBankName] = useState('');
  const [holderName, setHolderName] = useState('P01');
  const [cardNetwork, setCardNetwork] = useState('VISA');
  const [last4, setLast4] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [annualFee, setAnnualFee] = useState('0.00');
  const [billingCycleDay, setBillingCycleDay] = useState('15');
  const [rewardRules, setRewardRules] = useState('{"DINING": 0.05, "GROCERIES": 0.03, "DEFAULT": 0.01}');

  // Recommendation widget state
  const [recCategory, setRecCategory] = useState('DINING');
  const [recAmount, setRecAmount] = useState('1500');
  const [recommendations, setRecommendations] = useState<CardRecommendation[] | null>(null);
  const [loadingRecs, setLoadingRecs] = useState(false);

  const cardsQuery = useQuery({ queryKey: ['credit-cards'], queryFn: getCreditCards });

  const createMutation = useMutation({
    mutationFn: (newCard: Partial<CreditCard>) => createCreditCard(newCard),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['credit-cards'] });
      show('Credit card added successfully.');
      setShowAddModal(false);
      setCardName('');
      setBankName('');
      setLast4('');
      setExpiryDate('');
      setAnnualFee('0.00');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteCreditCard(id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['credit-cards'] });
      show('Credit card removed.');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const handleRecommend = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoadingRecs(true);
      const res = await recommendCreditCard(recCategory, parseFloat(recAmount) || 1000);
      setRecommendations(res);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to fetch recommendation';
      show(message, 'error');
    } finally {
      setLoadingRecs(false);
    }
  };

  if (cardsQuery.isLoading) return <LoadingState />;
  if (cardsQuery.isError || !cardsQuery.data) return <ErrorState message="Unable to load credit cards." onRetry={() => cardsQuery.refetch()} />;

  const cards = cardsQuery.data;
  const totalAnnualFees = cards.reduce((sum, c) => sum + (Number(c.annualFee) || 0), 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardName || !bankName || !last4) {
      show('Please fill in card name, bank, and last 4 digits.', 'error');
      return;
    }
    createMutation.mutate({
      cardName,
      bankName,
      holderName,
      cardNetwork,
      last4,
      expiryDate,
      annualFee: parseFloat(annualFee) || 0,
      billingCycleDay: parseInt(billingCycleDay, 10) || 1,
      status: 'ACTIVE',
      rewardRules,
    });
  };

  return (
    <div className="stack-lg">
      <div className="flex-between">
        <PageTitle title="Credit Card Portfolio & Rewards" />
        <Button onClick={() => setShowAddModal(!showAddModal)}>
          {showAddModal ? 'Cancel' : '+ Add Credit Card'}
        </Button>
      </div>

      <div className="grid-2">
        <Card>
          <div className="text-sm text-muted">Active Cards</div>
          <div className="text-2xl font-bold mt-1">{cards.filter(c => c.status === 'ACTIVE').length}</div>
        </Card>
        <Card>
          <div className="text-sm text-muted">Total Annual Fees</div>
          <div className="text-2xl font-bold mt-1">₹{totalAnnualFees.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
        </Card>
      </div>

      {/* Which Card to Use Lookup Widget */}
      <Card>
        <div className="section-heading mb-3">
          <h3>⚡ "Which Card to Use?" Checkout Lookup</h3>
        </div>
        <p className="muted mb-4">
          Select a spending category and purchase amount to find out which active credit card in your portfolio yields the highest reward return.
        </p>
        <form onSubmit={handleRecommend} className="grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', alignItems: 'flex-end' }}>
          <div>
            <label className="block text-sm font-medium mb-1">Spending Category</label>
            <select
              className="w-full p-2 border rounded"
              value={recCategory}
              onChange={(e) => setRecCategory(e.target.value)}
            >
              <option value="DINING">Dining & Restaurants</option>
              <option value="GROCERIES">Groceries & Supermarket</option>
              <option value="SHOPPING">Online & Retail Shopping</option>
              <option value="TRAVEL">Travel & Hotels</option>
              <option value="FUEL">Fuel & Transit</option>
              <option value="UTILITIES">Utilities & Bills</option>
              <option value="DEFAULT">Other / General</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Purchase Amount (₹)</label>
            <input
              type="number"
              step="1.00"
              className="w-full p-2 border rounded"
              value={recAmount}
              onChange={(e) => setRecAmount(e.target.value)}
              required
            />
          </div>
          <div>
            <Button type="submit" disabled={loadingRecs || !cards.length}>
              {loadingRecs ? 'Calculating...' : 'Find Best Card'}
            </Button>
          </div>
        </form>

        {recommendations !== null && (
          <div className="mt-4 pt-4 border-t">
            <h4 className="font-semibold mb-3">Recommended Cards for {recCategory} (₹{recAmount})</h4>
            {recommendations.length === 0 ? (
              <p className="text-muted text-sm">No active cards found. Add a card to get recommendations.</p>
            ) : (
              <div className="stack-sm">
                {recommendations.map((rec, idx) => (
                  <div key={rec.cardId} className={`p-3 rounded border flex-between ${idx === 0 ? 'bg-blue-50 border-blue-200' : 'bg-gray-50'}`}>
                    <div>
                      <div className="flex items-center gap-2">
                        {idx === 0 && <span className="status-pill bg-green-100 text-green-800 font-bold">Best Choice</span>}
                        <strong>{rec.cardName}</strong> ({rec.bankName} •••• {rec.last4})
                      </div>
                      <div className="text-xs text-muted mt-1">Holder: {rec.holderName} • {rec.reason}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-primary">{(rec.rewardRate * 100).toFixed(1)}% Return</div>
                      <div className="text-xs text-green-700 font-medium">Est. Reward: ₹{rec.estimatedRewardAmount.toFixed(2)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {showAddModal && (
        <Card>
          <h3 className="mb-4">Add New Credit Card</h3>
          <form onSubmit={handleSubmit} className="stack-md">
            <div className="grid-2">
              <div>
                <label className="block text-sm font-medium mb-1">Card Name</label>
                <input
                  type="text"
                  className="w-full p-2 border rounded"
                  placeholder="e.g. Regalia Gold"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Bank Name</label>
                <input
                  type="text"
                  className="w-full p-2 border rounded"
                  placeholder="e.g. HDFC Bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid-2">
              <div>
                <label className="block text-sm font-medium mb-1">Cardholder</label>
                <select
                  className="w-full p-2 border rounded"
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                >
                  <option value="P01">P01</option>
                  <option value="P02">P02</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Card Network</label>
                <select
                  className="w-full p-2 border rounded"
                  value={cardNetwork}
                  onChange={(e) => setCardNetwork(e.target.value)}
                >
                  <option value="VISA">VISA</option>
                  <option value="MASTERCARD">MASTERCARD</option>
                  <option value="RUPAY">RuPay</option>
                  <option value="AMEX">Amex</option>
                </select>
              </div>
            </div>

            <div className="grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
              <div>
                <label className="block text-sm font-medium mb-1">Last 4 Digits</label>
                <input
                  type="text"
                  maxLength={4}
                  className="w-full p-2 border rounded"
                  placeholder="4092"
                  value={last4}
                  onChange={(e) => setLast4(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Expiry Date</label>
                <input
                  type="text"
                  className="w-full p-2 border rounded"
                  placeholder="12/28"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Billing Cycle Day</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  className="w-full p-2 border rounded"
                  value={billingCycleDay}
                  onChange={(e) => setBillingCycleDay(e.target.value)}
                />
              </div>
            </div>

            <div className="grid-2">
              <div>
                <label className="block text-sm font-medium mb-1">Annual Fee (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  className="w-full p-2 border rounded"
                  value={annualFee}
                  onChange={(e) => setAnnualFee(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Reward Rules (JSON)</label>
                <input
                  type="text"
                  className="w-full p-2 border rounded font-mono text-sm"
                  value={rewardRules}
                  onChange={(e) => setRewardRules(e.target.value)}
                />
              </div>
            </div>

            <div className="flex gap-2 justify-end">
              <Button type="button" variant="dark" onClick={() => setShowAddModal(false)}>Cancel</Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Saving...' : 'Save Credit Card'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card>
        <div className="section-heading mb-3">
          <h3>Household Credit Cards Portfolio</h3>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Card Name</th>
                <th>Bank</th>
                <th>Holder</th>
                <th>Network & Last 4</th>
                <th>Billing Day</th>
                <th>Annual Fee</th>
                <th>Reward Rules</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.cardName}</strong></td>
                  <td>{c.bankName}</td>
                  <td><span className="status-pill">{c.holderName}</span></td>
                  <td>{c.cardNetwork} •••• {c.last4}</td>
                  <td>Day {c.billingCycleDay || '—'}</td>
                  <td>₹{Number(c.annualFee).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                  <td><code className="text-xs">{c.rewardRules || '—'}</code></td>
                  <td>
                    <button
                      onClick={() => {
                        if (confirm(`Remove ${c.cardName}?`)) {
                          deleteMutation.mutate(c.id);
                        }
                      }}
                      className="text-red-600 hover:underline text-sm font-medium"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!cards.length ? <EmptyState message="No credit cards added yet. Click '+ Add Credit Card' to start." /> : null}
        </div>
      </Card>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
