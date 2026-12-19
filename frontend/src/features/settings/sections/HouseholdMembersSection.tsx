import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  archiveMember,
  createMember,
  deleteMember,
  fetchMembers,
  restoreMember,
  updateMember,
  type HouseholdMemberView,
  type UpsertMemberPayload,
} from '../../../services/api/settingsCenter';
import { Badge, EmptyState } from '../../../components/common/ui';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/Dialog';
import { StatusPill } from '../../../components/ui/StatusPill';
import { FormField, Input, Select } from '../../../components/common/FormInput';
import { SectionCard } from '../components/SectionCard';
import { formatAmount } from '../../../lib/format/amount';
import { humanize } from '../formatting';

interface Props {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const EMPTY_FORM: UpsertMemberPayload = {
  name: '',
  monthlyIncome: 0,
  relationship: 'MEMBER',
  incomeType: 'SALARIED',
  incomeFrequency: 'MONTHLY',
  householdContributionPct: 0,
  employmentStatus: 'EMPLOYED',
  primaryMember: false,
  notes: '',
};

export function HouseholdMembersSection({ onNotify }: Props) {
  const client = useQueryClient();
  const [showArchived, setShowArchived] = useState(true);
  const [editing, setEditing] = useState<HouseholdMemberView | null>(null);
  const [form, setForm] = useState<UpsertMemberPayload>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<HouseholdMemberView | null>(null);

  const membersQuery = useQuery({
    queryKey: ['settings-members', showArchived],
    queryFn: () => fetchMembers(showArchived),
  });

  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['settings-members'] }),
      client.invalidateQueries({ queryKey: ['settings-overview'] }),
      client.invalidateQueries({ queryKey: ['settings'] }),
      client.invalidateQueries({ queryKey: ['reference-data'] }),
      client.invalidateQueries({ queryKey: ['persons'] }),
    ]);
  };

  const saveMut = useMutation({
    mutationFn: () => (editing ? updateMember(editing.id, form) : createMember(form)),
    onSuccess: async () => {
      const wasEdit = Boolean(editing);
      setEditing(null);
      setForm(EMPTY_FORM);
      await invalidate();
      onNotify(wasEdit ? 'Household member updated.' : 'Household member added.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const archiveMut = useMutation({
    mutationFn: (id: string) => archiveMember(id),
    onSuccess: async () => {
      await invalidate();
      onNotify('Member archived (historical transactions preserved).');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const restoreMut = useMutation({
    mutationFn: (id: string) => restoreMember(id),
    onSuccess: async () => {
      await invalidate();
      onNotify('Member restored to active household.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteMember(id),
    onSuccess: async () => {
      setDeleteTarget(null);
      await invalidate();
      onNotify('Member permanently removed.');
    },
    onError: (e: Error) => {
      setDeleteTarget(null);
      onNotify(e.message, 'error');
    },
  });

  const startEdit = (m: HouseholdMemberView) => {
    setEditing(m);
    setForm({
      name: m.name,
      monthlyIncome: m.monthlyIncome,
      relationship: m.relationship || 'MEMBER',
      incomeType: m.incomeType || 'SALARIED',
      incomeFrequency: m.incomeFrequency || 'MONTHLY',
      householdContributionPct: m.householdContributionPct ?? 0,
      employmentStatus: m.employmentStatus || 'EMPLOYED',
      primaryMember: m.primaryMember,
      notes: m.notes || '',
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    saveMut.mutate();
  };

  const members = membersQuery.data || [];
  const totalNormalizedMonthly = members
    .filter((m) => m.active)
    .reduce((acc, m) => acc + (m.normalizedMonthlyIncome || 0), 0);

  return (
    <div className="stack-md">
      <SectionCard
        title="Household members and expected income"
        subtitle="Configured income informs budget planning separately from actual imported salary credits. Archived members retain all historical transactions."
        right={
          <>
            <Badge>Monthly baseline: {formatAmount(totalNormalizedMonthly, { precision: 'paise' })}</Badge>
            <label className="chip-check">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              <span>Show archived</span>
            </label>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="form-grid settings-card-head">
          <FormField label="Full name">
            <Input
              aria-label="Member full name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Sanju"
              required
            />
          </FormField>
          <FormField label="Configured amount (₹)">
            <Input
              aria-label="Member configured income"
              type="number"
              min="0"
              step="0.01"
              value={form.monthlyIncome}
              onChange={(e) => setForm({ ...form, monthlyIncome: Number(e.target.value) })}
              required
            />
          </FormField>
          <FormField label="Frequency">
            <Select
              aria-label="Income frequency"
              value={form.incomeFrequency}
              onChange={(e) => setForm({ ...form, incomeFrequency: e.target.value })}
            >
              <option value="MONTHLY">Monthly</option>
              <option value="ANNUAL">Annual (/ 12)</option>
              <option value="QUARTERLY">Quarterly (/ 3)</option>
            </Select>
          </FormField>
          <FormField label="Income type">
            <Select
              aria-label="Income type"
              value={form.incomeType}
              onChange={(e) => setForm({ ...form, incomeType: e.target.value })}
            >
              <option value="SALARIED">Fixed salary</option>
              <option value="VARIABLE">Variable income</option>
              <option value="BUSINESS">Business income</option>
              <option value="FREELANCE">Freelance</option>
              <option value="IRREGULAR">Irregular</option>
              <option value="NONE">Dependent / None</option>
            </Select>
          </FormField>
          <FormField label="Relationship">
            <Select
              aria-label="Relationship"
              value={form.relationship || 'MEMBER'}
              onChange={(e) => setForm({ ...form, relationship: e.target.value })}
            >
              <option value="PRIMARY">Primary earner</option>
              <option value="SPOUSE">Spouse / Partner</option>
              <option value="CHILD">Child</option>
              <option value="PARENT">Parent</option>
              <option value="MEMBER">Household member</option>
            </Select>
          </FormField>
          <FormField label="Contribution %">
            <Input
              aria-label="Contribution percentage"
              type="number"
              min={0}
              max={100}
              value={form.householdContributionPct ?? 0}
              onChange={(e) => setForm({ ...form, householdContributionPct: Number(e.target.value) })}
            />
          </FormField>
          <FormField label="Notes">
            <Input
              aria-label="Member notes"
              value={form.notes || ''}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional note"
            />
          </FormField>
          <div className="inline-actions settings-align-end">
            <Button type="submit" disabled={saveMut.isPending}>
              {editing ? 'Update member' : 'Add member'}
            </Button>
            {editing ? (
              <Button variant="secondary" onClick={() => { setEditing(null); setForm(EMPTY_FORM); }}>
                Cancel
              </Button>
            ) : null}
          </div>
        </form>

        {members.length === 0 ? (
          <EmptyState message="No household members found. Add one above." />
        ) : (
          <div className="table-wrap table-stack">
            <table className="table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Income config</th>
                  <th>Normalized / mo</th>
                  <th>Linked records</th>
                  <th>Data quality</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <div className="strong">
                        {m.name} {m.primaryMember ? <Badge>Primary</Badge> : null}{' '}
                        {!m.active ? <Badge>Archived</Badge> : null}
                      </div>
                      <div className="muted">{humanize(m.relationship || 'MEMBER')} · {humanize(m.incomeType)}</div>
                    </td>
                    <td data-label="Income config">
                      {formatAmount(m.monthlyIncome, { precision: 'paise' })} <span className="muted">({humanize(m.incomeFrequency)})</span>
                    </td>
                    <td data-label="Normalized / mo" className="strong tabular">{formatAmount(m.normalizedMonthlyIncome, { precision: 'paise' })}</td>
                    <td data-label="Linked records" className="muted">
                      {m.linkedTransactionCount} txns · {m.linkedAccountCount} accts
                    </td>
                    <td data-label="Data quality">
                      {m.qualityWarnings?.length ? (
                        m.qualityWarnings.map((w, idx) => (
                          <div key={idx} className="settings-warning">
                            ⚠ {w}
                          </div>
                        ))
                      ) : (
                        <StatusPill status="OK" />
                      )}
                    </td>
                    <td className="num">
                      <div className="inline-actions settings-row-actions">
                        <Button size="sm" variant="secondary" onClick={() => startEdit(m)}>Edit</Button>
                        {m.active ? (
                          <Button size="sm" variant="secondary" onClick={() => archiveMut.mutate(m.id)}>Archive</Button>
                        ) : (
                          <Button size="sm" variant="secondary" onClick={() => restoreMut.mutate(m.id)}>Restore</Button>
                        )}
                        <Button
                          size="sm"
                          variant="danger-ghost"
                          disabled={m.linkedTransactionCount > 0 || m.linkedAccountCount > 0}
                          onClick={() => setDeleteTarget(m)}
                        >
                          Remove
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {deleteTarget ? (
        <ConfirmDialog
          variant="danger"
          title={`Remove ${deleteTarget.name}?`}
          description="Permanently removes this member. Only members with no transactions or accounts can be removed."
          confirmLabel="Remove"
          onConfirm={() => deleteMut.mutate(deleteTarget.id)}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}
