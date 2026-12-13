import { deleteVoid, getJson, patchJson, postForm, postJson } from '../http/client';

export interface ValidationReport {
  status: 'PASSED' | 'PASSED_WITH_WARNINGS' | 'NEEDS_REVIEW' | 'FAILED';
  totalRows: number;
  validRows: number;
  needsReviewRows: number;
  invalidRows: number;
  excludedRows: number;
  duplicateRows: number;
  sortOrder: string;
  computedDebits: number;
  computedCredits: number;
  openingBalance: number | null;
  closingBalance: number | null;
  expectedClosingBalance: number | null;
  balanceDelta: number | null;
  balanceCheckApplicable: boolean;
  balanceMatched: boolean;
  runningBalanceBreaks: number;
  previousCardBalance: number | null;
  totalAmountDue: number | null;
  expectedCardDue: number | null;
  checks: string[];
  warnings: string[];
}

export interface StatementSummary {
  id: string;
  fileName: string;
  fileSize: number;
  detectedFormat: string;
  statementCategory: 'BANK' | 'CREDIT_CARD' | string;
  detectedBank: string | null;
  accountHint: string | null;
  currency: string;
  periodStart: string | null;
  periodEnd: string | null;
  pageCount: number;
  status: 'PREVIEW_READY' | 'IMPORTED' | string;
  validationStatus: 'PASSED' | 'PASSED_WITH_WARNINGS' | 'NEEDS_REVIEW' | 'FAILED' | string;
  parserVersion: string | null;
  targetAccountId: string | null;
  targetPersonId: string | null;
  importBatchId: string | null;
  createdAt: string;
  validation: ValidationReport | null;
}

export interface StatementRow {
  id: string;
  rowIndex: number;
  sourcePage: number | null;
  sourceRow: number | null;
  extractionMethod: string | null;
  rawLine: string | null;
  txDate: string | null;
  valueDate: string | null;
  postingDate: string | null;
  description: string | null;
  merchant: string | null;
  referenceId: string | null;
  utrNumber: string | null;
  upiTxId: string | null;
  chequeNumber: string | null;
  debitAmount: number | null;
  creditAmount: number | null;
  amount: number;
  currency: string;
  direction: 'DEBIT' | 'CREDIT' | string;
  runningBalance: number | null;
  txType: string;
  subtype: string | null;
  paymentMethod: string | null;
  categoryId: string | null;
  cardLast4: string | null;
  confidence: number;
  duplicateClass: 'NEW' | 'EXACT_DUPLICATE' | 'PROBABLE_DUPLICATE' | 'POSSIBLE_REVERSAL' | string;
  duplicateMatchTxId: string | null;
  rowStatus: 'READY' | 'NEEDS_REVIEW' | 'INVALID' | 'FAILED_ATTEMPT' | string;
  validationNotes: string | null;
  included: boolean;
  persistedTxId: string | null;
}

export interface StatementDetail {
  statement: StatementSummary;
  rows: StatementRow[];
}

export interface ConfirmResult {
  statementId: string;
  batchId: string;
  accountId: string | null;
  totalRows: number;
  importedConfirmed: number;
  importedReview: number;
  skippedDuplicates: number;
  skippedExcluded: number;
  failedRows: number;
  validationStatus: string;
}

export interface UploadStatementOptions {
  password?: string;
  bankHint?: string;
  kindHint?: string;
  accountId?: string;
  allowOcr?: boolean;
  allowAiFallback?: boolean;
}

export function uploadStatement(
  file: File,
  opts: UploadStatementOptions = {},
): Promise<StatementDetail> {
  return postForm<StatementDetail>('/api/v1/statements/upload', {
    file,
    password: opts.password,
    bankHint: opts.bankHint,
    kindHint: opts.kindHint,
    accountId: opts.accountId,
    allowOcr: opts.allowOcr !== undefined ? String(opts.allowOcr) : 'true',
    allowAiFallback: opts.allowAiFallback !== undefined ? String(opts.allowAiFallback) : 'false',
  });
}

export function listStatements(): Promise<StatementSummary[]> {
  return getJson<StatementSummary[]>('/api/v1/statements');
}

export function getStatementDetail(id: string): Promise<StatementDetail> {
  return getJson<StatementDetail>(`/api/v1/statements/${encodeURIComponent(id)}`);
}

export function updateStatementMetadata(
  id: string,
  payload: Partial<{
    detectedBank: string;
    statementCategory: string;
    accountHint: string;
    currency: string;
    targetAccountId: string;
    targetPersonId: string;
  }>,
): Promise<StatementDetail> {
  return patchJson<StatementDetail>(`/api/v1/statements/${encodeURIComponent(id)}`, payload);
}

export function updateStatementRow(
  statementId: string,
  rowId: string,
  payload: Partial<{
    txDate: string;
    description: string;
    merchant: string;
    amount: number;
    direction: string;
    txType: string;
    categoryId: string;
    included: boolean;
  }>,
): Promise<StatementDetail> {
  return patchJson<StatementDetail>(
    `/api/v1/statements/${encodeURIComponent(statementId)}/rows/${encodeURIComponent(rowId)}`,
    payload,
  );
}

export function confirmStatement(
  id: string,
  payload: {
    targetAccountId?: string;
    targetPersonId?: string;
    acknowledgeReconciliationMismatch?: boolean;
    updateAccountBalance?: boolean;
    updateCardDues?: boolean;
  } = {},
): Promise<ConfirmResult> {
  return postJson<ConfirmResult>(`/api/v1/statements/${encodeURIComponent(id)}/confirm`, payload);
}

export function deleteStatement(id: string): Promise<void> {
  return deleteVoid(`/api/v1/statements/${encodeURIComponent(id)}`);
}
