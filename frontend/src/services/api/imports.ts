import { getJson, postForm, postJson } from '../http/client';
import type { ImportBatchView, ImportResult } from '../../types/domain';

export function listBatches(limit = 5): Promise<ImportBatchView[]> {
  return getJson<ImportBatchView[]>(`/api/v1/import/batches?limit=${limit}`);
}

export function importPaste(messages: string): Promise<ImportResult> {
  return postJson<ImportResult>('/api/v1/import/paste', { messages });
}

export function importUpload(file: File): Promise<ImportResult> {
  return postForm<ImportResult>('/api/v1/import/upload', { file });
}
