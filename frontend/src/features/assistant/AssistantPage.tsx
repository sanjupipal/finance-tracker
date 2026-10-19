import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { askAssistant } from '../../services/api/chat';
import { getBriefing, getSubscriptions, BriefingResponse, SubscriptionView } from '../../services/api/subscriptions';
import { Button, Card, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { Input } from '../../components/common/FormInput';
import { useToast } from '../../hooks';

const schema = z.string().trim().min(1, 'Ask a question first.');

export function AssistantPage() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [yearMonth, setYearMonth] = useState('2026-09');
  const { toast, show, clear } = useToast();

  const ask = useMutation({
    mutationFn: askAssistant,
    onSuccess: (data) => setAnswer(data.answer),
    onError: (e: Error) => show(e.message, 'error'),
  });

  const briefingQuery = useQuery({
    queryKey: ['briefing', yearMonth],
    queryFn: () => getBriefing(yearMonth),
  });

  const subscriptionsQuery = useQuery({
    queryKey: ['subscriptions'],
    queryFn: getSubscriptions,
  });

  const submit = () => {
    const parsed = schema.safeParse(question);
    if (!parsed.success) {
      show(parsed.error.issues[0]?.message || 'Enter a question.', 'error');
      return;
    }
    ask.mutate(parsed.data);
  };

  return (
    <div className="stack-lg">
      <PageTitle title="AI Assistant & Financial Health" />

      <Card>
        <h3 className="section-title">Ask AI Assistant</h3>
        <div className="ask-row">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="Ask about summaries, categories, transactions..."
            aria-label="Financial question"
          />
          <Button onClick={submit} disabled={ask.isPending}>
            {ask.isPending ? 'Thinking...' : 'Ask'}
          </Button>
        </div>
        {ask.isPending ? <div className="thinking">Thinking...</div> : null}
        {answer ? <div className="answer-box mt-3">{answer}</div> : null}
        <p className="hint mt-2">Try: “What is my summary for 2026-09?” or “Show category spending”</p>
      </Card>

      <Card>
        <div className="flex-between mb-4">
          <h3 className="section-title">Weekly Financial Health Briefing</h3>
          <div className="inline-form">
            <label className="text-sm font-medium">Month:</label>
            <Input
              type="month"
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value || '2026-09')}
            />
          </div>
        </div>

        {briefingQuery.isLoading ? (
          <LoadingState />
        ) : briefingQuery.isError || !briefingQuery.data ? (
          <ErrorState message="Unable to load financial briefing." onRetry={() => briefingQuery.refetch()} />
        ) : (
          <div className="stack-md">
            {(() => {
              const b: BriefingResponse = briefingQuery.data;
              return (
                <>
                  <div className="grid-3">
                    <div className="card-sub">
                      <div className="muted">Income</div>
                      <div className="text-xl font-bold">₹{b.summary.income.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                    </div>
                    <div className="card-sub">
                      <div className="muted">Expense</div>
                      <div className="text-xl font-bold text-red-600">₹{b.summary.expense.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                    </div>
                    <div className="card-sub">
                      <div className="muted">Savings Rate</div>
                      <div className="text-xl font-bold text-green-600">{b.summary.savingsRate.toFixed(1)}%</div>
                    </div>
                  </div>

                  <div className="card-sub mt-4">
                    <strong>Emergency Fund Runway:</strong>{' '}
                    <span className="text-lg font-semibold">{b.runway.runwayMonths.toFixed(1)} months</span>
                    <span className="muted ml-2">(₹{b.runway.liquidAssets.toLocaleString('en-IN')} liquid reserves)</span>
                  </div>

                  <div className="mt-4">
                    <h4 className="font-semibold mb-2">Category Spend Breakdown</h4>
                    <div className="stack-sm">
                      {b.breakdown.map((cat, idx) => (
                        <div key={idx} className="flex-between text-sm py-1 border-b">
                          <span>{cat.categoryName || cat.name || 'Category'}</span>
                          <span className="font-semibold">₹{cat.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </Card>

      <Card>
        <h3 className="section-title">Detected Recurring Subscriptions & Bills</h3>
        {subscriptionsQuery.isLoading ? (
          <LoadingState />
        ) : subscriptionsQuery.isError || !subscriptionsQuery.data ? (
          <ErrorState message="Unable to load subscriptions." onRetry={() => subscriptionsQuery.refetch()} />
        ) : subscriptionsQuery.data.length === 0 ? (
          <div className="empty-state">No recurring subscriptions detected yet.</div>
        ) : (
          <div className="stack-sm">
            {subscriptionsQuery.data.map((sub: SubscriptionView, idx: number) => (
              <div key={idx} className="flex-between p-3 bg-slate-50 rounded border">
                <div>
                  <strong>{sub.merchant}</strong>
                  <div className="muted text-sm">{sub.occurrences} occurrences detected • Last charged: {sub.lastCharged}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-lg">₹{sub.monthlyAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                  <div className="muted text-xs">Estimated Monthly</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
