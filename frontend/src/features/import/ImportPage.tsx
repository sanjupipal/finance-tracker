import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { importPaste, importUpload, listBatches } from '../../services/api/imports';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { Input } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import type { ImportResult } from '../../types/domain';

export function ImportPage() {
  const client = useQueryClient(); const { toast, show, clear } = useToast(); const [file, setFile] = useState<File | null>(null); const [result, setResult] = useState<ImportResult | null>(null);
  const query = useQuery({ queryKey: ['imports'], queryFn: () => listBatches(5) });
  const pasteForm = useForm<{ messages: string }>({ defaultValues: { messages: '' } });
  const invalidateAll = async () => {
    await client.invalidateQueries({ queryKey: ['imports'] });
    await client.invalidateQueries({ queryKey: ['review'] });
    await client.invalidateQueries({ queryKey: ['transactions'] });
    await client.invalidateQueries({ queryKey: ['dashboard'] });
    await client.invalidateQueries({ queryKey: ['settings'] });
  };
  const paste = useMutation({ mutationFn: (messages: string) => importPaste(messages), onSuccess: async (data) => { setResult(data); await invalidateAll(); pasteForm.reset(); show('Messages submitted for import.'); }, onError: (e: Error) => show(e.message, 'error') });
  const upload = useMutation({ mutationFn: (selected: File) => importUpload(selected), onSuccess: async (data) => { setResult(data); await invalidateAll(); setFile(null); show('File submitted for import.'); }, onError: (e: Error) => show(e.message, 'error') });
  if (query.isLoading) return <LoadingState />; if (query.isError || !query.data) return <ErrorState message="Unable to load import history." onRetry={() => query.refetch()} />;
  const batches = query.data;
  return <div className="stack-lg"><PageTitle title="Import Messages" />
    {result ? <Card><div className="import-grid">{[['Total', result.total], ['Confirmed', result.confirmed], ['Review', result.review], ['Ignored', result.ignored], ['Duplicates', result.duplicates], ['Failed', result.failed], ['Accounts Created', result.accountsCreated || 0], ['Rules Created', result.rulesCreated || 0]].map(([label, value]) => <div key={label}><div className="eyebrow">{label}</div><div className="stat-value">{value}</div></div>)}</div></Card> : null}
    <div className="two-col">
      <Card><h2 className="card-title">Paste SMS / TXT messages</h2><form className="stack-md" onSubmit={pasteForm.handleSubmit(({ messages }) => { if (!messages.trim()) { show('Paste at least one message.', 'error'); return; } paste.mutate(messages); })}><textarea className="field textarea" rows={10} placeholder="Paste bank or wallet messages here..." {...pasteForm.register('messages')} /><Button type="submit" disabled={paste.isPending}>{paste.isPending ? 'Importing...' : 'Import pasted messages'}</Button></form></Card>
      <Card><h2 className="card-title">Upload file</h2><div className="upload-box"><Input type="file" accept=".csv,.txt" onChange={(event) => setFile(event.target.files?.[0] || null)} /><p className="muted">Maximum file size is controlled by the Spring Boot backend configuration.</p><Button onClick={() => file && upload.mutate(file)} disabled={!file || upload.isPending}>{upload.isPending ? 'Uploading...' : 'Import file'}</Button></div></Card>
    </div>
    <Card><div className="section-heading"><h2>Import Batches</h2></div>{batches.length ? <div className="table-wrap"><table><thead><tr><th>Source</th><th>Total</th><th>Successful</th><th>Review</th><th>Accounts +</th><th>Rules +</th><th>Status</th></tr></thead><tbody>{batches.map((b, idx) => <tr key={idx}><td>{b.source}</td><td>{b.totalMessages}</td><td>{b.successfulMessages}</td><td>{b.reviewMessages}</td><td>{b.accountsCreated}</td><td>{b.rulesCreated}</td><td><span className="status-pill">{b.status}</span></td></tr>)}</tbody></table></div> : <EmptyState message="No import batches found." />}</Card>
    {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
  </div>;
}
