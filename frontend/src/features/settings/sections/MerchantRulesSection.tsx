import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteRule } from '../../../services/api/settings';
import { PermissionGuard } from '../../../security/PermissionGuard';
import {
  createRichRule,
  fetchRichRules,
  fetchRuleAudit,
  fetchRuleHistory,
  reapplyRichRule,
  rollbackRichRule,
  testRichRule,
  updateRichRule,
  type RichRule,
  type RichRulePayload,
  type RuleTestResult,
} from '../../../services/api/settingsCenter';
import { Badge, Button, ConfirmDialog, EmptyState, StatusPill } from '../../../components/common/ui';
import { FormField, Input, Select } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import type { Category } from '../../../types/domain';
import { formatINR } from '../../../utils/format';

interface Props {
  categories: Category[];
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const ECONOMIC_CLASSES = [
  'EXPENSE', 'INCOME', 'INTERNAL_TRANSFER', 'EXTERNAL_TRANSFER', 'CREDIT_CARD_PAYMENT',
  'REFUND', 'REVERSAL', 'INVESTMENT', 'BANK_CHARGE', 'LOAN_REPAYMENT', 'CASHBACK', 'TAX', 'UNKNOWN',
];

export function MerchantRulesSection({ categories, onNotify }: Props) {
  const client = useQueryClient();
  const [editing, setEditing] = useState<RichRule | null>(null);
  const [form, setForm] = useState<RichRulePayload>({
    ruleName: '',
    pattern: '',
    matchType: 'CONTAINS',
    merchantName: '',
    categoryId: categories[0]?.id || '',
    economicClass: 'EXPENSE',
    priority: 50,
    active: true,
    sourceScope: 'ALL',
  });
  const [testResult, setTestResult] = useState<RuleTestResult | null>(null);
  const [historyRuleId, setHistoryRuleId] = useState<string | null>(null);
  const [reapplyRuleId, setReapplyRuleId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const rulesQuery = useQuery({ queryKey: ['settings-rules'], queryFn: fetchRichRules });
  const auditQuery = useQuery({ queryKey: ['settings-rules-audit'], queryFn: fetchRuleAudit });
  const historyQuery = useQuery({
    queryKey: ['settings-rule-history', historyRuleId],
    queryFn: () => fetchRuleHistory(historyRuleId!),
    enabled: Boolean(historyRuleId),
  });

  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['settings-rules'] }),
      client.invalidateQueries({ queryKey: ['settings-rules-audit'] }),
      client.invalidateQueries({ queryKey: ['settings-rule-history'] }),
      client.invalidateQueries({ queryKey: ['settings-overview'] }),
      client.invalidateQueries({ queryKey: ['settings'] }),
    ]);
  };

  const saveMut = useMutation({
    mutationFn: () => (editing ? updateRichRule(editing.id, form) : createRichRule(form)),
    onSuccess: async () => {
      const wasEdit = Boolean(editing);
      setEditing(null);
      setTestResult(null);
      setForm({
        ruleName: '',
        pattern: '',
        matchType: 'CONTAINS',
        merchantName: '',
        categoryId: categories[0]?.id || '',
        economicClass: 'EXPENSE',
        priority: 50,
        active: true,
        sourceScope: 'ALL',
      });
      await invalidate();
      onNotify(wasEdit ? 'Rule updated (version snapshot saved).' : 'Rule created.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const testMut = useMutation({
    mutationFn: () => testRichRule({
      pattern: form.pattern,
      matchType: form.matchType,
      categoryId: form.categoryId,
      ruleId: editing?.id,
    }),
    onSuccess: (res) => setTestResult(res),
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const reapplyMut = useMutation({
    mutationFn: (id: string) => reapplyRichRule(id),
    onSuccess: async (res) => {
      setReapplyRuleId(null);
      await invalidate();
      onNotify(`Reapplied rule to ${res.updated} historical transaction(s).`);
    },
    onError: (e: Error) => {
      setReapplyRuleId(null);
      onNotify(e.message, 'error');
    },
  });

  const rollbackMut = useMutation({
    mutationFn: ({ ruleId, historyId }: { ruleId: string; historyId: string }) =>
      rollbackRichRule(ruleId, historyId),
    onSuccess: async () => {
      await invalidate();
      onNotify('Rolled back rule to selected version.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const disableMut = useMutation({
    mutationFn: (r: RichRule) => updateRichRule(r.id, {
      ruleName: r.ruleName || r.merchantName,
      pattern: r.pattern,
      matchType: r.matchType,
      merchantName: r.merchantName,
      categoryId: r.categoryId,
      economicClass: r.economicClass,
      priority: r.priority,
      active: !r.active,
      sourceScope: r.sourceScope,
    }),
    onSuccess: async () => {
      await invalidate();
      onNotify('Rule active state updated.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteRule(id),
    onSuccess: async () => {
      setDeleteId(null);
      await invalidate();
      onNotify('Merchant rule deleted.');
    },
    onError: (e: Error) => {
      setDeleteId(null);
      onNotify(e.message, 'error');
    },
  });

  const startEdit = (r: RichRule) => {
    setEditing(r);
    setTestResult(null);
    setForm({
      ruleName: r.ruleName || r.merchantName,
      pattern: r.pattern,
      matchType: r.matchType || 'CONTAINS',
      merchantName: r.merchantName,
      categoryId: r.categoryId,
      economicClass: r.economicClass || 'EXPENSE',
      priority: r.priority,
      active: r.active,
      sourceScope: r.sourceScope || 'ALL',
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.pattern.trim() || !form.merchantName.trim() || !form.categoryId) return;
    saveMut.mutate();
  };

  const rules = rulesQuery.data || [];
  const issues = auditQuery.data || [];

  return (
    <div className="stack-md">
      {issues.length > 0 ? (
        <SectionCard
          title={`Rule Quality Audit (${issues.length} issue${issues.length === 1 ? '' : 's'} detected)`}
          subtitle="Review flagged patterns (boilerplate email/SMS text fragments, overly generic tokens, or transfer/expense mismatches). Nothing is deleted automatically."
        >
          <div className="stack-sm">
            {issues.map((iss, idx) => (
              <div
                key={`${iss.ruleId}-${idx}`}
                className="flex-between"
                style={{ padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}
              >
                <div>
                  <div className="strong">
                    <StatusPill status={iss.severity} />{' '}
                    <code>{iss.pattern}</code> → {iss.merchantName}
                  </div>
                  <div className="muted">{iss.reason} Recommendation: {iss.suggestedAction}</div>
                </div>
                <div className="inline-actions">
                  {(() => {
                    const target = rules.find((r) => r.id === iss.ruleId);
                    if (!target) return null;
                    return (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => startEdit(target)}>Refine</Button>
                        {target.active ? (
                          <Button size="sm" variant="ghost" onClick={() => disableMut.mutate(target)}>Disable</Button>
                        ) : null}
                      </>
                    );
                  })()}
                  <PermissionGuard permission="merchant-rules.manage">
                    <Button size="sm" variant="danger" onClick={() => setDeleteId(iss.ruleId)}>Delete</Button>
                  </PermissionGuard>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Merchant Auto-Categorization Rule Builder & Live Tester"
        subtitle="Deterministic precedence: Exact Match > Lower Priority Number > Broad Contains. Test against historical ledger before saving."
      >
        <form onSubmit={handleSubmit} className="stack-md">
          <div className="form-grid">
            <FormField label="Pattern">
              <Input
                aria-label="Rule pattern"
                value={form.pattern}
                onChange={(e) => setForm({ ...form, pattern: e.target.value })}
                placeholder="e.g., SWIGGY or ^ZOMATO.*"
                required
              />
            </FormField>
            <FormField label="Match Type">
              <Select
                aria-label="Match type"
                value={form.matchType}
                onChange={(e) => setForm({ ...form, matchType: e.target.value })}
              >
                <option value="EXACT">Exact Merchant</option>
                <option value="CONTAINS">Contains</option>
                <option value="STARTS_WITH">Starts With</option>
                <option value="ENDS_WITH">Ends With</option>
                <option value="REGEX">Safe Regex (≤100 chars)</option>
              </Select>
            </FormField>
            <FormField label="Normalized Merchant">
              <Input
                aria-label="Normalized merchant"
                value={form.merchantName}
                onChange={(e) => setForm({ ...form, merchantName: e.target.value })}
                placeholder="Swiggy"
                required
              />
            </FormField>
            <FormField label="Category">
              <Select
                aria-label="Rule category"
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </FormField>
            <FormField label="Economic Classification">
              <Select
                aria-label="Economic classification"
                value={form.economicClass || 'EXPENSE'}
                onChange={(e) => setForm({ ...form, economicClass: e.target.value })}
              >
                {ECONOMIC_CLASSES.map((ec) => (
                  <option key={ec} value={ec}>{ec}</option>
                ))}
              </Select>
            </FormField>
            <FormField label="Priority (1=highest)">
              <Input
                aria-label="Rule priority"
                type="number"
                min={1}
                max={1000}
                value={form.priority ?? 50}
                onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
              />
            </FormField>
            <FormField label="Source Scope">
              <Select
                aria-label="Source scope"
                value={form.sourceScope || 'ALL'}
                onChange={(e) => setForm({ ...form, sourceScope: e.target.value })}
              >
                <option value="ALL">All Sources</option>
                <option value="GMAIL">Gmail Only</option>
                <option value="STATEMENT">Statements Only</option>
                <option value="MANUAL">Manual Only</option>
              </Select>
            </FormField>
            <div className="inline-actions" style={{ alignSelf: 'end' }}>
              <Button
                type="button"
                variant="ghost"
                disabled={!form.pattern.trim() || testMut.isPending}
                onClick={() => testMut.mutate()}
              >
                {testMut.isPending ? 'Testing...' : 'Test Rule Impact'}
              </Button>
              <Button type="submit" disabled={saveMut.isPending}>
                {editing ? 'Update Rule' : 'Save Rule'}
              </Button>
              {editing ? (
                <Button type="button" variant="ghost" onClick={() => { setEditing(null); setTestResult(null); }}>
                  Cancel
                </Button>
              ) : null}
            </div>
          </div>

          {testResult ? (
            <div
              style={{
                padding: 12,
                borderRadius: 'var(--radius-sm)',
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="flex-between">
                <strong>
                  {testResult.validPattern
                    ? `Matched ${testResult.totalMatched} ledger transaction(s); ${testResult.wouldChangeCategory} would change category`
                    : `Invalid Pattern: ${testResult.validationMessage}`}
                </strong>
                <StatusPill
                  status={testResult.conflictingRulePatterns.length > 0 ? 'WARNING' : 'OK'}
                  label={
                    testResult.conflictingRulePatterns.length > 0
                      ? `${testResult.conflictingRulePatterns.length} overlapping rule(s)`
                      : 'No conflicts'
                  }
                />
              </div>
              {testResult.conflictingRulePatterns.length > 0 ? (
                <div className="muted">Conflicts: {testResult.conflictingRulePatterns.join(', ')}</div>
              ) : null}
              {testResult.sampleMatches.length > 0 ? (
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12.5 }}>
                  {testResult.sampleMatches.slice(0, 5).map((m) => (
                    <li key={m.id}>
                      {m.txDate.slice(0, 10)} · {m.merchant} · {formatINR(m.amount)} ({m.currentCategoryId})
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </form>
      </SectionCard>

      <SectionCard title={`Configured Rules (${rules.length})`} subtitle="Sorted by priority ascending">
        {rules.length === 0 ? (
          <EmptyState message="No merchant rules configured yet. Add rules above or test patterns against existing transactions." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Pri</th>
                  <th>Pattern & Match Type</th>
                  <th>Normalized Merchant</th>
                  <th>Category & Class</th>
                  <th>Status</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td className="tabular">{r.priority}</td>
                    <td>
                      <code>{r.pattern}</code> <Badge>{r.matchType}</Badge>
                    </td>
                    <td className="strong">{r.merchantName}</td>
                    <td>
                      <Badge>{r.categoryName || r.categoryId}</Badge>{' '}
                      <span className="muted">{r.economicClass}</span>
                    </td>
                    <td>
                      <StatusPill status={r.active ? 'ACTIVE' : 'PAUSED'} />
                    </td>
                    <td className="num">
                      <div className="inline-actions" style={{ justifyContent: 'flex-end' }}>
                        <Button size="sm" variant="ghost" onClick={() => startEdit(r)}>Edit</Button>
                        <Button size="sm" variant="ghost" onClick={() => disableMut.mutate(r)}>
                          {r.active ? 'Pause' : 'Enable'}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setHistoryRuleId(r.id)}>History</Button>
                        <Button size="sm" variant="ghost" onClick={() => setReapplyRuleId(r.id)}>Reapply</Button>
                        <PermissionGuard permission="merchant-rules.manage">
                          <Button size="sm" variant="danger" onClick={() => setDeleteId(r.id)}>Delete</Button>
                        </PermissionGuard>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {historyRuleId ? (
        <SectionCard
          title="Rule Revision History & Rollback"
          right={<Button size="sm" variant="ghost" onClick={() => setHistoryRuleId(null)}>Close</Button>}
        >
          {(historyQuery.data || []).length === 0 ? (
            <p className="muted">No revision snapshots recorded yet.</p>
          ) : (
            <div className="stack-sm">
              {(historyQuery.data || []).map((h) => (
                <div key={h.id} className="flex-between" style={{ padding: 8, borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <div className="strong">v{h.versionNumber}: <code>{h.pattern}</code> ({h.matchType}) → {h.categoryId}</div>
                    <div className="muted">{h.changeSummary || 'Updated'} · {h.changedAt}</div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => rollbackMut.mutate({ ruleId: h.ruleId, historyId: h.id })}
                  >
                    Rollback to v{h.versionNumber}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      ) : null}

      {reapplyRuleId ? (
        <ConfirmDialog
          title="Reapply rule to historical transactions?"
          description="This updates category and economic class on existing matching ledger records. Run 'Test Rule Impact' first if unsure."
          confirmLabel="Reapply to History"
          onConfirm={() => reapplyMut.mutate(reapplyRuleId)}
          onCancel={() => setReapplyRuleId(null)}
        />
      ) : null}

      {deleteId ? (
        <ConfirmDialog
          title="Delete merchant rule?"
          description="Existing categorized transactions remain unchanged; future transactions will no longer match this rule."
          confirmLabel="Delete"
          onConfirm={() => deleteMut.mutate(deleteId)}
          onCancel={() => setDeleteId(null)}
        />
      ) : null}
    </div>
  );
}
