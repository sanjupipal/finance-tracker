import { getJson, postJson } from '../http/client';

export interface MailboxStatus {
  connected: boolean;
  provider: string;
  providerAccountId?: string;
  status: string;
  lastSyncTime?: string;
}

export interface SourceDocument {
  id: string;
  sourceProvider: string;
  providerMessageId: string;
  documentType: string;
  statementPeriod?: string;
  processingStatus: string;
  extractionMetadata?: string;
  createdAt: string;
}

export interface SyncResult {
  status: string;
  messagesDiscovered: number;
  statementsProcessed: number;
  lastSyncTime: string;
}

export function getMailboxStatus(provider = 'GMAIL'): Promise<MailboxStatus> {
  return getJson<MailboxStatus>(`/api/v1/mailbox/status?provider=${provider}`);
}

export function getGoogleAuthUrl(): Promise<{ authUrl: string }> {
  return getJson<{ authUrl: string }>('/api/v1/mailbox/auth-url');
}

export function connectMailbox(provider = 'GMAIL', email?: string): Promise<MailboxStatus> {
  return postJson<MailboxStatus>('/api/v1/mailbox/connect', { provider, email: email || 'household.user@gmail.com' });
}

export function disconnectMailbox(provider = 'GMAIL'): Promise<void> {
  return postJson<void>('/api/v1/mailbox/disconnect', { provider });
}

export function syncMailbox(provider = 'GMAIL'): Promise<SyncResult> {
  return postJson<SyncResult>('/api/v1/mailbox/sync', { provider });
}

export function listSourceDocuments(): Promise<SourceDocument[]> {
  return getJson<SourceDocument[]>('/api/v1/mailbox/documents');
}
