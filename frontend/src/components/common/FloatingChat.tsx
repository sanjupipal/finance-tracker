import { useEffect, useRef, useState } from 'react';
import { askWidget } from '../../services/api/chat';

interface Message { id: string; text: string; sender: 'user' | 'assistant' | 'typing'; }

export function FloatingChat() {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { id: 'welcome', sender: 'assistant', text: '👋 Hi! I can answer questions about your household expenses, SIP investments, down-payment goal, or recent transactions.' },
  ]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) setOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  async function send(): Promise<void> {
    const message = value.trim();
    if (!message || loading) return;
    const userId = `${Date.now()}-user`;
    const typingId = `${Date.now()}-typing`;
    setValue('');
    setMessages((current) => [...current, { id: userId, sender: 'user', text: message }, { id: typingId, sender: 'typing', text: 'Analyzing finance records...' }]);
    setLoading(true);
    try {
      const response = await askWidget(message);
      const output = response.success ? response.response || '' : response.errorMessage || 'Unable to process question.';
      setMessages((current) => [...current.filter((item) => item.id !== typingId), { id: `${Date.now()}-assistant`, sender: 'assistant', text: output }]);
    } catch {
      setMessages((current) => [...current.filter((item) => item.id !== typingId), { id: `${Date.now()}-assistant`, sender: 'assistant', text: 'Error: Unable to reach Assistant service.' }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="chat-root">
      {open ? (
        <div className="chat-drawer" role="dialog" aria-label="Finance AI Assistant">
          <div className="chat-header">
            <div><span className="status-dot" />Finance AI Assistant</div>
            <button type="button" className="icon-btn" aria-label="Close chat" onClick={() => setOpen(false)}>✕</button>
          </div>
          <div className="chat-messages" aria-live="polite">
            {messages.map((message) => <div key={message.id} className={`chat-message ${message.sender}`}>{message.text}</div>)}
          </div>
          <div className="chat-footer">
            <input ref={inputRef} value={value} onChange={(event) => setValue(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && send()} placeholder="Ask about spend, goals, SIPs..." aria-label="Chat message" />
            <button type="button" className="chat-send" onClick={send} disabled={loading}>Send</button>
          </div>
        </div>
      ) : null}
      <button type="button" className="chat-launcher" aria-label="Open AI Assistant Chat" onClick={() => setOpen(true)}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
      </button>
    </div>
  );
}
