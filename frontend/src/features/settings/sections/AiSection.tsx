import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  clearRagChunks,
  fetchHouseholdPreferences,
  reindexRagDocuments,
  saveHouseholdPreferences,
  type HouseholdPreferences,
} from '../../../services/api/settingsCenter';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/Dialog';
import { StatusPill } from '../../../components/ui/StatusPill';
import { FormField, Input, Select } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import { PermissionGuard } from '../../../security/PermissionGuard';

interface Props {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function AiSection({ onNotify }: Props) {
  const client = useQueryClient();
  const prefsQuery = useQuery({
    queryKey: ['settings-household-prefs'],
    queryFn: fetchHouseholdPreferences,
  });
  const [draft, setDraft] = useState<HouseholdPreferences | null>(null);

  useEffect(() => {
    if (prefsQuery.data) setDraft(prefsQuery.data);
  }, [prefsQuery.data]);

  const aiSaveMut = useMutation({
    mutationFn: (payload: HouseholdPreferences) => saveHouseholdPreferences(payload),
    onSuccess: async (saved) => {
      setDraft(saved);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['settings-household-prefs'] }),
        client.invalidateQueries({ queryKey: ['settings-overview'] }),
      ]);
      onNotify('AI preferences saved.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const reindexMut = useMutation({
    mutationFn: () => reindexRagDocuments(),
    onSuccess: (res) => onNotify(`Reindexed ${res.chunksIndexed} document section(s) for search.`),
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const [confirmClear, setConfirmClear] = useState(false);
  const clearMut = useMutation({
    mutationFn: () => clearRagChunks(),
    onSuccess: () => {
      setConfirmClear(false);
      onNotify('Cleared the document search index.');
    },
    onError: (e: Error) => {
      setConfirmClear(false);
      onNotify(e.message, 'error');
    },
  });

  if (!draft) return <SectionCard title="AI assistant"><p className="muted">Loading AI configuration...</p></SectionCard>;
  const dirty = prefsQuery.data ? JSON.stringify(draft) !== JSON.stringify(prefsQuery.data) : false;

  return (
    <div className="stack-md">
      <SectionCard
        title="AI assistant and privacy"
        subtitle="Totals always come from your ledger. External AI services are blocked unless you allow them."
        right={<StatusPill status={draft.aiLocalOnlyMode ? 'LOCAL_ONLY' : 'HYBRID'} />}
      >
        <div className="form-grid">
          <FormField label="Search result limit">
            <Input
              aria-label="RAG Result Limit"
              type="number"
              min={1}
              max={20}
              value={draft.ragResultLimit}
              onChange={(e) => setDraft({ ...draft, ragResultLimit: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Minimum match score">
            <Input
              aria-label="Min Similarity Score"
              type="number"
              step="0.05"
              min={0}
              max={1}
              value={draft.ragMinSimilarity}
              onChange={(e) => setDraft({ ...draft, ragMinSimilarity: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="AI Request Timeout (sec)">
            <Input
              aria-label="AI Request Timeout"
              type="number"
              min={5}
              max={120}
              value={draft.aiTimeoutSeconds}
              onChange={(e) => setDraft({ ...draft, aiTimeoutSeconds: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Maximum answer length">
            <Select
              aria-label="Max Response Tokens"
              value={String(draft.aiMaxResponseTokens)}
              onChange={(e) => setDraft({ ...draft, aiMaxResponseTokens: Number(e.target.value) })}
            >
              <option value="400">400 (Concise)</option>
              <option value="800">800 (Balanced)</option>
              <option value="1500">1500 (Detailed)</option>
              <option value="2500">2500 (Comprehensive)</option>
            </Select>
          </FormField>
        </div>

        <div className="inline-actions settings-actions">
          {[
            ['aiLocalOnlyMode', 'Keep AI processing on this server'],
            ['externalLlmConsent', 'Allow an external AI service if one is configured'],
            ['aiMaskSensitiveFields', 'Hide account numbers and other identifiers from AI'],
            ['ragDocIndexingEnabled', 'Make uploaded statements and emails searchable'],
            ['ragTxRetrievalEnabled', 'Use ledger figures in answers'],
            ['ragSemanticSearchEnabled', 'Search documents by meaning'],
            ['ragHybridRetrievalEnabled', 'Combine keyword and meaning search'],
            ['ragCitationsEnabled', 'Always show sources with answers'],
          ].map(([key, label]) => (
            <label key={key} className="chip-check">
              <input
                type="checkbox"
                checked={Boolean(draft[key as keyof HouseholdPreferences])}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="inline-actions settings-actions">
          <Button onClick={() => aiSaveMut.mutate(draft)} disabled={aiSaveMut.isPending || !dirty}>
            {aiSaveMut.isPending ? 'Saving...' : 'Save AI Settings'}
          </Button>
          {dirty ? <Button variant="ghost" onClick={() => setDraft(prefsQuery.data!)}>Cancel</Button> : null}
          <PermissionGuard permission="rag.manage">
            <Button variant="ghost" onClick={() => reindexMut.mutate()} disabled={reindexMut.isPending}>
              {reindexMut.isPending ? 'Reindexing...' : 'Reindex documents'}
            </Button>
            <Button variant="danger-ghost" onClick={() => setConfirmClear(true)} disabled={clearMut.isPending}>
              Clear search index
            </Button>
          </PermissionGuard>
        </div>
      </SectionCard>

      {confirmClear ? (
        <ConfirmDialog
          variant="danger"
          title="Clear the document search index?"
          description="Removes indexed document text. Your ledger is not changed, and you can reindex at any time."
          confirmLabel="Clear index"
          pending={clearMut.isPending}
          onConfirm={() => clearMut.mutate()}
          onCancel={() => setConfirmClear(false)}
        />
      ) : null}
    </div>
  );
}
