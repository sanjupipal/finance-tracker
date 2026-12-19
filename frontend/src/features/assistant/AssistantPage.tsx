import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { useAssistant } from '../../context/AssistantContext';
import {
  askWidget,
  getConversationMessages,
  getStoredConversationId,
  resetConversationId,
} from '../../services/api/chat';
import { Badge, Card, DetailDrawer, EmptyState, PageTitle, Toast } from '../../components/common/ui';
import { Input } from '../../components/common/FormInput';
import { Button } from '../../components/ui/Button';
import { InlineAlert } from '../../components/ui/Feedback';
import { labelFor } from '../../components/ui/StatusPill';
import { useToast } from '../../hooks';
import type { RagAppliedScope, RagChartData, RagCitations, RagMetricItem } from '../../types/domain';
import { formatAmount } from '../../lib/format/amount';
import { formatShortDate } from '../../lib/format/date';
import { periodLabel } from '../dashboard/periodText';

/** The API sends money as strings; anything that is not a number is shown as received. */
function rupees(value: string): string {
  const amount = Number(value);
  return value.trim() !== '' && Number.isFinite(amount) ? formatAmount(amount, { precision: 'paise' }) : `₹${value}`;
}

const ledgerLink = (transactions: RagCitations['transactions']) =>
  `/transactions?ids=${encodeURIComponent(transactions.map((t) => t.id).join(','))}`;

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

const schema = z.string().trim().min(1, 'Ask a question first.');

const SUGGESTIONS = [
  'Where did I spend the most this month?',
  'Compare my spending with last month',
  'What are my largest expenses this month?',
  'How am I doing on my budgets?',
  'Which subscriptions are recurring?',
  'What is my current net worth?',
  'Which bills are due in the next 15 days?',
  'Find all transactions related to travel',
];

interface ChatEntry {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  degradedMode?: boolean;
  appliedScope?: RagAppliedScope;
  metrics?: RagMetricItem[];
  citations?: RagCitations;
  chart?: RagChartData;
}

export function AssistantPage() {
  const navigate = useNavigate();
  const { uiContext } = useAssistant();
  const [conversationId, setConversationId] = useState(() => getStoredConversationId());
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<ChatEntry[]>([]);
  const [evidenceOpen, setEvidenceOpen] = useState<RagCitations | null>(null);
  const { toast, show, clear } = useToast();
  const skipReloadRef = useRef(false);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (skipReloadRef.current) {
      skipReloadRef.current = false;
      return;
    }
    setHistoryFailed(false);
    getConversationMessages(conversationId)
      .then((rows) => {
        setHistory(
          rows.map((r) => ({
            id: r.id,
            role: r.role === 'USER' ? 'USER' : 'ASSISTANT',
            content: r.content,
            degradedMode: r.degradedMode,
            appliedScope: r.appliedScope,
            metrics: r.metrics,
            citations: r.citations,
            chart: r.chart,
          })),
        );
      })
      .catch(() => setHistoryFailed(true));
  }, [conversationId, reload]);

  const ask = useMutation({
    mutationFn: (q: string) => askWidget(q, uiContext),
    onSuccess: (data, asked) => {
      if (data.conversationId && data.conversationId !== conversationId) {
        skipReloadRef.current = true;
        setConversationId(data.conversationId);
      }
      const text = data.success
        ? data.response || ''
        : data.errorMessage || 'Unable to process question.';
      setHistory((prev) => [
        ...prev,
        { id: `${Date.now()}-u`, role: 'USER', content: asked },
        {
          id: `${Date.now()}-a`,
          role: 'ASSISTANT',
          content: text,
          degradedMode: data.degradedMode,
          appliedScope: data.appliedScope,
          metrics: data.metrics,
          citations: data.citations,
          chart: data.chart,
        },
      ]);
      setQuestion('');
    },
    onError: (e: Error) => show(e.message, 'error'),
  });

  const submit = (promptText?: string) => {
    const q = promptText ?? question;
    const parsed = schema.safeParse(q);
    if (!parsed.success) {
      show(parsed.error.issues[0]?.message || 'Enter a question.', 'error');
      return;
    }
    ask.mutate(parsed.data);
  };

  return (
    <div className="stack-lg narrow assistant-page">
      <PageTitle
        title="Assistant"
        description="Ask about your spending, budgets, bills and net worth. Figures come from your ledger."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              const id = resetConversationId();
              setConversationId(id);
              setHistory([]);
            }}
          >
            New conversation
          </Button>
        }
      />

      <Card className="stack-md">
        <h2 className="eyebrow">Suggested Questions</h2>
        <div className="chip-row">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" className="cite-pill" onClick={() => submit(s)} disabled={ask.isPending}>
              {s}
            </button>
          ))}
        </div>

        {historyFailed ? (
          <InlineAlert
            variant="error"
            action={<Button variant="secondary" onClick={() => setReload((n) => n + 1)}>Retry</Button>}
          >
            Couldn&apos;t load earlier messages.
          </InlineAlert>
        ) : null}

        <div className="assistant-log stack-md" role="log" aria-label="Conversation" tabIndex={0}>
          {history.length === 0 ? (
            <EmptyState message="Ask a question, or pick one above." />
          ) : (
            history.map((item) => (
              <div key={item.id} className={`card-sub assistant-message ${item.role === 'USER' ? 'assistant-question' : ''}`}>
                <div className="flex-between">
                  <strong>{item.role === 'USER' ? 'You' : 'Assistant'}</strong>
                  {item.appliedScope ? (
                    <Badge>
                      {periodLabel({ label: item.appliedScope.periodLabel })}
                      {item.degradedMode ? ' · Answered without AI' : ''}
                    </Badge>
                  ) : null}
                </div>
                <div className="assistant-text">{item.content}</div>

                {item.metrics?.length ? (
                  <div className="grid-3 tabular">
                    {item.metrics.map((m) => (
                      <div key={m.key} className="assistant-metric">
                        <div className="eyebrow">{m.label}</div>
                        <div className="strong">
                          {m.currency === 'INR' ? rupees(m.value) : `${m.value} ${m.currency}`}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {item.chart && item.chart.kind !== 'NONE' && item.chart.series.length ? (
                  <div className="bars tabular">
                    {(() => {
                      const max = Math.max(1, ...item.chart.series.map((p) => p.value));
                      return item.chart.series.map((pt) => (
                        <div key={pt.label} className="bar-row">
                          <span>{pt.label}</span>
                          <div className="bar-track" aria-hidden="true">
                            <div className="bar-fill" style={{ width: `${(pt.value / max) * 100}%` }} />
                          </div>
                          <strong>{formatAmount(pt.value, { precision: 'paise' })}</strong>
                        </div>
                      ));
                    })()}
                  </div>
                ) : null}

                {item.citations && (item.citations.transactions.length > 0 || item.citations.documents.length > 0) ? (
                  <div className="chip-row">
                    <button
                      type="button"
                      className="cite-pill"
                      onClick={() => setEvidenceOpen(item.citations || null)}
                    >
                      Show sources ({count(item.citations.transactions.length, 'transaction')},{' '}
                      {count(item.citations.documents.length, 'document')})
                    </button>
                    {item.citations.transactions.length > 0 ? (
                      <Link to={ledgerLink(item.citations.transactions)} className="cite-pill">
                        Open in Transactions →
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>

        <form
          className="ask-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!ask.isPending) submit();
          }}
        >
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about spending, budgets or bills"
            aria-label="Financial question"
          />
          <Button type="submit" loading={ask.isPending}>
            {ask.isPending ? 'Working...' : 'Ask'}
          </Button>
        </form>
      </Card>

      <DetailDrawer open={Boolean(evidenceOpen)} title="Sources" onClose={() => setEvidenceOpen(null)}>
        {evidenceOpen ? (
          <div className="stack-md">
            <div>
              <div className="section-heading">
                <h3>Transactions ({evidenceOpen.transactions.length})</h3>
                {evidenceOpen.transactions.length > 0 ? (
                  <Link to={ledgerLink(evidenceOpen.transactions)} onClick={() => setEvidenceOpen(null)}>
                    Show all in Transactions →
                  </Link>
                ) : null}
              </div>
              {evidenceOpen.transactions.length ? (
                <div className="stack-sm">
                  {evidenceOpen.transactions.map((tx) => (
                    <button
                      key={tx.id}
                      type="button"
                      className="card-sub tabular assistant-source"
                      onClick={() => {
                        setEvidenceOpen(null);
                        navigate(`/transactions?txId=${encodeURIComponent(tx.id)}`);
                      }}
                    >
                      <div className="flex-between">
                        <strong>{tx.merchant}</strong>
                        <strong>{rupees(tx.amount)}</strong>
                      </div>
                      <div className="muted">
                        {formatShortDate(tx.txDate)} · {labelFor(tx.type)} · {tx.categoryName || 'Uncategorized'}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="muted">No transactions were used.</p>
              )}
            </div>

            <div>
              <div className="section-heading">
                <h3>Documents ({evidenceOpen.documents.length})</h3>
                {evidenceOpen.documents.length > 0 ? (
                  <Link to="/transactions?tab=sources" onClick={() => setEvidenceOpen(null)}>
                    View Import & sources →
                  </Link>
                ) : null}
              </div>
              {evidenceOpen.documents.length ? (
                <div className="stack-sm">
                  {evidenceOpen.documents.map((doc) => (
                    <div key={doc.chunkId} className="card-sub">
                      <strong>{labelFor(doc.sourceProvider)} · {labelFor(doc.documentType)}</strong>
                      <div className="muted">{doc.snippet}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">No documents were used.</p>
              )}
            </div>
          </div>
        ) : null}
      </DetailDrawer>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
