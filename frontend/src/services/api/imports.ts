import { getJson, postForm, postJson } from '../http/client';
import type { DuplicateCandidateView, ImportBatchView, ImportResult, SyncStats } from '../../types/domain';

export function listBatches(limit = 5): Promise<ImportBatchView[]> {
  return getJson<ImportBatchView[]>(`/api/v1/import/batches?limit=${limit}`);
}

export function importPaste(messages: string): Promise<ImportResult> {
  return postJson<ImportResult>('/api/v1/import/paste', { messages });
}

export function importUpload(file: File, password?: string): Promise<ImportResult> {
  return postForm<ImportResult>('/api/v1/import/upload', { file, password });
}

export function resyncMessages(): Promise<ImportResult> {
  return postJson<ImportResult>('/api/v1/import/resync', {});
}

export function getSyncStats(): Promise<SyncStats> {
  return getJson<SyncStats>('/api/v1/import/sync-stats');
}

export function importFileSync(fileName: string, content: string): Promise<ImportResult> {
  return postJson<ImportResult>('/api/v1/import/file-sync', { fileName, content });
}

export function listDuplicates(): Promise<DuplicateCandidateView[]> {
  return getJson<DuplicateCandidateView[]>('/api/v1/duplicates');
}

export function resolveDuplicate(
  id: string,
  resolution: 'MERGE' | 'KEPT_BOTH' | 'DISMISS',
): Promise<{ status: string }> {
  return postJson<{ status: string }>(
    `/api/v1/duplicates/${encodeURIComponent(id)}/resolve?resolution=${resolution}`,
    {},
  );
}
