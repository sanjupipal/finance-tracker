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
import { Badge, EmptyState } from '../../../components/common/ui';
import { ActionMenu } from '../../../components/ui/ActionMenu';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog, Drawer } from '../../../components/ui/Dialog';
import { StatusPill } from '../../../components/ui/StatusPill';
import { useAuthorization } from '../../../security/useAuthorization';
import { formatTimestamp, humanize } from '../formatting';
import { FormField, Input, Select } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import type { Category } from '../../../types/domain';
import { formatAmount } from '../../../lib/format/amount';
import { formatShortDate } from '../../../lib/format/date';

interface Props {
  categories: Category[];
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const ECONOMIC_CLASSES = [
  'EXPENSE', 'INCOME', 'INTERNAL_TRANSFER', 'EXTERNAL_TRANSFER', 'CREDIT_CARD_PAYMENT',
  'REFUND', 'REVERSAL', 'INVESTMENT', 'BANK_CHARGE', 'LOAN_REPAYMENT', 'CASHBACK', 'TAX', 'UNKNOWN',
];

const emptyRule = (categoryId: string): RichRulePayload => ({
  ruleName: '',
  pattern: '',
  matchType: 'CONTAINS',
  merchantName: '',
  categoryId,
  economicClass: 'EXPENSE',
  priority: 50,
  active: true,
  sourceScope: 'ALL',
});

export function MerchantRulesSection({ categories, onNotify }: Props) {
  const client = useQueryClient();
  const { can } = useAuthorization();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RichRule | null>(null);
  const [form, setForm] = useState<RichRulePayload>(() => emptyRule(categories[0]?.id || ''));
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
      closeForm();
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

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    setTestResult(null);
    setForm(emptyRule(categories[0]?.id || ''));
  };

  const startEdit = (r: RichRule) => {
    setFormOpen(true);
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
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  const deleteTarget = rules.find((r) => r.id === deleteId);

  return (
    <div className="stack-md">
      {issues.length > 0 ? (
        <SectionCard
          title={`Rules to check (${issues.length})`}
          subtitle="Patterns that look too broad or like message boilerplate. Nothing is deleted automatically."
        >
          <div className="stack-sm">
            {issues.map((iss, idx) => (
              <div
                key={`${iss.ruleId}-${idx}`}
                className="flex-between settings-tile"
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
                        <Button variant="secondary" onClick={() => startEdit(target)}>Refine</Button>
                        {target.active ? (
                          <Button variant="secondary" onClick={() => disableMut.mutate(target)}>Disable</Button>
                        ) : null}
                      </>
                    );
                  })()}
                  <PermissionGuard permission="merchant-rules.manage">
                    <Button variant="danger-ghost" onClick={() => setDeleteId(iss.ruleId)}>Delete</Button>
                  </PermissionGuard>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}

      <Drawer open={formOpen} title={editing ? 'Edit rule' : 'New rule'} onClose={closeForm}>
        <p className="muted">Exact matches win, then the lowest priority number. Test against your ledger before saving.</p>
        <form onSubmit={handleSubmit} className="stack-md">
          <div className="settings-form-single">
            <FormField label="Pattern">
              <Input
                aria-label="Rule pattern"
                value={form.pattern}
                onChange={(e) => setForm({ ...form, pattern: e.target.value })}
                placeholder="e.g., SWIGGY or ^ZOMATO.*"
                required
              />
            </FormField>
            <FormField label="Match type">
              <Select
                aria-label="Match type"
                value={form.matchType}
                onChange={(e) => setForm({ ...form, matchType: e.target.value })}
              >
                <option value="EXACT">Exact merchant</option>
                <option value="CONTAINS">Contains</option>
                <option value="STARTS_WITH">Starts with</option>
                <option value="ENDS_WITH">Ends with</option>
                <option value="REGEX">Safe regex (≤100 chars)</option>
              </Select>
            </FormField>
            <FormField label="Normalized merchant">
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
            <FormField label="Economic classification">
              <Select
                aria-label="Economic classification"
                value={form.economicClass || 'EXPENSE'}
                onChange={(e) => setForm({ ...form, economicClass: e.target.value })}
              >
                {ECONOMIC_CLASSES.map((ec) => (
                  <option key={ec} value={ec}>{humanize(ec)}</option>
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
            <FormField label="Source scope">
              <Select
                aria-label="Source scope"
                value={form.sourceScope || 'ALL'}
                onChange={(e) => setForm({ ...form, sourceScope: e.target.value })}
              >
                <option value="ALL">All sources</option>
                <option value="GMAIL">Gmail only</option>
                <option value="STATEMENT">Statements only</option>
                <option value="MANUAL">Manual only</option>
              </Select>
            </FormField>
            <div className="inline-actions">
              <Button
                variant="secondary"
                disabled={!form.pattern.trim() || testMut.isPending}
                onClick={() => testMut.mutate()}
              >
                {testMut.isPending ? 'Testing...' : 'Test rule impact'}
              </Button>
              <Button type="submit" disabled={saveMut.isPending}>
                {editing ? 'Update rule' : 'Save rule'}
              </Button>
              <Button variant="ghost" onClick={closeForm}>
                Cancel
              </Button>
            </div>
          </div>

          {testResult ? (
            <div className="settings-tile" role="status">
              <div className="flex-between">
                <strong>
                  {testResult.validPattern
                    ? `Matched ${testResult.totalMatched} ledger transaction(s); ${testResult.wouldChangeCategory} would change category`
                    : `Invalid pattern: ${testResult.validationMessage}`}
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
                <ul className="settings-matches">
                  {testResult.sampleMatches.slice(0, 5).map((m) => (
                    <li key={m.id}>
                      {formatShortDate(m.txDate)} · {m.merchant} · {formatAmount(m.amount, { precision: 'paise' })} ({categoryName(m.currentCategoryId)})
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </form>
      </Drawer>

      <SectionCard
        title={`Configured rules (${rules.length})`}
        subtitle="Sorted by priority, lowest number first"
        right={<Button onClick={() => setFormOpen(true)}>Add rule</Button>}
      >
        {rules.length === 0 ? (
          <EmptyState message="No merchant rules yet. Add a rule to categorise a merchant automatically." />
        ) : (
          <div className="table-wrap table-stack">
            <table className="table">
              <thead>
                <tr>
                  <th>Pri</th>
                  <th>Pattern and match type</th>
                  <th>Normalized merchant</th>
                  <th>Category and class</th>
                  <th>Status</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Priority" className="tabular">{r.priority}</td>
                    <td data-label="Pattern and match type">
                      <code>{r.pattern}</code> <Badge>{humanize(r.matchType)}</Badge>
                    </td>
                    <td data-label="Normalized merchant" className="strong">{r.merchantName}</td>
                    <td data-label="Category and class">
                      <Badge>{r.categoryName || r.categoryId}</Badge>{' '}
                      <span className="muted">{humanize(r.economicClass)}</span>
                    </td>
                    <td data-label="Status">
                      <StatusPill status={r.active ? 'ACTIVE' : 'PAUSED'} />
                    </td>
                    <td className="num">
                      <ActionMenu
                        label={`Actions for rule ${r.pattern}`}
                        items={[
                          { id: 'edit', label: 'Edit', onSelect: () => startEdit(r) },
                          { id: 'toggle', label: r.active ? 'Pause' : 'Enable', onSelect: () => disableMut.mutate(r) },
                          { id: 'history', label: 'History', onSelect: () => setHistoryRuleId(r.id) },
                          { id: 'reapply', label: 'Reapply', onSelect: () => setReapplyRuleId(r.id) },
                          ...(can('merchant-rules.manage')
                            ? [{ id: 'delete', label: 'Delete', tone: 'danger' as const, onSelect: () => setDeleteId(r.id) }]
                            : []),
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <Drawer open={Boolean(historyRuleId)} title="Rule history" onClose={() => setHistoryRuleId(null)}>
        {historyQuery.isLoading ? (
          <p className="muted" role="status">Loading history...</p>
        ) : (historyQuery.data || []).length === 0 ? (
          <p className="muted">No earlier versions recorded yet.</p>
        ) : (
          <div className="stack-sm">
            {(historyQuery.data || []).map((h) => (
              <div key={h.id} className="flex-between settings-tile">
                <div>
                  <div className="strong">
                    v{h.versionNumber}: <code>{h.pattern}</code> ({humanize(h.matchType)}) → {categoryName(h.categoryId)}
                  </div>
                  <div className="muted">{h.changeSummary || 'Updated'} · {formatTimestamp(h.changedAt)}</div>
                </div>
                <Button variant="secondary" onClick={() => rollbackMut.mutate({ ruleId: h.ruleId, historyId: h.id })}>
                  Rollback to v{h.versionNumber}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Drawer>

      {reapplyRuleId ? (
        <ConfirmDialog
          title="Reapply rule to historical transactions?"
          description="Changes the category and classification of existing transactions that match. Test the rule first if unsure."
          confirmLabel="Reapply to History"
          onConfirm={() => reapplyMut.mutate(reapplyRuleId)}
          onCancel={() => setReapplyRuleId(null)}
        />
      ) : null}

      {deleteId ? (
        <ConfirmDialog
          variant="danger"
          title={deleteTarget ? `Delete rule ${deleteTarget.pattern}?` : 'Delete merchant rule?'}
          description="Existing categorized transactions remain unchanged; future transactions will no longer match this rule."
          confirmLabel="Delete"
          onConfirm={() => deleteMut.mutate(deleteId)}
          onCancel={() => setDeleteId(null)}
        />
      ) : null}
    </div>
  );
}
