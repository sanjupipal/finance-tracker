import { getJson, postForm, postJson } from '../http/client';
import type { ImportBatchView, ImportResult, SyncStats } from '../../types/domain';

export function listBatches(limit = 5): Promise<ImportBatchView[]> {
  return getJson<ImportBatchView[]>(`/api/v1/import/batches?limit=${limit}`);
}

export function importPaste(messages: string): Promise<ImportResult> {
  return postJson<ImportResult>('/api/v1/import/paste', { messages });
}

export function importUpload(file: File): Promise<ImportResult> {
  return postForm<ImportResult>('/api/v1/import/upload', { file });
}

/**
 * Hybrid sync API functions for iOS SMS import
 */

/** Resync all raw messages against current rules */
export function resyncMessages(): Promise<ImportResult> {
  return postJson<ImportResult>('/api/v1/import/resync', {});
}

/** Get comprehensive sync statistics */
export function getSyncStats(): Promise<SyncStats> {
  return getJson<SyncStats>('/api/v1/import/sync-stats');
}

/** Import messages from file (iCloud export) */
export function importFileSync(fileName: string, content: string): Promise<ImportResult> {
  return postJson<ImportResult>('/api/v1/import/file-sync', { fileName, content });
}
