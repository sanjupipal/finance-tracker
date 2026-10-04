import { postJson } from '../http/client';
import type { AssistantResponse, WidgetChatResponse } from '../../types/domain';

const STORAGE_KEY = 'finance-tracker-conversation-id';

function generateId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getConversationId(): string {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored) return stored;
  const created = generateId();
  window.localStorage.setItem(STORAGE_KEY, created);
  return created;
}

function setConversationId(id: string): void {
  window.localStorage.setItem(STORAGE_KEY, id);
}

export function askWidget(message: string): Promise<WidgetChatResponse> {
  const conversationId = getConversationId();
  return postJson<WidgetChatResponse>('/api/v1/chat/widget', {
    message,
    conversationId,
  }).then((response) => {
    if (response.conversationId) setConversationId(response.conversationId);
    return response;
  });
}

export function askAssistant(question: string): Promise<AssistantResponse> {
  return postJson<AssistantResponse>('/assistant/ask', { question });
}
