import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createBankPassword,
  deleteBankPassword,
  getVaultStatus,
  listBankPasswords,
  listBankPasswordTemplates,
  rotateVaultKeys,
  updateBankPassword,
  type BankPasswordConfig,
} from '../../services/api/bankPasswords';
import { Badge, Card, EmptyState } from '../../components/common/ui';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { StatusPill } from '../../components/ui/StatusPill';
import { humanize } from './formatting';
import { FormField, Input, Select } from '../../components/common/FormInput';
import type { Person } from '../../types/domain';

interface Props {
  persons: Person[];
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function BankPasswordsCard({ persons, onNotify }: Props) {
  const client = useQueryClient();
  const [bankKey, setBankKey] = useState('HDFC');
  const [bankDisplayName, setBankDisplayName] = useState('HDFC Bank');
  const [statementKind, setStatementKind] = useState('BANK');
  const [accountLast4, setAccountLast4] = useState('');
  const [passwordMode, setPasswordMode] = useState<'MANUAL' | 'DOCUMENTED_TEMPLATE' | 'EMAIL_HINT'>('MANUAL');
  const [templateCode, setTemplateCode] = useState('');
  const [personId, setPersonId] = useState('');
  const [secretPassword, setSecretPassword] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const statusQuery = useQuery({ queryKey: ['bank-pwd-status'], queryFn: getVaultStatus });
  const rulesQuery = useQuery({ queryKey: ['bank-pwd-rules'], queryFn: () => listBankPasswords() });
  const templatesQuery = useQuery({ queryKey: ['bank-pwd-templates'], queryFn: listBankPasswordTemplates });

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['bank-pwd-status'] }),
      client.invalidateQueries({ queryKey: ['bank-pwd-rules'] }),
    ]);
  };

  const saveMut = useMutation({
    mutationFn: () => createBankPassword({
      personId: personId || undefined,
      bankKey,
      bankDisplayName: bankDisplayName.trim() || bankKey,
      statementKind,
      accountLast4: accountLast4.trim() || undefined,
      passwordMode,
      templateCode: templateCode || undefined,
      secretPassword,
    }),
    onSuccess: async () => {
      setSecretPassword('');
      setAccountLast4('');
      await refresh();
      onNotify('Bank PDF password saved encrypted in vault.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const unlockMut = useMutation({
    mutationFn: (cfg: BankPasswordConfig) => updateBankPassword(cfg.id, { resetLock: true, personId: cfg.personId }),
    onSuccess: async () => {
      await refresh();
      onNotify('Rule lock cleared.');
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const rotateMut = useMutation({
    mutationFn: () => rotateVaultKeys(),
    onSuccess: async (res) => {
      await refresh();
      onNotify(`Rotated ${res.rotated} vault rule(s) to key v${res.activeKeyVersion}.`);
    },
    onError: (e: Error) => onNotify(e.message, 'error'),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => deleteBankPassword(id),
    onSuccess: async () => {
      setDeleteId(null);
      await refresh();
      onNotify('Bank PDF password rule deleted.');
    },
    onError: (e: Error) => {
      setDeleteId(null);
      onNotify(e.message, 'error');
    },
  });

  const vault = statusQuery.data;
  const rules = rulesQuery.data || [];
  const templates = templatesQuery.data || [];
  const selectedTpl = templates.find((t) => t.templateCode === templateCode && t.bankKey === bankKey)
    || templates.find((t) => t.bankKey === bankKey);

  return (
    <Card className="stack-md">
      <div className="flex-between">
        <div>
          <h2 className="card-title">Connected banks · statement passwords</h2>
          <p className="muted">
            Passwords that open your bank and card PDF statements from Gmail. They are stored encrypted and never
            shown again.
          </p>
        </div>
        <div className="inline-actions">
          <Badge>{vault?.configured ? `Vault ready · Key v${vault.activeKeyVersion}` : 'Key not set'}</Badge>
          {vault?.configured ? (
            <Button variant="secondary" onClick={() => rotateMut.mutate()} disabled={rotateMut.isPending}>
              Rotate keys
            </Button>
          ) : null}
        </div>
      </div>

      {vault && !vault.configured ? (
        <div className="field-error">
          Bank statement passwords cannot be saved yet: the server has no encryption key for them. Ask whoever runs the server to set one up.
        </div>
      ) : null}

      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (!secretPassword.trim()) {
            onNotify('Enter the PDF statement password before saving.', 'error');
            return;
          }
          saveMut.mutate();
        }}
      >
        <FormField label="Bank or card issuer">
          <Select
            value={bankKey}
            onChange={(e) => {
              const k = e.target.value;
              setBankKey(k);
              const match = templates.find((t) => t.bankKey === k);
              setBankDisplayName(match ? match.bankDisplayName : k);
              if (match) setTemplateCode(match.templateCode);
            }}
          >
            {[
              ['HDFC', 'HDFC Bank / HDFC Card'],
              ['ICICI', 'ICICI Bank'],
              ['SBI', 'SBI / SBI Card'],
              ['AXIS', 'Axis Bank'],
              ['KOTAK', 'Kotak Mahindra Bank'],
              ['PNB', 'Punjab National Bank'],
              ['BOB', 'Bank of Baroda'],
              ['CANARA', 'Canara Bank'],
              ['IDFC_FIRST', 'IDFC FIRST Bank'],
              ['INDUSIND', 'IndusInd Bank'],
              ['YES_BANK', 'Yes Bank'],
              ['FEDERAL', 'Federal Bank'],
              ['INDIAN_BANK', 'Indian Bank'],
              ['GENERIC', 'Other / Generic'],
            ].map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </FormField>

        <FormField label="Statement type">
          <Select value={statementKind} onChange={(e) => setStatementKind(e.target.value)}>
            <option value="BANK">Bank account statement</option>
            <option value="CREDIT_CARD">Credit card statement</option>
            <option value="ALL">Both bank and card</option>
          </Select>
        </FormField>

        <FormField label="Account or card last 4 (optional)">
          <Input value={accountLast4} onChange={(e) => setAccountLast4(e.target.value)} maxLength={8} placeholder="4123" />
        </FormField>

        <FormField label="Unlock mode">
          <Select value={passwordMode} onChange={(e) => setPasswordMode(e.target.value as 'MANUAL' | 'DOCUMENTED_TEMPLATE' | 'EMAIL_HINT')}>
            <option value="MANUAL">Manual password</option>
            <option value="DOCUMENTED_TEMPLATE">Documented bank template</option>
            <option value="EMAIL_HINT">Email instruction hint</option>
          </Select>
        </FormField>

        <FormField label="Household owner (optional)">
          <Select value={personId} onChange={(e) => setPersonId(e.target.value)}>
            <option value="">Shared household</option>
            {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </FormField>

        <FormField label={selectedTpl ? `PDF Password (${selectedTpl.patternLabel})` : 'PDF Statement Password'}>
          <Input
            type="password"
            autoComplete="new-password"
            value={secretPassword}
            onChange={(e) => setSecretPassword(e.target.value)}
            placeholder={selectedTpl ? `e.g. ${selectedTpl.exampleFormat}` : 'Enter exact PDF password'}
          />
        </FormField>

        <div className="settings-align-end">
          <Button type="submit" disabled={saveMut.isPending || (vault ? !vault.configured : false)}>
            {saveMut.isPending ? 'Encrypting...' : 'Save encrypted password'}
          </Button>
        </div>
      </form>

      {selectedTpl ? (
        <div className="muted">
          Documented pattern for <strong>{selectedTpl.bankDisplayName}</strong> ({humanize(selectedTpl.statementKind)}):{' '}
          <code>{selectedTpl.patternLabel}</code> · Example: <code>{selectedTpl.exampleFormat}</code> · Confidence:{' '}
          <Badge>{humanize(selectedTpl.confidence)}</Badge>
        </div>
      ) : null}

      {rules.length ? (
        <div className="table-wrap table-stack tabular">
          <table>
            <thead>
              <tr>
                <th>Bank</th><th>Type</th><th>Last 4</th><th>Mode</th>
                <th>Secret</th><th>Key</th><th>Status</th><th>Attempts</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.bankDisplayName}</strong></td>
                  <td data-label="Type">{humanize(r.statementKind)}</td>
                  <td data-label="Last 4">{r.accountLast4 ? `•••• ${r.accountLast4}` : 'Any'}</td>
                  <td data-label="Mode"><Badge>{humanize(r.passwordMode)}</Badge></td>
                  <td data-label="Secret"><code>{r.maskedHint}</code></td>
                  <td data-label="Key">v{r.keyVersion}</td>
                  <td data-label="Status"><StatusPill status={r.locked ? 'FAILED' : (r.lastStatus || 'ACTIVE')} /></td>
                  <td data-label="Attempts">{r.failedAttempts}/{r.maxAttempts}</td>
                  <td>
                    <div className="inline-actions">
                      {r.locked ? (
                        <Button size="sm" variant="secondary" onClick={() => unlockMut.mutate(r)}>Unlock</Button>
                      ) : null}
                      <Button size="sm" variant="danger-ghost" onClick={() => setDeleteId(r.id)}>Delete</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState message="No saved bank PDF password rules yet." />}

      {deleteId ? (
        <ConfirmDialog
          variant="danger"
          title="Delete bank statement password?"
          description="Removes this encrypted password from the vault. Future locked PDFs from this bank will wait for manual entry."
          confirmLabel="Delete"
          onCancel={() => setDeleteId(null)}
          onConfirm={() => delMut.mutate(deleteId)}
        />
      ) : null}
    </Card>
  );
}
