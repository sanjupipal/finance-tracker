import { getJson, postJson } from '../http/client';
import type {
  AssistantResponse,
  AssistantUiContext,
  ChatHistoryMessage,
  WidgetChatResponse,
} from '../../types/domain';

const STORAGE_KEY = 'finance-tracker-conversation-id';

function generateId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getStoredConversationId(): string {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored) return stored;
  const created = generateId();
  window.localStorage.setItem(STORAGE_KEY, created);
  return created;
}

export function resetConversationId(): string {
  const created = generateId();
  window.localStorage.setItem(STORAGE_KEY, created);
  return created;
}

function setConversationId(id: string): void {
  window.localStorage.setItem(STORAGE_KEY, id);
}

export function askWidget(
  message: string,
  uiContext?: AssistantUiContext,
): Promise<WidgetChatResponse> {
  const conversationId = getStoredConversationId();
  return postJson<WidgetChatResponse>('/api/v1/chat/widget', {
    message,
    conversationId,
    ...(uiContext ? { uiContext } : {}),
  }).then((response) => {
    if (response.conversationId) setConversationId(response.conversationId);
    return response;
  });
}

export function getConversationMessages(conversationId: string): Promise<ChatHistoryMessage[]> {
  return getJson<ChatHistoryMessage[]>(
    `/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
  );
}

export function askAssistant(question: string, conversationId?: string): Promise<AssistantResponse> {
  return postJson<AssistantResponse>('/assistant/ask', { question, conversationId }).then(
    (response) => {
      if (response.conversationId) setConversationId(response.conversationId);
      return response;
    },
  );
}
