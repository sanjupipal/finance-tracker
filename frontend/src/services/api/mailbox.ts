import { getJson, postJson } from '../http/client';

export interface MailboxStatus {
  id?: string;
  connected: boolean;
  demoMode?: boolean;
  provider: string;
  providerAccountId?: string;
  personId?: string;
  status: string;
  lastSyncTime?: string;
  historyId?: string;
  syncPaused?: boolean;
  totalSyncedMessages?: number;
  lastCheckpointAt?: string;
  lastErrorCode?: string;
  lastErrorMessage?: string;
  connections?: MailboxStatus[];
}

export interface SourceDocument {
  id: string;
  connectionId?: string;
  sourceProvider: string;
  providerMessageId: string;
  documentType: string;
  statementPeriod?: string;
  processingStatus: string;
  extractionMetadata?: string;
  errorCode?: string;
  docDate?: string;
  createdAt: string;
}

export interface SyncResult {
  jobId?: string;
  syncType?: string;
  status: string;
  jobStatus?: string;
  demo?: boolean;
  pagesFetched?: number;
  messagesDiscovered: number;
  messagesProcessed?: number;
  messagesSkipped?: number;
  financialDetected?: number;
  attachmentsDetected?: number;
  attachmentsImported?: number;
  imported?: number;
  statementsProcessed: number;
  duplicates?: number;
  failed?: number;
  historyId?: string;
  lastSyncTime?: string;
}

export interface GmailSyncJobView {
  id: string;
  syncType: string;
  status: string;
  startedAt: string;
  finishedAt?: string;
  pagesFetched: number;
  messagesDiscovered: number;
  messagesProcessed: number;
  financialEmailsDetected: number;
  attachmentsDetected: number;
  attachmentsImported: number;
  transactionsCreated: number;
  skippedCount: number;
  duplicateCount: number;
  failedCount: number;
  errorSummary?: string;
}

export interface TrackedEmailView {
  id: string;
  gmailMessageId: string;
  senderAddress?: string;
  senderDomain?: string;
  subject?: string;
  receivedAt?: string;
  notificationType?: string;
  flowDirection?: string;
  economicClass?: string;
  confidenceTier?: string;
  confidenceScore?: number;
  processingStatus: string;
  extractedAmount?: number;
  currency?: string;
  errorCode?: string;
}

export interface TrackedAttachmentView {
  id: string;
  fileName: string;
  detectedFormat?: string;
  detectedBank?: string;
  statementKind?: string;
  status: string;
  failedAttempts: number;
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
}

export function getMailboxStatus(provider = 'GMAIL'): Promise<MailboxStatus> {
  return getJson<MailboxStatus>(`/api/v1/mailbox/status?provider=${provider}`);
}

export function getGoogleAuthUrl(personId?: string): Promise<{ authUrl: string }> {
  const q = personId ? `?personId=${encodeURIComponent(personId)}` : '';
  return getJson<{ authUrl: string }>(`/api/v1/mailbox/auth-url${q}`);
}

export function connectMailbox(provider = 'GMAIL', email?: string): Promise<MailboxStatus> {
  return postJson<MailboxStatus>('/api/v1/mailbox/connect', {
    provider,
    email: email || 'household.user@gmail.com',
  });
}

export function disconnectMailbox(
  provider = 'GMAIL',
  connectionId?: string,
  purgeData = false,
): Promise<void> {
  return postJson<void>('/api/v1/mailbox/disconnect', { provider, connectionId, purgeData });
}

export function syncMailbox(
  provider = 'GMAIL',
  connectionId?: string,
  forceFull = false,
): Promise<SyncResult> {
  return postJson<SyncResult>('/api/v1/mailbox/sync', { provider, connectionId, forceFull });
}

export function pauseMailbox(provider = 'GMAIL', paused = true): Promise<MailboxStatus> {
  return postJson<MailboxStatus>('/api/v1/mailbox/pause', { provider, paused });
}

export function retryMailboxFailed(provider = 'GMAIL'): Promise<SyncResult> {
  return postJson<SyncResult>(`/api/v1/mailbox/retry-failed?provider=${encodeURIComponent(provider)}`, {});
}

export function listMailboxJobs(provider = 'GMAIL'): Promise<GmailSyncJobView[]> {
  return getJson<GmailSyncJobView[]>(`/api/v1/mailbox/jobs?provider=${encodeURIComponent(provider)}`);
}

export function listMailboxEmails(provider = 'GMAIL'): Promise<TrackedEmailView[]> {
  return getJson<TrackedEmailView[]>(`/api/v1/mailbox/emails?provider=${encodeURIComponent(provider)}`);
}

export function listMailboxAttachments(provider = 'GMAIL'): Promise<TrackedAttachmentView[]> {
  return getJson<TrackedAttachmentView[]>(`/api/v1/mailbox/attachments?provider=${encodeURIComponent(provider)}`);
}

export function listSourceDocuments(): Promise<SourceDocument[]> {
  return getJson<SourceDocument[]>('/api/v1/mailbox/documents');
}
