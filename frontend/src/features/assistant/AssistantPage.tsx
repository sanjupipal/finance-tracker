import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { askAssistant } from '../../services/api/chat';
import { Button, Card, PageTitle, Toast } from '../../components/common/ui';
import { Input } from '../../components/common/FormInput';
import { useToast } from '../../hooks';

const schema = z.string().trim().min(1, 'Ask a question first.');

export function AssistantPage() {
  const [question, setQuestion] = useState(''); const [answer, setAnswer] = useState(''); const { toast, show, clear } = useToast();
  const ask = useMutation({ mutationFn: askAssistant, onSuccess: (data) => setAnswer(data.answer), onError: (e: Error) => show(e.message, 'error') });
  const submit = () => { const parsed = schema.safeParse(question); if (!parsed.success) { show(parsed.error.issues[0]?.message || 'Enter a question.', 'error'); return; } ask.mutate(parsed.data); };
  return <div className="stack-lg narrow"><PageTitle title="AI Financial Assistant" /><Card><div className="ask-row"><Input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="Ask about summaries, categories, transactions..." aria-label="Financial question" /><Button onClick={submit} disabled={ask.isPending}>{ask.isPending ? 'Thinking...' : 'Ask'}</Button></div>{ask.isPending ? <div className="thinking">Thinking...</div> : null}{answer ? <div className="answer-box">{answer}</div> : null}</Card><p className="hint">Try: “What is my summary for 2026-09?” or “Show category spending”</p>{toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}</div>;
}
