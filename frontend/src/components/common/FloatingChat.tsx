import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAssistant } from '../../context/AssistantContext';
import {
  askWidget,
  getConversationMessages,
  getStoredConversationId,
  resetConversationId,
} from '../../services/api/chat';
import { Drawer } from '../ui/Dialog';
import { ChatIcon } from '../ui/icons';
import type { RagAppliedScope, RagCitations, RagMetricItem } from '../../types/domain';

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'assistant' | 'typing';
  routeType?: string;
  appliedScope?: RagAppliedScope;
  metrics?: RagMetricItem[];
  citations?: RagCitations;
}

const WELCOME: Message = {
  id: 'welcome',
  sender: 'assistant',
  text: 'Ask me about monthly or FY spending, budgets, net worth, upcoming bills, recurring subscriptions, or specific receipts.',
};

export function FloatingChat() {
  const location = useLocation();
  const navigate = useNavigate();
  const { chatOpen, setChatOpen, uiContext, pendingPrompt, consumePendingPrompt } = useAssistant();
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!chatOpen) {
      setHistoryReady(false);
      return;
    }
    let cancelled = false;
    const convId = getStoredConversationId();
    getConversationMessages(convId)
      .then((rows) => {
        if (cancelled) return;
        if (rows.length > 0) {
          const mapped: Message[] = rows.map((r) => ({
            id: r.id,
            sender: r.role === 'USER' ? 'user' : 'assistant',
            text: r.content,
            routeType: r.routeType,
            appliedScope: r.appliedScope,
            metrics: r.metrics,
            citations: r.citations,
          }));
          setMessages((current) =>
            current.some((m) => m.id.startsWith('local-')) ? current : mapped,
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setHistoryReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [chatOpen]);

  const sendText = useCallback(async (raw: string): Promise<void> => {
    const message = raw.trim();
    if (!message || loading) return;
    const userId = `local-${Date.now()}-user`;
    const typingId = `local-${Date.now()}-typing`;
    setValue('');
    setMessages((current) => [
      ...current,
      { id: userId, sender: 'user', text: message },
      { id: typingId, sender: 'typing', text: 'Analyzing ledger & documents...' },
    ]);
    setLoading(true);
    try {
      const response = await askWidget(message, uiContext);
      const output = response.success
        ? response.response || ''
        : response.errorMessage || 'Unable to process question.';
      setMessages((current) => [
        ...current.filter((item) => item.id !== typingId),
        {
          id: `local-${Date.now()}-assistant`,
          sender: 'assistant',
          text: output,
          routeType: response.routeType,
          appliedScope: response.appliedScope,
          metrics: response.metrics,
          citations: response.citations,
        },
      ]);
    } catch {
      setMessages((current) => [
        ...current.filter((item) => item.id !== typingId),
        { id: `local-${Date.now()}-assistant`, sender: 'assistant', text: 'Error: Unable to reach Assistant service.' },
      ]);
    } finally {
      setLoading(false);
    }
  }, [loading, uiContext]);

  useEffect(() => {
    if (chatOpen && historyReady && pendingPrompt) {
      const prompt = pendingPrompt;
      consumePendingPrompt();
      void sendText(prompt);
    }
  }, [chatOpen, historyReady, pendingPrompt, consumePendingPrompt, sendText]);

  if (location.pathname === '/assistant') {
    return null;
  }

  return (
    <>
      <Drawer open={chatOpen} title="Finance AI Assistant" onClose={() => setChatOpen(false)} initialFocus={inputRef}>
        <div className="chat-panel">
          <div className="chat-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                resetConversationId();
                setMessages([WELCOME]);
              }}
            >
              New conversation
            </button>
            <Link to="/assistant" className="btn btn-secondary btn-sm" onClick={() => setChatOpen(false)}>
              Expand
            </Link>
          </div>
          <div className="chat-messages" aria-live="polite">
            {messages.map((message) => (
              <div key={message.id} className={`chat-message ${message.sender}`}>
                {message.appliedScope ? (
                  <div className="muted" style={{ fontSize: '10px', marginBottom: '4px' }}>
                    {message.routeType} · {message.appliedScope.periodLabel}
                  </div>
                ) : null}
                <div>{message.text}</div>
                {message.metrics && message.metrics.length > 0 ? (
                  <div className="chip-row tabular">
                    {message.metrics.slice(0, 3).map((m) => (
                      <span key={m.key} className="badge">
                        {m.label}: {m.currency === 'INR' ? `₹${m.value}` : `${m.value} ${m.currency}`}
                      </span>
                    ))}
                  </div>
                ) : null}
                {message.citations && (message.citations.transactions.length > 0 || message.citations.documents.length > 0) ? (
                  <div className="chip-row">
                    {message.citations.transactions.slice(0, 3).map((tx) => (
                      <button
                        key={tx.id}
                        type="button"
                        className="cite-pill"
                        onClick={() => {
                          setChatOpen(false);
                          navigate(`/transactions?txId=${encodeURIComponent(tx.id)}`);
                        }}
                      >
                        {tx.merchant || 'Txn'} · ₹{tx.amount}
                      </button>
                    ))}
                    {message.citations.documents.length > 0 ? (
                      <button
                        type="button"
                        className="cite-pill"
                        onClick={() => {
                          setChatOpen(false);
                          navigate('/transactions?tab=sources');
                        }}
                      >
                        {message.citations.documents.length} source doc(s)
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
          <div className="chat-footer">
            <input
              ref={inputRef}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && void sendText(value)}
              placeholder="Ask about spend, budgets, bills..."
              aria-label="Chat message"
            />
            <button type="button" className="chat-send" onClick={() => void sendText(value)} disabled={loading}>
              Send
            </button>
          </div>
        </div>
      </Drawer>
      {/* Shown from 1360 px only, in the right gutter (styles/components/chat.css). */}
      <button
        type="button"
        className="chat-launcher"
        aria-label={chatOpen ? 'Close assistant' : 'Open assistant'}
        aria-expanded={chatOpen}
        onClick={() => setChatOpen(!chatOpen)}
      >
        <ChatIcon />
      </button>
    </>
  );
}
