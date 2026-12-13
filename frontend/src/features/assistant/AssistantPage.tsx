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
import {
  Badge,
  Button,
  Card,
  DetailDrawer,
  EmptyState,
  PageTitle,
  Toast,
} from '../../components/common/ui';
import { Input } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import type { RagAppliedScope, RagChartData, RagCitations, RagMetricItem } from '../../types/domain';
import { formatINR } from '../../utils/format';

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
  routeType?: string;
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

  useEffect(() => {
    if (skipReloadRef.current) {
      skipReloadRef.current = false;
      return;
    }
    getConversationMessages(conversationId)
      .then((rows) => {
        setHistory(
          rows.map((r) => ({
            id: r.id,
            role: r.role === 'USER' ? 'USER' : 'ASSISTANT',
            content: r.content,
            routeType: r.routeType,
            degradedMode: r.degradedMode,
            appliedScope: r.appliedScope,
            metrics: r.metrics,
            citations: r.citations,
            chart: r.chart,
          })),
        );
      })
      .catch(() => {});
  }, [conversationId]);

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
          routeType: data.routeType,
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
    <div className="stack-lg narrow">
      <PageTitle
        title="AI Financial Assistant"
        description="Evidence-grounded Q&A powered by deterministic BigDecimal calculations and indexed statements/receipts. Never invents figures."
        actions={
          <Button
            variant="ghost"
            onClick={() => {
              const id = resetConversationId();
              setConversationId(id);
              setHistory([]);
            }}
          >
            New Conversation
          </Button>
        }
      />

      <Card className="stack-md">
        <div className="eyebrow">Suggested Questions</div>
        <div className="chip-row">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" className="cite-pill" onClick={() => submit(s)} disabled={ask.isPending}>
              {s}
            </button>
          ))}
        </div>

        <div className="stack-md" style={{ maxHeight: '520px', overflowY: 'auto', padding: '4px 0' }}>
          {history.length === 0 ? (
            <EmptyState message="Ask any question about your spending, budgets, net worth, goals, recurring bills, or imported documents." />
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="card-sub"
                style={
                  item.role === 'USER'
                    ? { background: 'var(--primary-soft)', borderColor: 'var(--primary-border)' }
                    : undefined
                }
              >
                <div className="flex-between" style={{ marginBottom: '6px' }}>
                  <strong>{item.role === 'USER' ? 'You' : 'Finance AI'}</strong>
                  {item.appliedScope ? (
                    <Badge>
                      {item.routeType} · {item.appliedScope.periodLabel}
                      {item.degradedMode ? ' · Deterministic' : ''}
                    </Badge>
                  ) : null}
                </div>
                <div style={{ whiteSpace: 'pre-wrap' }}>{item.content}</div>

                {item.metrics?.length ? (
                  <div className="grid-3 tabular" style={{ marginTop: '12px' }}>
                    {item.metrics.map((m) => (
                      <div key={m.key} className="card" style={{ padding: '10px 12px' }}>
                        <div className="eyebrow">{m.label}</div>
                        <div className="strong" style={{ fontSize: '15px', marginTop: '4px' }}>
                          {m.currency === 'INR' ? `₹${m.value}` : `${m.value} ${m.currency}`}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {item.chart && item.chart.kind !== 'NONE' && item.chart.series.length ? (
                  <div className="bars tabular" style={{ marginTop: '12px' }}>
                    {(() => {
                      const max = Math.max(1, ...item.chart.series.map((p) => p.value));
                      return item.chart.series.map((pt) => (
                        <div key={pt.label} className="bar-row">
                          <span>{pt.label}</span>
                          <div className="bar-track">
                            <div className="bar-fill" style={{ width: `${(pt.value / max) * 100}%` }} />
                          </div>
                          <strong>{formatINR(pt.value)}</strong>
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
                      Inspect Evidence ({item.citations.transactions.length} tx, {item.citations.documents.length} doc)
                    </button>
                    {item.citations.transactions.length > 0 ? (
                      <Link
                        to={`/transactions?ids=${encodeURIComponent(item.citations.transactions.map((t) => t.id).join(','))}`}
                        className="cite-pill"
                      >
                        Open in Ledger →
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>

        <div className="ask-row">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="Ask about spending, FY salary, budgets, net worth, bills due, or statements..."
            aria-label="Financial question"
          />
          <Button onClick={() => submit()} disabled={ask.isPending}>
            {ask.isPending ? 'Analyzing...' : 'Ask'}
          </Button>
        </div>
      </Card>

      <DetailDrawer open={Boolean(evidenceOpen)} title="Grounded Evidence & Sources" onClose={() => setEvidenceOpen(null)}>
        {evidenceOpen ? (
          <div className="stack-md">
            <div>
              <div className="section-heading">
                <h3>Supporting Transactions ({evidenceOpen.transactions.length})</h3>
                {evidenceOpen.transactions.length > 0 ? (
                  <Link
                    to={`/transactions?ids=${encodeURIComponent(evidenceOpen.transactions.map((t) => t.id).join(','))}`}
                    onClick={() => setEvidenceOpen(null)}
                  >
                    Filter All in Ledger →
                  </Link>
                ) : null}
              </div>
              {evidenceOpen.transactions.length ? (
                <div className="stack-sm">
                  {evidenceOpen.transactions.map((tx) => (
                    <button
                      key={tx.id}
                      type="button"
                      className="card-sub tabular"
                      style={{ textAlign: 'left', width: '100%' }}
                      onClick={() => {
                        setEvidenceOpen(null);
                        navigate(`/transactions?txId=${encodeURIComponent(tx.id)}`);
                      }}
                    >
                      <div className="flex-between">
                        <strong>{tx.merchant}</strong>
                        <strong>₹{tx.amount}</strong>
                      </div>
                      <div className="muted">{tx.txDate} · {tx.type} · {tx.categoryName || 'Uncategorized'}</div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="muted">No individual transaction citations attached.</p>
              )}
            </div>

            <div>
              <div className="section-heading">
                <h3>Retrieved Documents ({evidenceOpen.documents.length})</h3>
                {evidenceOpen.documents.length > 0 ? (
                  <Link to="/transactions?tab=sources" onClick={() => setEvidenceOpen(null)}>
                    View Sources →
                  </Link>
                ) : null}
              </div>
              {evidenceOpen.documents.length ? (
                <div className="stack-sm">
                  {evidenceOpen.documents.map((doc) => (
                    <div key={doc.chunkId} className="card-sub">
                      <div className="flex-between">
                        <strong>{doc.sourceProvider} · {doc.documentType}</strong>
                        <Badge>Score {doc.score}</Badge>
                      </div>
                      <div className="muted" style={{ marginTop: '4px' }}>{doc.snippet}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">No document excerpts attached.</p>
              )}
            </div>
          </div>
        ) : null}
      </DetailDrawer>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
