import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  importPaste,
  importUpload,
  resyncMessages,
  getSyncStats,
  listBatches
} from '../../services/api/imports';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { Input } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import type { ImportResult, SyncStats } from '../../types/domain';
import { SMSImportPlugin } from '../../plugins/sms-import';

export function ImportPage() {
  const client = useQueryClient();
  const { toast, show, clear } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Queries
  const query = useQuery({ queryKey: ['imports'], queryFn: () => listBatches(5) });
  const syncStatsQuery = useQuery({
    queryKey: ['syncStats'],
    queryFn: () => getSyncStats(),
    refetchInterval: 30000 // Auto-refresh every 30 seconds
  });

  const pasteForm = useForm<{ messages: string }>({ defaultValues: { messages: '' } });

  const invalidateAll = async () => {
    await client.invalidateQueries({ queryKey: ['imports'] });
    await client.invalidateQueries({ queryKey: ['review'] });
    await client.invalidateQueries({ queryKey: ['transactions'] });
    await client.invalidateQueries({ queryKey: ['dashboard'] });
    await client.invalidateQueries({ queryKey: ['settings'] });
    await client.invalidateQueries({ queryKey: ['syncStats'] });
  };

  // Mutations
  const paste = useMutation({
    mutationFn: (messages: string) => importPaste(messages),
    onSuccess: async (data) => {
      setResult(data);
      await invalidateAll();
      pasteForm.reset();
      show('Messages submitted for import.');
    },
    onError: (e: Error) => show(e.message, 'error')
  });

  const upload = useMutation({
    mutationFn: (selected: File) => importUpload(selected),
    onSuccess: async (data) => {
      setResult(data);
      await invalidateAll();
      setFile(null);
      show('File submitted for import.');
    },
    onError: (e: Error) => show(e.message, 'error')
  });

  const resync = useMutation({
    mutationFn: () => resyncMessages(),
    onSuccess: async (data) => {
      setResult(data);
      await invalidateAll();
      show(`Resync complete: ${data.confirmed} confirmed, ${data.review} needing review.`);
    },
    onError: (e: Error) => show(e.message, 'error')
  });

  // Detect iOS device
  useEffect(() => {
    const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent) && !('ontouchend' in document);
    setIsIOS(isIOSDevice);
  }, []);

  // iOS Document Picker for SMS import
  const handleIOSDocumentPicker = async () => {
    try {
      const fileResult = await SMSImportPlugin.presentDocumentPicker();
      if (fileResult.contentType === 'txt' || fileResult.contentType === 'csv' || fileResult.contentType === 'json') {
        const lines = fileResult.content.split('\n').filter((line: string) => line.trim());
        const messages = lines.join('\n');
        paste.mutate(messages);
        show(`Imported ${lines.length} messages from ${fileResult.fileName}`);
      } else {
        show('Unsupported file format. Please use .txt, .csv, or .json files.', 'error');
      }
    } catch (error: any) {
      show(error.message || 'Failed to import file', 'error');
    }
  };

  // Hybrid Sync - triggers all sync methods
  const handleHybridSync = async () => {
    setIsSyncing(true);
    try {
      // 1. Import from iCloud if available
      if (isIOS) {
        try {
          const fileResult = await SMSImportPlugin.presentDocumentPicker();
          if (fileResult.contentType === 'txt' || fileResult.contentType === 'csv' || fileResult.contentType === 'json') {
            const lines = fileResult.content.split('\n').filter((line: string) => line.trim());
            const messages = lines.join('\n');
            paste.mutate(messages);
          }
        } catch (err) {
          // User cancelled or no iCloud export - continue with other methods
          // show('Skipping iCloud sync', 'info');
        }
      }

      // 2. Resync raw messages against current rules
      resync.mutate(undefined, {
        onSuccess: () => {
          setIsSyncing(false);
          show('Hybrid sync complete!', 'success');
        }
      });
    } catch (error: any) {
      setIsSyncing(false);
      show(error.message || 'Sync failed', 'error');
    }
  };

  if (query.isLoading || syncStatsQuery.isLoading) return <LoadingState />;
  if (query.isError || !query.data) return <ErrorState message="Unable to load import history." onRetry={() => query.refetch()} />;

  const batches = query.data;
  const syncStats: SyncStats | undefined = syncStatsQuery.data;

  return (
    <div className="stack-lg">
      <PageTitle title="Import Messages" />

      {/* Hybrid Sync Status Card */}
      <Card>
        <div className="section-heading">
          <h2>Sync Status</h2>
          <Button variant="primary" onClick={handleHybridSync} disabled={isSyncing || resync.isPending}>
            {isSyncing || resync.isPending ? 'Syncing...' : 'Sync All Messages'}
          </Button>
        </div>

        {syncStats ? (
          <div className="import-grid">
            {[
              ['Raw Messages', syncStats.totalRawMessages],
              ['Processed', syncStats.processedMessages],
              ['Pending', syncStats.pendingMessages],
              ['Confirmed Txns', syncStats.confirmedTransactions],
              ['Review Needed', syncStats.reviewTransactions],
              ['Last Sync', syncStats.lastSyncTime]
            ].map(([label, value]) => (
              <div key={label}>
                <div className="eyebrow">{label}</div>
                <div className="stat-value">{value}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">Click "Sync All Messages" to begin.</p>
        )}

        {isIOS && (
          <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #e5e7eb' }}>
            <p className="muted" style={{ fontSize: '11px' }}>
              <strong>iOS Hybrid Sync:</strong> Uses iCloud File Sync + SMS Retriever + Resync Engine
            </p>
          </div>
        )}
      </Card>

      {/* Results Display */}
      {result ? (
        <Card>
          <div className="import-grid">
            {[
              ['Total', result.total],
              ['Confirmed', result.confirmed],
              ['Review', result.review],
              ['Ignored', result.ignored],
              ['Duplicates', result.duplicates],
              ['Failed', result.failed],
              ['Accounts Created', result.accountsCreated || 0],
              ['Rules Created', result.rulesCreated || 0]
            ].map(([label, value]) => (
              <div key={label}>
                <div className="eyebrow">{label}</div>
                <div className="stat-value">{value}</div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Import Methods */}
      <div className="two-col">
        <Card>
          <h2 className="card-title">Paste SMS / TXT messages</h2>
          <form
            className="stack-md"
            onSubmit={pasteForm.handleSubmit(({ messages }) => {
              if (!messages.trim()) {
                show('Paste at least one message.', 'error');
                return;
              }
              paste.mutate(messages);
            })}
          >
            <textarea
              className="field textarea"
              rows={10}
              placeholder="Paste bank or wallet messages here..."
              {...pasteForm.register('messages')}
            />
            <Button type="submit" disabled={paste.isPending}>
              {paste.isPending ? 'Importing...' : 'Import pasted messages'}
            </Button>
          </form>
        </Card>

        <Card>
          <h2 className="card-title">Upload file</h2>
          <div className="upload-box">
            <Input type="file" accept=".csv,.txt,.json" onChange={(event) => setFile(event.target.files?.[0] || null)} />
            <p className="muted">Maximum file size is controlled by the Spring Boot backend configuration.</p>
            <Button onClick={() => file && upload.mutate(file)} disabled={!file || upload.isPending}>
              {upload.isPending ? 'Uploading...' : 'Import file'}
            </Button>
          </div>

          {isIOS && (
            <div style={{ marginTop: '12px', borderTop: '1px solid #fde68a', paddingTop: '12px' }}>
              <Button variant="ghost" onClick={handleIOSDocumentPicker} disabled={upload.isPending}>
                Import from Files (iOS)
              </Button>
              <p className="muted" style={{ fontSize: '11px', marginTop: '4px' }}>
                Select exported messages from Messages app (Share → Save to Files)
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Recent Import Batches */}
      <Card>
        <div className="section-heading">
          <h2>Import History</h2>
        </div>
        {batches.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Total</th>
                  <th>Successful</th>
                  <th>Review</th>
                  <th>Accounts +</th>
                  <th>Rules +</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b, idx) => (
                  <tr key={idx}>
                    <td>{b.source}</td>
                    <td>{b.totalMessages}</td>
                    <td>{b.successfulMessages}</td>
                    <td>{b.reviewMessages}</td>
                    <td>{b.accountsCreated}</td>
                    <td>{b.rulesCreated}</td>
                    <td><span className="status-pill">{b.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState message="No import batches found." />
        )}
      </Card>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
