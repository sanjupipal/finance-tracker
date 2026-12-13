import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  fetchHouseholdPreferences,
  saveHouseholdPreferences,
  type HouseholdPreferences,
} from '../../../services/api/settingsCenter';
import { listGoals } from '../../../services/api/goals';
import { Button, StatusPill } from '../../../components/common/ui';
import { FormField, Input, Select } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import type { Category } from '../../../types/domain';
import { formatINR } from '../../../utils/format';

interface Props {
  mode: 'automation' | 'budgets' | 'statement';
  categories: Category[];
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function AutomationAndPlanningSection({ mode, categories, onNotify }: Props) {
  const client = useQueryClient();
  const prefsQuery = useQuery({ queryKey: ['settings-household-prefs'], queryFn: fetchHouseholdPreferences });
  const goalsQuery = useQuery({ queryKey: ['goals'], queryFn: listGoals, enabled: mode === 'budgets' });
  const [draft, setDraft] = useState<HouseholdPreferences | null>(null);

  useEffect(() => {
    if (prefsQuery.data) setDraft(prefsQuery.data);
  }, [prefsQuery.data]);

  const saveMut = useMutation({
    mutationFn: (payload: HouseholdPreferences) => saveHouseholdPreferences(payload),
    onSuccess: async (saved) => {
      setDraft(saved);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['settings-household-prefs'] }),
        client.invalidateQueries({ queryKey: ['settings-overview'] }),
        client.invalidateQueries({ queryKey: ['budgets'] }),
      ]);
      onNotify('Settings saved and applied to pipeline.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  if (!draft) {
    return <SectionCard title="Loading"><p className="muted">Loading household configuration...</p></SectionCard>;
  }

  const dirty = prefsQuery.data ? JSON.stringify(draft) !== JSON.stringify(prefsQuery.data) : false;
  const pctSum = (draft.needsPct || 0) + (draft.wantsPct || 0) + (draft.investmentsPct || 0);

  if (mode === 'automation') {
    return (
      <SectionCard
        title="Transaction Automation Preferences"
        subtitle="Applies prospectively to newly ingested email, SMS, and statement transactions. Historical transactions stay untouched unless explicitly reapplied."
      >
        <div className="form-grid">
          <FormField label="Default Unmatched Category">
            <Select
              aria-label="Default Unmatched Category"
              value={draft.defaultUnmatchedCategoryId || ''}
              onChange={(e) => setDraft({ ...draft, defaultUnmatchedCategoryId: e.target.value })}
            >
              <option value="">Uncategorized</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Review Confidence Floor">
            <Input
              aria-label="Review Confidence Floor"
              type="number"
              step="0.05"
              min={0.1}
              max={0.99}
              value={draft.reviewLowConfidenceThreshold}
              onChange={(e) => setDraft({ ...draft, reviewLowConfidenceThreshold: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Auto-Confirm Threshold">
            <Input
              aria-label="Auto-Confirm Threshold"
              type="number"
              step="0.05"
              min={0.5}
              max={1}
              value={draft.autoApproveThreshold}
              onChange={(e) => setDraft({ ...draft, autoApproveThreshold: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Default Transfer Category">
            <Select
              aria-label="Default Transfer Category"
              value={draft.defaultTransferCategoryId || 'TRF01'}
              onChange={(e) => setDraft({ ...draft, defaultTransferCategoryId: e.target.value })}
            >
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </FormField>
        </div>

        <div className="inline-actions" style={{ marginTop: 14 }}>
          {[
            ['enableMerchantRules', 'Enable deterministic merchant rules'],
            ['enableLocalAiSuggestions', 'Allow local AI category suggestions'],
            ['exactDedupEnabled', 'Exact hash deduplication'],
            ['referenceDedupEnabled', 'Reference / UTR cross-source enrichment'],
            ['probableDedupEnabled', 'Flag ±48h probable duplicates for review'],
            ['recognizeOwnAccountTransfers', 'Detect self-account transfers'],
            ['linkCardSettlements', 'Link bank-to-card settlements'],
            ['excludeTransfersFromExpense', 'Exclude transfers from expense totals'],
            ['keepSourceEvidence', 'Retain extracted evidence snippets'],
            ['preserveOriginalDescription', 'Preserve original bank narration'],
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
          <Button onClick={() => saveMut.mutate(draft)} disabled={saveMut.isPending || !dirty}>
            {saveMut.isPending ? 'Saving...' : 'Save Automation Rules'}
          </Button>
          {dirty ? <Button variant="ghost" onClick={() => setDraft(prefsQuery.data!)}>Cancel</Button> : null}
        </div>
      </SectionCard>
    );
  }

  if (mode === 'budgets') {
    const goals = goalsQuery.data || [];
    return (
      <div className="stack-md">
        <SectionCard
          title="Budget & Financial Planning Rules"
          subtitle="Budget allocations drive BudgetService targets without altering real account balances."
          right={<Link className="btn btn-ghost btn-sm" to="/budgets">Open Budgets & Goals →</Link>}
        >
          <div className="form-grid">
            <FormField label="Household Monthly Budget (₹)">
              <Input
                aria-label="Household Monthly Budget"
                type="number"
                min={0}
                value={draft.defaultHouseholdMonthlyBudget}
                onChange={(e) => setDraft({ ...draft, defaultHouseholdMonthlyBudget: Number(e.target.value) })}
              />
            </FormField>
            <FormField label="Reset Day of Month">
              <Input
                aria-label="Reset Day of Month"
                type="number"
                min={1}
                max={28}
                value={draft.budgetResetDay}
                onChange={(e) => setDraft({ ...draft, budgetResetDay: Number(e.target.value) || 1 })}
              />
            </FormField>
            <FormField label="Needs %">
              <Input
                aria-label="Needs percentage"
                type="number"
                min={0}
                max={100}
                value={draft.needsPct}
                onChange={(e) => setDraft({ ...draft, needsPct: Number(e.target.value) })}
              />
            </FormField>
            <FormField label="Wants %">
              <Input
                aria-label="Wants percentage"
                type="number"
                min={0}
                max={100}
                value={draft.wantsPct}
                onChange={(e) => setDraft({ ...draft, wantsPct: Number(e.target.value) })}
              />
            </FormField>
            <FormField label="Investments / Savings %">
              <Input
                aria-label="Investments percentage"
                type="number"
                min={0}
                max={100}
                value={draft.investmentsPct}
                onChange={(e) => setDraft({ ...draft, investmentsPct: Number(e.target.value) })}
              />
            </FormField>
            <div style={{ alignSelf: 'end' }}>
              <StatusPill
                status={pctSum === 100 ? 'OK' : 'ERROR'}
                label={`Total Allocation: ${pctSum}% ${pctSum === 100 ? '(Valid)' : '(Must equal 100%)'}`}
              />
            </div>
          </div>

          <div className="inline-actions" style={{ marginTop: 14 }}>
            {[
              ['rolloverUnusedBudgets', 'Roll over unused monthly budget'],
              ['warnAt50', 'Warn at 50% spent'],
              ['warnAt75', 'Warn at 75% spent'],
              ['warnAt90', 'Warn at 90% spent'],
              ['warnAt100', 'Alert at 100% exceeded'],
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
            <Button
              onClick={() => saveMut.mutate(draft)}
              disabled={saveMut.isPending || !dirty || pctSum !== 100}
            >
              {saveMut.isPending ? 'Saving...' : 'Save Budget Policy'}
            </Button>
            {dirty ? <Button variant="ghost" onClick={() => setDraft(prefsQuery.data!)}>Cancel</Button> : null}
          </div>
        </SectionCard>

        <SectionCard title={`Active Financial Goals (${goals.length})`} subtitle="Tracked separately from real bank balances">
          {goals.length === 0 ? (
            <p className="muted">No goals configured yet. Create savings goals from the Budgets & Goals page.</p>
          ) : (
            <div className="grid-3">
              {goals.map((g) => (
                <div key={g.id} style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                  <div className="strong">{g.name}</div>
                  <div className="muted">Target: {formatINR(g.targetAmount)} · Saved: {formatINR(g.currentAmount)}</div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    );
  }

  return (
    <SectionCard
      title="Statement Import Preferences"
      subtitle="Controls OCR fallback, local AI parser assistance, reconciliation policy, and duplicate handling. Enforced server-side (max 25 MB)."
    >
      <div className="form-grid">
        <FormField label="Max Upload Size (MB, capped ≤25)">
          <Input
            aria-label="Max Upload Size MB"
            type="number"
            min={1}
            max={25}
            value={draft.stmtMaxUploadMb}
            onChange={(e) => setDraft({ ...draft, stmtMaxUploadMb: Number(e.target.value) })}
          />
        </FormField>
        <FormField label="Duplicate Row Policy">
          <Select
            aria-label="Duplicate Row Policy"
            value={draft.stmtDuplicatePolicy}
            onChange={(e) => setDraft({ ...draft, stmtDuplicatePolicy: e.target.value })}
          >
            <option value="FLAG_FOR_REVIEW">Flag for manual preview</option>
            <option value="SKIP_EXACT">Auto-skip exact duplicates</option>
            <option value="ALLOW_WITH_WARNING">Allow with warning</option>
          </Select>
        </FormField>
        <FormField label="Auto-Commit Confidence">
          <Input
            aria-label="Auto-Commit Confidence"
            type="number"
            step="0.05"
            min={0.5}
            max={1}
            value={draft.stmtAutoCommitThreshold}
            onChange={(e) => setDraft({ ...draft, stmtAutoCommitThreshold: Number(e.target.value) })}
          />
        </FormField>
      </div>

      <div className="inline-actions" style={{ marginTop: 14 }}>
        {[
          ['stmtAutoDetectBank', 'Automatic bank/card detection'],
          ['stmtAutoDetectKind', 'Automatic statement layout detection'],
          ['stmtOcrFallbackEnabled', 'Enable Tesseract OCR fallback on scanned PDFs'],
          ['stmtAiAssistEnabled', 'Enable local AI assist for ambiguous rows'],
          ['stmtRequireReconciliation', 'Require balance reconciliation check'],
          ['stmtExcludeFailedRows', 'Exclude failed/unposted rows'],
          ['requirePreviewBeforeImport', 'Require interactive preview before committing'],
          ['stmtTempCleanupEnabled', 'Clean up temporary decrypted buffers after parse'],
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
        <Button onClick={() => saveMut.mutate(draft)} disabled={saveMut.isPending || !dirty}>
          {saveMut.isPending ? 'Saving...' : 'Save Statement Preferences'}
        </Button>
        {dirty ? <Button variant="ghost" onClick={() => setDraft(prefsQuery.data!)}>Cancel</Button> : null}
      </div>
    </SectionCard>
  );
}
