import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  clearRagChunks,
  fetchHouseholdPreferences,
  reindexRagDocuments,
  saveHouseholdPreferences,
  type HouseholdPreferences,
} from '../../../services/api/settingsCenter';
import { Button, StatusPill } from '../../../components/common/ui';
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
      onNotify('AI & RAG preferences saved.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const reindexMut = useMutation({
    mutationFn: () => reindexRagDocuments(),
    onSuccess: (res) => onNotify(`Reindexed ${res.chunksIndexed} document chunk(s) into local RAG store.`),
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const clearMut = useMutation({
    mutationFn: () => clearRagChunks(),
    onSuccess: () => onNotify('Cleared all document RAG chunks.'),
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  if (!draft) return <SectionCard title="AI & RAG"><p className="muted">Loading AI configuration...</p></SectionCard>;
  const dirty = prefsQuery.data ? JSON.stringify(draft) !== JSON.stringify(prefsQuery.data) : false;

  return (
    <div className="stack-md">
      <SectionCard
        title="AI Financial Assistant & RAG Privacy Controls"
        subtitle="SQL ledger remains the single source of truth for totals. External LLM calls are blocked unless explicitly consented."
        right={<StatusPill status={draft.aiLocalOnlyMode ? 'LOCAL_ONLY' : 'HYBRID'} />}
      >
        <div className="form-grid">
          <FormField label="RAG Result Limit">
            <Input
              aria-label="RAG Result Limit"
              type="number"
              min={1}
              max={20}
              value={draft.ragResultLimit}
              onChange={(e) => setDraft({ ...draft, ragResultLimit: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Min Similarity Score">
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
          <FormField label="Max Response Tokens">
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

        <div className="inline-actions" style={{ marginTop: 14 }}>
          {[
            ['aiLocalOnlyMode', 'Local-only AI processing (Ollama / local server)'],
            ['externalLlmConsent', 'Explicitly allow external LLM API if configured'],
            ['aiMaskSensitiveFields', 'Mask account numbers & sensitive identifiers in AI context'],
            ['ragDocIndexingEnabled', 'Index uploaded statements & emails for RAG'],
            ['ragTxRetrievalEnabled', 'Retrieve analytical SQL transaction facts'],
            ['ragSemanticSearchEnabled', 'Enable vector embedding search'],
            ['ragHybridRetrievalEnabled', 'Enable FTS5 + vector hybrid retrieval'],
            ['ragCitationsEnabled', 'Always return source citations with answers'],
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

        <div className="inline-actions" style={{ marginTop: 18 }}>
          <Button onClick={() => aiSaveMut.mutate(draft)} disabled={aiSaveMut.isPending || !dirty}>
            {aiSaveMut.isPending ? 'Saving...' : 'Save AI Settings'}
          </Button>
          {dirty ? <Button variant="ghost" onClick={() => setDraft(prefsQuery.data!)}>Cancel</Button> : null}
          <PermissionGuard permission="rag.manage">
            <Button variant="ghost" onClick={() => reindexMut.mutate()} disabled={reindexMut.isPending}>
              {reindexMut.isPending ? 'Reindexing...' : 'Reindex All RAG Documents'}
            </Button>
            <Button variant="danger" onClick={() => clearMut.mutate()} disabled={clearMut.isPending}>
              Clear Vector Chunks
            </Button>
          </PermissionGuard>
        </div>
      </SectionCard>
    </div>
  );
}
