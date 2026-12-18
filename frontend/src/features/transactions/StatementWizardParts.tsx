import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateText } from '../../components/ui/DateText';
import { InlineAlert } from '../../components/ui/Feedback';
import { Input, Select } from '../../components/ui/Form';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Badge, StatusPill } from '../../components/ui/StatusPill';
import type {
  ConfirmResult,
  StatementDetail,
  StatementRow,
  ValidationReport,
} from '../../services/api/statements';
import type { Account, Category, Person } from '../../types/domain';
import { formatINR } from '../../utils/format';
import { codeLabel } from './labels';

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

const signed = (row: StatementRow, ccy: string) =>
  `${row.direction === 'CREDIT' ? '+' : '\u2212'}\u00a0${fmtMoney(row.amount, row.currency || ccy)}`;

function RowStatus({ row }: { row: StatementRow }) {
  return row.duplicateClass !== 'NEW' ? (
    <StatusPill status="DUPLICATE" label={codeLabel(row.duplicateClass)} />
  ) : (
    <StatusPill status={row.rowStatus} />
  );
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
          <Badge>{codeLabel(s.detectedFormat)}</Badge>
          <StatusPill status={s.validationStatus} />
        </div>
      </div>

      <div className="import-grid tabular">
        <div className="card-sub"><div className="eyebrow">Bank / Issuer</div><div className="strong">{s.detectedBank || 'Auto-detected Generic'}</div></div>
        <div className="card-sub"><div className="eyebrow">Account / Card</div><div className="strong">{s.accountHint ? `•••• ${s.accountHint}` : 'Unspecified'} ({codeLabel(s.statementCategory)})</div></div>
        <div className="card-sub"><div className="eyebrow">Statement Period</div><div className="strong"><DateText value={s.periodStart} /> → <DateText value={s.periodEnd} /></div></div>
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
          <h3 className="card-title">Validation Status: {codeLabel(report.status)}</h3>
        </div>
        <StatusPill status={report.status} />
      </div>

      <div className="import-grid tabular">
        <div className="card-sub"><div className="eyebrow">Extracted Rows</div><div className="strong">{report.totalRows}</div></div>
        <div className="card-sub"><div className="eyebrow">Ready · Review · Invalid</div><div className="strong">{report.validRows} · {report.needsReviewRows} · {report.invalidRows}</div></div>
        <div className="card-sub"><div className="eyebrow">Duplicates · Excluded</div><div className="strong">{report.duplicateRows} · {report.excludedRows}</div></div>
        <div className="card-sub"><div className="eyebrow">Computed Debits</div><div className="strong">{fmtMoney(report.computedDebits, currency)}</div></div>
        <div className="card-sub"><div className="eyebrow">Computed Credits</div><div className="strong text-positive">{fmtMoney(report.computedCredits, currency)}</div></div>
        {category === 'CREDIT_CARD' ? (
          <div className="card-sub"><div className="eyebrow">Card Due (Stmt vs Expected)</div><div className="strong">{fmtMoney(report.totalAmountDue, currency)} / {fmtMoney(report.expectedCardDue, currency)}</div></div>
        ) : (
          <div className="card-sub"><div className="eyebrow">Open / Closing Balance</div><div className="strong">{fmtMoney(report.openingBalance, currency)} → {fmtMoney(report.closingBalance, currency)}</div></div>
        )}
      </div>

      {report.checks.length > 0 ? (
        <ul className="muted check-list">
          {report.checks.map((c, i) => <li key={i}>{c}</li>)}
        </ul>
      ) : null}
      {report.warnings.length > 0 ? (
        <InlineAlert variant="warning">{report.warnings.join(' · ')}</InlineAlert>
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

  const options: Array<{ value: RowFilter; label: string }> = [
    { value: 'ALL', label: `All (${rows.length})` },
    { value: 'DEBIT', label: `Debits (${rows.filter((r) => r.direction === 'DEBIT').length})` },
    { value: 'CREDIT', label: `Credits (${rows.filter((r) => r.direction === 'CREDIT').length})` },
    { value: 'DUPLICATES', label: `Duplicates (${rows.filter((r) => r.duplicateClass !== 'NEW').length})` },
    { value: 'REVIEW', label: `Needs Review (${rows.filter((r) => r.rowStatus === 'NEEDS_REVIEW').length})` },
    { value: 'INVALID', label: `Invalid (${rows.filter((r) => r.rowStatus === 'INVALID' || r.rowStatus === 'FAILED_ATTEMPT').length})` },
  ];

  const columns: Array<Column<StatementRow>> = [
    {
      id: 'merchant',
      header: 'Import · Merchant & Narration',
      cell: (r) => (
        <div className={`preview-row${r.included ? '' : ' excluded'}`}>
          <label className="select-hit">
            <input
              type="checkbox"
              checked={r.included}
              aria-label={`Include row ${r.rowIndex + 1}`}
              onChange={(e) => onEditRow(r.id, { included: e.target.checked })}
            />
          </label>
          <div>
            <Input
              key={r.merchant}
              defaultValue={r.merchant || ''}
              aria-label={`Merchant row ${r.rowIndex + 1}`}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== (r.merchant || '')) onEditRow(r.id, { merchant: v });
              }}
            />
            <div className="tx-meta">{r.description}</div>
            {r.validationNotes ? <div className="field-error">{r.validationNotes}</div> : null}
          </div>
        </div>
      ),
    },
    {
      id: 'date',
      header: 'Date',
      cell: (r) => (
        <Input
          key={r.txDate}
          type="date"
          defaultValue={r.txDate ? r.txDate.slice(0, 10) : ''}
          aria-label={`Date row ${r.rowIndex + 1}`}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v && v !== (r.txDate ? r.txDate.slice(0, 10) : '')) onEditRow(r.id, { txDate: v });
          }}
        />
      ),
    },
    {
      id: 'category',
      header: 'Category',
      cell: (r) => (
        <Select
          value={r.categoryId || ''}
          aria-label={`Category row ${r.rowIndex + 1}`}
          onChange={(e) => onEditRow(r.id, { categoryId: e.target.value })}
        >
          <option value="">Uncategorized</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      ),
    },
    {
      id: 'amount',
      header: 'Amount',
      align: 'end',
      cell: (r) => (
        <>
          <span className={`num strong ${r.direction === 'CREDIT' ? 'amount-inflow' : 'amount-outflow'}`}>
            {signed(r, currency)}
          </span>
          <div className="tx-meta">
            {codeLabel(r.txType)}
            {r.paymentMethod ? ` · ${codeLabel(r.paymentMethod)}` : ''}
          </div>
        </>
      ),
    },
    {
      id: 'balance',
      header: 'Balance',
      align: 'end',
      cell: (r) => <span className="num">{fmtMoney(r.runningBalance, r.currency || currency)}</span>,
    },
    { id: 'status', header: 'Status', cell: (r) => <RowStatus row={r} /> },
  ];

  return (
    <Card className="stack-md">
      <div className="flex-between">
        <div>
          <span className="eyebrow">Step 4 · Transaction Preview</span>
          <h3 className="card-title">Review, edit or exclude rows before import</h3>
        </div>
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search merchant / narration..." aria-label="Search preview rows" />
      </div>
      <SegmentedControl<RowFilter> label="Filter preview rows" options={options} value={filter} onChange={onFilterChange} />
      <div className="table-scroll">
        <DataTable
          rows={filtered}
          columns={columns}
          rowKey={(r) => r.id}
          rowLabel={(r) => r.merchant || `row ${r.rowIndex + 1}`}
          caption="Statement rows"
          noun="rows"
          cap={Number.POSITIVE_INFINITY}
          resetKey={`${filter}|${search}`}
          filtered={filter !== 'ALL' || search !== ''}
          onClearFilters={() => {
            setSearch('');
            onFilterChange('ALL');
          }}
        />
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
        <div className="card-sub"><div className="eyebrow">Confirmed Ledger</div><div className="strong text-positive">{result.importedConfirmed}</div></div>
        <div className="card-sub"><div className="eyebrow">Flagged for Review</div><div className="strong">{result.importedReview}</div></div>
        <div className="card-sub"><div className="eyebrow">Duplicates Skipped</div><div className="strong">{result.skippedDuplicates}</div></div>
        <div className="card-sub"><div className="eyebrow">Excluded / Failed</div><div className="strong">{result.skippedExcluded} / {result.failedRows}</div></div>
      </div>
      <div className="inline-actions">
        <Button onClick={() => onNavigate('/transactions?tab=ledger')}>View Transactions</Button>
        {result.importedReview > 0 ? (
          <Button variant="secondary" onClick={() => onNavigate('/transactions?tab=review')}>Review Flagged ({result.importedReview})</Button>
        ) : null}
        <Button variant="secondary" onClick={() => onNavigate('/wealth')}>Accounts & Cards</Button>
        <Button variant="secondary" onClick={() => onNavigate('/insights')}>Financial Insights</Button>
        <Button variant="secondary" onClick={onAskAi}>Ask AI About This Statement</Button>
        <Button variant="secondary" onClick={onReset}>Import Another Statement</Button>
      </div>
    </Card>
  );
}
