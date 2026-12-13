import { useState } from 'react';
import { Badge, Button, Card, StatusPill } from '../../components/common/ui';
import { Input, Select } from '../../components/common/FormInput';
import type {
  ConfirmResult,
  StatementDetail,
  StatementRow,
  ValidationReport,
} from '../../services/api/statements';
import type { Account, Category, Person } from '../../types/domain';
import { formatINR } from '../../utils/format';

export const BANK_OPTIONS = [
  'HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra Bank',
  'Punjab National Bank', 'Bank of Baroda', 'Canara Bank', 'Union Bank', 'IDFC FIRST Bank',
  'IndusInd Bank', 'Yes Bank', 'Federal Bank', 'AU Small Finance Bank', 'Indian Bank',
  'American Express', 'Citibank', 'Chase', 'HSBC', 'Standard Chartered', 'Revolut', 'Wise',
];

export type RowFilter = 'ALL' | 'DEBIT' | 'CREDIT' | 'DUPLICATES' | 'REVIEW' | 'INVALID';

function fmtMoney(val: number | null | undefined, ccy: string): string {
  if (val === null || val === undefined) return '—';
  return ccy === 'INR' ? formatINR(val) : `${ccy} ${val.toFixed(2)}`;
}

export function DetectionStepCard({
  detail,
  accounts,
  persons,
  saving,
  onPatchMeta,
}: {
  detail: StatementDetail;
  accounts: Account[];
  persons: Person[];
  saving: boolean;
  onPatchMeta: (patch: Record<string, string>) => void;
}) {
  const s = detail.statement;
  return (
    <Card className="stack-md">
      <div className="flex-between">
        <div>
          <span className="eyebrow">Step 2 · Detection & Account Link</span>
          <h3 className="card-title">{s.fileName}</h3>
        </div>
        <div className="inline-actions">
          <Badge>{s.detectedFormat}</Badge>
          <StatusPill status={s.validationStatus} />
        </div>
      </div>

      <div className="import-grid tabular">
        <div className="card-sub"><div className="eyebrow">Bank / Issuer</div><div className="strong">{s.detectedBank || 'Auto-detected Generic'}</div></div>
        <div className="card-sub"><div className="eyebrow">Account / Card</div><div className="strong">{s.accountHint ? `•••• ${s.accountHint}` : 'Unspecified'} ({s.statementCategory})</div></div>
        <div className="card-sub"><div className="eyebrow">Statement Period</div><div className="strong">{s.periodStart || '—'} → {s.periodEnd || '—'}</div></div>
        <div className="card-sub"><div className="eyebrow">Currency · Pages</div><div className="strong">{s.currency} · {s.pageCount} pg(s)</div></div>
      </div>

      <div className="inline-form">
        <Select aria-label="Override Bank" value={s.detectedBank || ''} disabled={saving}
          onChange={(e) => onPatchMeta({ detectedBank: e.target.value })}>
          <option value="">Bank (Auto / Custom)</option>
          {BANK_OPTIONS.map((b) => <option key={b} value={b}>{b}</option>)}
        </Select>
        <Select aria-label="Override Statement Type" value={s.statementCategory} disabled={saving}
          onChange={(e) => onPatchMeta({ statementCategory: e.target.value })}>
          <option value="BANK">Bank Account Statement</option>
          <option value="CREDIT_CARD">Credit Card Statement</option>
        </Select>
        <Select aria-label="Target Account" value={s.targetAccountId || ''} disabled={saving}
          onChange={(e) => onPatchMeta({ targetAccountId: e.target.value })}>
          <option value="">Auto-create / match on confirm</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.institution})</option>)}
        </Select>
        <Select aria-label="Household Owner" value={s.targetPersonId || ''} disabled={saving}
          onChange={(e) => onPatchMeta({ targetPersonId: e.target.value })}>
          <option value="">Default Member</option>
          {persons.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </div>
    </Card>
  );
}

export function ReconciliationCard({
  report,
  currency,
  category,
}: {
  report: ValidationReport;
  currency: string;
  category: string;
}) {
  return (
    <Card className="stack-md">
      <div className="flex-between">
        <div>
          <span className="eyebrow">Steps 3 & 5 · Extraction & Financial Reconciliation</span>
          <h3 className="card-title">Validation Status: {report.status}</h3>
        </div>
        <StatusPill status={report.status} />
      </div>

      <div className="import-grid tabular">
        <div className="card-sub"><div className="eyebrow">Extracted Rows</div><div className="strong">{report.totalRows}</div></div>
        <div className="card-sub"><div className="eyebrow">Ready · Review · Invalid</div><div className="strong">{report.validRows} · {report.needsReviewRows} · {report.invalidRows}</div></div>
        <div className="card-sub"><div className="eyebrow">Duplicates · Excluded</div><div className="strong">{report.duplicateRows} · {report.excludedRows}</div></div>
        <div className="card-sub"><div className="eyebrow">Computed Debits</div><div className="strong text-danger">{fmtMoney(report.computedDebits, currency)}</div></div>
        <div className="card-sub"><div className="eyebrow">Computed Credits</div><div className="strong text-success">{fmtMoney(report.computedCredits, currency)}</div></div>
        {category === 'CREDIT_CARD' ? (
          <div className="card-sub"><div className="eyebrow">Card Due (Stmt vs Expected)</div><div className="strong">{fmtMoney(report.totalAmountDue, currency)} / {fmtMoney(report.expectedCardDue, currency)}</div></div>
        ) : (
          <div className="card-sub"><div className="eyebrow">Open / Closing Balance</div><div className="strong">{fmtMoney(report.openingBalance, currency)} → {fmtMoney(report.closingBalance, currency)}</div></div>
        )}
      </div>

      {report.checks.length > 0 ? (
        <ul className="muted" style={{ paddingLeft: '18px', margin: 0 }}>
          {report.checks.map((c, i) => <li key={i}>{c}</li>)}
        </ul>
      ) : null}
      {report.warnings.length > 0 ? (
        <div className="action-banner" style={{ borderLeftColor: 'var(--warning)' }}>
          <div>{report.warnings.join(' · ')}</div>
        </div>
      ) : null}
    </Card>
  );
}

export function PreviewRowsTable({
  rows,
  categories,
  currency,
  filter,
  onFilterChange,
  onEditRow,
}: {
  rows: StatementRow[];
  categories: Category[];
  currency: string;
  filter: RowFilter;
  onFilterChange: (f: RowFilter) => void;
  onEditRow: (rowId: string, patch: Record<string, unknown>) => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = rows.filter((r) => {
    if (filter === 'DEBIT' && r.direction !== 'DEBIT') return false;
    if (filter === 'CREDIT' && r.direction !== 'CREDIT') return false;
    if (filter === 'DUPLICATES' && r.duplicateClass === 'NEW') return false;
    if (filter === 'REVIEW' && r.rowStatus !== 'NEEDS_REVIEW' && r.duplicateClass !== 'PROBABLE_DUPLICATE') return false;
    if (filter === 'INVALID' && r.rowStatus !== 'INVALID' && r.rowStatus !== 'FAILED_ATTEMPT') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (r.merchant || '').toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q);
    }
    return true;
  });

  const pills: Array<[RowFilter, string]> = [
    ['ALL', `All (${rows.length})`],
    ['DEBIT', `Debits (${rows.filter((r) => r.direction === 'DEBIT').length})`],
    ['CREDIT', `Credits (${rows.filter((r) => r.direction === 'CREDIT').length})`],
    ['DUPLICATES', `Duplicates (${rows.filter((r) => r.duplicateClass !== 'NEW').length})`],
    ['REVIEW', `Needs Review (${rows.filter((r) => r.rowStatus === 'NEEDS_REVIEW').length})`],
    ['INVALID', `Invalid (${rows.filter((r) => r.rowStatus === 'INVALID' || r.rowStatus === 'FAILED_ATTEMPT').length})`],
  ];

  return (
    <Card className="stack-md">
      <div className="flex-between">
        <div>
          <span className="eyebrow">Step 4 · Interactive Transaction Preview</span>
          <h3 className="card-title">Review, Edit, or Exclude Rows Before Import</h3>
        </div>
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search merchant / narration..." aria-label="Search preview rows" />
      </div>
      <div className="inline-actions" style={{ flexWrap: 'wrap' }}>
        {pills.map(([key, label]) => (
          <Button key={key} size="sm" variant={filter === key ? 'primary' : 'ghost'} onClick={() => onFilterChange(key)}>{label}</Button>
        ))}
      </div>

      <div className="table-wrap desktop-table-view tabular">
        <table>
          <thead>
            <tr><th>Import</th><th>Date</th><th>Merchant & Narration</th><th>Category</th><th>Amount</th><th>Balance</th><th>Status</th></tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} style={{ opacity: r.included ? 1 : 0.5 }}>
                <td>
                  <input type="checkbox" checked={r.included} aria-label={`Include row ${r.rowIndex + 1}`}
                    onChange={(e) => onEditRow(r.id, { included: e.target.checked })} />
                </td>
                <td>
                  <Input defaultValue={r.txDate ? r.txDate.slice(0, 10) : ''} aria-label={`Date row ${r.rowIndex + 1}`}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== (r.txDate ? r.txDate.slice(0, 10) : '')) onEditRow(r.id, { txDate: v });
                    }} />
                </td>
                <td>
                  <Input defaultValue={r.merchant || ''} aria-label={`Merchant row ${r.rowIndex + 1}`}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== (r.merchant || '')) onEditRow(r.id, { merchant: v });
                    }} />
                  <div className="muted" style={{ fontSize: '11px' }}>{r.description}</div>
                  {r.validationNotes ? <div className="field-error" style={{ fontSize: '11px' }}>{r.validationNotes}</div> : null}
                </td>
                <td>
                  <Select value={r.categoryId || ''} aria-label={`Category row ${r.rowIndex + 1}`}
                    onChange={(e) => onEditRow(r.id, { categoryId: e.target.value })}>
                    <option value="">Uncategorized</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </td>
                <td className={r.direction === 'CREDIT' ? 'text-success strong' : 'text-danger strong'}>
                  {r.direction === 'CREDIT' ? '+' : '-'}{fmtMoney(r.amount, r.currency || currency)}
                  <div className="muted" style={{ fontSize: '11px' }}>{r.txType}{r.paymentMethod ? ` · ${r.paymentMethod}` : ''}</div>
                </td>
                <td>{fmtMoney(r.runningBalance, r.currency || currency)}</td>
                <td>
                  <StatusPill status={r.duplicateClass !== 'NEW' ? r.duplicateClass : r.rowStatus} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mobile-card-list tabular">
        {filtered.map((r) => (
          <div key={r.id} className="mobile-card-item">
            <div className="mobile-card-row">
              <label className="inline-actions">
                <input type="checkbox" checked={r.included} onChange={(e) => onEditRow(r.id, { included: e.target.checked })} />
                <strong>{r.merchant || 'Unknown'}</strong>
              </label>
              <StatusPill status={r.duplicateClass !== 'NEW' ? r.duplicateClass : r.rowStatus} />
            </div>
            <div className="mobile-card-row muted">
              <span>{r.txDate ? r.txDate.slice(0, 10) : 'Missing date'}</span>
              <strong>{r.direction === 'CREDIT' ? '+' : '-'}{fmtMoney(r.amount, r.currency || currency)}</strong>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function CompletionSummaryCard({
  result,
  onNavigate,
  onAskAi,
  onReset,
}: {
  result: ConfirmResult;
  onNavigate: (path: string) => void;
  onAskAi: () => void;
  onReset: () => void;
}) {
  return (
    <Card className="stack-md">
      <div className="flex-between">
        <div>
          <span className="eyebrow">Step 7 · Import Complete</span>
          <h3 className="card-title">Statement Successfully Integrated</h3>
        </div>
        <StatusPill status={result.validationStatus} />
      </div>
      <div className="import-grid tabular">
        <div className="card-sub"><div className="eyebrow">Confirmed Ledger</div><div className="strong text-success">{result.importedConfirmed}</div></div>
        <div className="card-sub"><div className="eyebrow">Flagged for Review</div><div className="strong">{result.importedReview}</div></div>
        <div className="card-sub"><div className="eyebrow">Duplicates Skipped</div><div className="strong">{result.skippedDuplicates}</div></div>
        <div className="card-sub"><div className="eyebrow">Excluded / Failed</div><div className="strong">{result.skippedExcluded} / {result.failedRows}</div></div>
      </div>
      <div className="inline-actions" style={{ flexWrap: 'wrap' }}>
        <Button onClick={() => onNavigate('/transactions?tab=ledger')}>View Transactions</Button>
        {result.importedReview > 0 ? (
          <Button variant="dark" onClick={() => onNavigate('/transactions?tab=review')}>Review Flagged ({result.importedReview})</Button>
        ) : null}
        <Button variant="ghost" onClick={() => onNavigate('/wealth')}>Accounts & Cards</Button>
        <Button variant="ghost" onClick={() => onNavigate('/insights')}>Financial Insights</Button>
        <Button variant="ghost" onClick={onAskAi}>Ask AI About This Statement</Button>
        <Button variant="ghost" onClick={onReset}>Import Another Statement</Button>
      </div>
    </Card>
  );
}
