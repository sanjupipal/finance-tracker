import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  fetchHouseholdPreferences,
  saveHouseholdPreferences,
  type HouseholdPreferences,
} from '../../../services/api/settingsCenter';
import { listGoals } from '../../../services/api/goals';
import { Button } from '../../../components/common/ui';
import { StatusPill } from '../../../components/ui/StatusPill';
import { FormField, Input, Select } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import type { Category } from '../../../types/domain';
import { formatAmount } from '../../../lib/format/amount';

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
        title="Transaction automation preferences"
        subtitle="Applies prospectively to newly ingested email, SMS, and statement transactions. Historical transactions stay untouched unless explicitly reapplied."
      >
        <div className="form-grid">
          <FormField label="Default unmatched category">
            <Select
              aria-label="Default unmatched category"
              value={draft.defaultUnmatchedCategoryId || ''}
              onChange={(e) => setDraft({ ...draft, defaultUnmatchedCategoryId: e.target.value })}
            >
              <option value="">Uncategorized</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Review confidence floor">
            <Input
              aria-label="Review confidence floor"
              type="number"
              step="0.05"
              min={0.1}
              max={0.99}
              value={draft.reviewLowConfidenceThreshold}
              onChange={(e) => setDraft({ ...draft, reviewLowConfidenceThreshold: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Auto-confirm threshold">
            <Input
              aria-label="Auto-confirm threshold"
              type="number"
              step="0.05"
              min={0.5}
              max={1}
              value={draft.autoApproveThreshold}
              onChange={(e) => setDraft({ ...draft, autoApproveThreshold: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Default transfer category">
            <Select
              aria-label="Default transfer category"
              value={draft.defaultTransferCategoryId || 'TRF01'}
              onChange={(e) => setDraft({ ...draft, defaultTransferCategoryId: e.target.value })}
            >
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </FormField>
        </div>

        <div className="inline-actions settings-actions">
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

        <div className="inline-actions settings-actions">
          <Button onClick={() => saveMut.mutate(draft)} disabled={saveMut.isPending || !dirty}>
            {saveMut.isPending ? 'Saving...' : 'Save automation rules'}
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
          title="Budget and planning rules"
          subtitle="These allocations set your budget targets. They do not change any account balance."
          right={<Link className="btn btn-ghost btn-sm" to="/planning?tab=budgets">Open Budget →</Link>}
        >
          <div className="form-grid">
            <FormField label="Household monthly budget (₹)">
              <Input
                aria-label="Household monthly budget"
                type="number"
                min={0}
                value={draft.defaultHouseholdMonthlyBudget}
                onChange={(e) => setDraft({ ...draft, defaultHouseholdMonthlyBudget: Number(e.target.value) })}
              />
            </FormField>
            <FormField label="Reset day of month">
              <Input
                aria-label="Reset day of month"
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
            <div className="settings-align-end">
              <StatusPill
                status={pctSum === 100 ? 'OK' : 'ERROR'}
                label={`Total allocation: ${pctSum}% ${pctSum === 100 ? '(Valid)' : '(Must equal 100%)'}`}
              />
            </div>
          </div>

          <div className="inline-actions settings-actions">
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

          <div className="inline-actions settings-actions">
            <Button
              onClick={() => saveMut.mutate(draft)}
              disabled={saveMut.isPending || !dirty || pctSum !== 100}
            >
              {saveMut.isPending ? 'Saving...' : 'Save budget policy'}
            </Button>
            {dirty ? <Button variant="ghost" onClick={() => setDraft(prefsQuery.data!)}>Cancel</Button> : null}
          </div>
        </SectionCard>

        <SectionCard title={`Active goals (${goals.length})`} subtitle="Tracked separately from real bank balances">
          {goals.length === 0 ? (
            <p className="muted">No goals configured yet. Create savings goals on the Goals page.</p>
          ) : (
            <div className="grid-3">
              {goals.map((g) => (
                <div key={g.id} className="settings-tile">
                  <div className="strong">{g.name}</div>
                  <div className="muted">Target: {formatAmount(g.targetAmount, { precision: 'paise' })} · Saved: {formatAmount(g.currentAmount, { precision: 'paise' })}</div>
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
        <FormField label="Max upload size (MB, capped ≤25)">
          <Input
            aria-label="Max upload size MB"
            type="number"
            min={1}
            max={25}
            value={draft.stmtMaxUploadMb}
            onChange={(e) => setDraft({ ...draft, stmtMaxUploadMb: Number(e.target.value) })}
          />
        </FormField>
        <FormField label="Duplicate row policy">
          <Select
            aria-label="Duplicate row policy"
            value={draft.stmtDuplicatePolicy}
            onChange={(e) => setDraft({ ...draft, stmtDuplicatePolicy: e.target.value })}
          >
            <option value="FLAG_FOR_REVIEW">Flag for manual preview</option>
            <option value="SKIP_EXACT">Auto-skip exact duplicates</option>
            <option value="ALLOW_WITH_WARNING">Allow with warning</option>
          </Select>
        </FormField>
        <FormField label="Auto-commit confidence">
          <Input
            aria-label="Auto-commit confidence"
            type="number"
            step="0.05"
            min={0.5}
            max={1}
            value={draft.stmtAutoCommitThreshold}
            onChange={(e) => setDraft({ ...draft, stmtAutoCommitThreshold: Number(e.target.value) })}
          />
        </FormField>
      </div>

      <div className="inline-actions settings-actions">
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

      <div className="inline-actions settings-actions">
        <Button onClick={() => saveMut.mutate(draft)} disabled={saveMut.isPending || !dirty}>
          {saveMut.isPending ? 'Saving...' : 'Save statement preferences'}
        </Button>
        {dirty ? <Button variant="ghost" onClick={() => setDraft(prefsQuery.data!)}>Cancel</Button> : null}
      </div>
    </SectionCard>
  );
}
