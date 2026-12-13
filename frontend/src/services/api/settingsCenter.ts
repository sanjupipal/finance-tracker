import { deleteVoid, getJson, patchJson, postJson, postNoBodyJson, putJson } from '../http/client';
import type { CreditCard } from './creditCards';

export interface SectionStatus {
  key: string;
  title: string;
  description: string;
  status: string;
  summary: string;
}

export interface UserPreferences {
  id: string;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  language: string;
  country: string;
  state: string | null;
  timezone: string;
  dateFormat: string;
  timeFormat: string;
  firstDayOfWeek: string;
  defaultCurrency: string;
  currencyDisplayStyle: string;
  decimalPrecision: number;
  indianNumberGrouping: boolean;
  financialYearStartMonth: number;
  monthlyReportingStartDay: number;
  defaultTxDateRange: string;
  defaultDashboardPeriod: string;
  theme: string;
  layoutDensity: string;
  sidebarCollapsed: boolean;
  defaultLandingPage: string;
  chartStyle: string;
  tableDensity: string;
  reducedMotion: boolean;
  highContrast: boolean;
  updatedAt?: string;
}

export interface HouseholdPreferences {
  id: string;
  enableMerchantRules: boolean;
  enableLocalAiSuggestions: boolean;
  defaultUnmatchedCategoryId: string | null;
  reviewLowConfidenceThreshold: number;
  autoApproveThreshold: number;
  exactDedupEnabled: boolean;
  referenceDedupEnabled: boolean;
  probableDedupEnabled: boolean;
  recognizeOwnAccountTransfers: boolean;
  linkCardSettlements: boolean;
  excludeTransfersFromExpense: boolean;
  defaultTransferCategoryId: string | null;
  autoImportTrusted: boolean;
  requirePreviewBeforeImport: boolean;
  excludeFailedTransactions: boolean;
  keepSourceEvidence: boolean;
  preserveOriginalDescription: boolean;
  defaultHouseholdMonthlyBudget: number;
  budgetPeriod: string;
  needsPct: number;
  wantsPct: number;
  investmentsPct: number;
  rolloverUnusedBudgets: boolean;
  budgetResetDay: number;
  warnAt50: boolean;
  warnAt75: boolean;
  warnAt90: boolean;
  warnAt100: boolean;
  stmtAutoDetectBank: boolean;
  stmtAutoDetectKind: boolean;
  stmtOcrFallbackEnabled: boolean;
  stmtAiAssistEnabled: boolean;
  stmtMaxUploadMb: number;
  stmtRequireReconciliation: boolean;
  stmtDuplicatePolicy: string;
  stmtExcludeFailedRows: boolean;
  stmtAutoCommitThreshold: number;
  stmtTempCleanupEnabled: boolean;
  gmailSyncFrequencyMinutes: number;
  gmailFinancialFilterEnabled: boolean;
  gmailAttachmentsEnabled: boolean;
  emailRetentionDays: number;
  attachmentRetentionDays: number;
  aiHistoryRetentionDays: number;
  aiLocalOnlyMode: boolean;
  externalLlmConsent: boolean;
  aiMaskSensitiveFields: boolean;
  ragDocIndexingEnabled: boolean;
  ragTxRetrievalEnabled: boolean;
  ragSemanticSearchEnabled: boolean;
  ragHybridRetrievalEnabled: boolean;
  ragResultLimit: number;
  ragMinSimilarity: number;
  ragCitationsEnabled: boolean;
  aiTimeoutSeconds: number;
  aiMaxResponseTokens: number;
  sessionTimeoutMinutes: number;
  requireConfirmDestructive: boolean;
  lastBackupAt?: string | null;
  lastBackupChecksum?: string | null;
}

export interface NotificationPreference {
  id: string;
  alertKey: string;
  category: string;
  label: string;
  description: string | null;
  enabled: boolean;
  thresholdValue: number | null;
  frequency: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}

export interface HouseholdMemberView {
  id: string;
  name: string;
  monthlyIncome: number;
  normalizedMonthlyIncome: number;
  currency: string;
  active: boolean;
  relationship: string | null;
  incomeType: string;
  incomeFrequency: string;
  householdContributionPct: number;
  employmentStatus: string | null;
  primaryMember: boolean;
  notes: string | null;
  archivedAt: string | null;
  linkedTransactionCount: number;
  linkedAccountCount: number;
  qualityWarnings: string[];
}

export interface UpsertMemberPayload {
  name: string;
  monthlyIncome: number;
  relationship?: string;
  incomeType?: string;
  incomeFrequency?: string;
  householdContributionPct?: number;
  employmentStatus?: string;
  primaryMember?: boolean;
  notes?: string;
}

export interface AccountPrefView {
  id: string;
  name: string;
  displayName: string;
  institution: string;
  accountType: string;
  personId: string | null;
  accountGroup: string;
  includeInSafeToSpend: boolean;
  includeInNetWorth: boolean;
  includeInCashFlow: boolean;
  includeInReports: boolean;
  defaultCategoryId: string | null;
  syncPreference: string;
  lowBalanceThreshold: number | null;
  active: boolean;
}

export interface RichRule {
  id: string;
  ruleName: string | null;
  pattern: string;
  matchType: string;
  merchantName: string;
  categoryId: string;
  categoryName: string;
  direction: string | null;
  economicClass: string;
  accountId: string | null;
  cardId: string | null;
  sourceScope: string;
  priority: number;
  active: boolean;
  confidence: number | null;
  matchCount: number;
  lastMatchedAt: string | null;
}

export interface RichRulePayload {
  ruleName?: string;
  pattern: string;
  matchType: string;
  merchantName: string;
  categoryId: string;
  direction?: string;
  economicClass?: string;
  accountId?: string;
  cardId?: string;
  sourceScope?: string;
  priority?: number;
  active?: boolean;
}

export interface RuleTestResult {
  totalMatched: number;
  wouldChangeCategory: number;
  conflictingRulePatterns: string[];
  sampleMatches: Array<{
    id: string;
    txDate: string;
    merchant: string;
    amount: number;
    currentCategoryId: string;
    notes: string | null;
  }>;
  validPattern: boolean;
  validationMessage: string;
}

export interface RuleQualityIssue {
  ruleId: string;
  pattern: string;
  merchantName: string;
  severity: string;
  reason: string;
  suggestedAction: string;
}

export interface RuleHistoryEntry {
  id: string;
  ruleId: string;
  versionNumber: number;
  pattern: string;
  matchType: string;
  merchantName: string;
  categoryId: string;
  economicClass: string | null;
  priority: number;
  active: boolean;
  changeSummary: string | null;
  changedAt: string;
}

export interface RestorePreview {
  valid: boolean;
  schemaVersion: string;
  transactionsTotal: number;
  transactionsReadyToImport: number;
  duplicateOrExisting: number;
  invalidRows: number;
  errors: string[];
}

export interface SecurityEvent {
  id: string;
  eventType: string;
  actorScope: string;
  resourceType: string;
  resourceId: string;
  outcome: string;
  details: string;
  createdAt: string;
}

export const fetchOverview = () => getJson<SectionStatus[]>('/api/v1/settings-center/overview');

export const fetchUserPreferences = () =>
  getJson<UserPreferences>('/api/v1/settings-center/user-preferences');
export const saveUserPreferences = (payload: UserPreferences) =>
  putJson<UserPreferences>('/api/v1/settings-center/user-preferences', payload);
export const resetUserPreferences = () =>
  postNoBodyJson<UserPreferences>('/api/v1/settings-center/user-preferences/reset');

export const fetchHouseholdPreferences = () =>
  getJson<HouseholdPreferences>('/api/v1/settings-center/household-preferences');
export const saveHouseholdPreferences = (payload: HouseholdPreferences) =>
  putJson<HouseholdPreferences>('/api/v1/settings-center/household-preferences', payload);

export const fetchNotifications = () =>
  getJson<NotificationPreference[]>('/api/v1/settings-center/notifications');
export const updateNotification = (
  alertKey: string,
  payload: Partial<NotificationPreference>,
) => patchJson<NotificationPreference>(`/api/v1/settings-center/notifications/${encodeURIComponent(alertKey)}`, payload);

export const fetchMembers = (includeArchived = true) =>
  getJson<HouseholdMemberView[]>(`/api/v1/settings-center/members?includeArchived=${includeArchived}`);
export const createMember = (payload: UpsertMemberPayload) =>
  postJson<HouseholdMemberView>('/api/v1/settings-center/members', payload);
export const updateMember = (id: string, payload: UpsertMemberPayload) =>
  putJson<HouseholdMemberView>(`/api/v1/settings-center/members/${encodeURIComponent(id)}`, payload);
export const archiveMember = (id: string) =>
  postNoBodyJson<HouseholdMemberView>(`/api/v1/settings-center/members/${encodeURIComponent(id)}/archive`);
export const restoreMember = (id: string) =>
  postNoBodyJson<HouseholdMemberView>(`/api/v1/settings-center/members/${encodeURIComponent(id)}/restore`);
export const deleteMember = (id: string) =>
  deleteVoid(`/api/v1/settings-center/members/${encodeURIComponent(id)}`);

export const fetchAccountPrefs = () =>
  getJson<AccountPrefView[]>('/api/v1/settings-center/accounts');
export const updateAccountPref = (id: string, payload: Partial<AccountPrefView>) =>
  patchJson<AccountPrefView>(`/api/v1/settings-center/accounts/${encodeURIComponent(id)}`, payload);
export const updateCardPref = (
  id: string,
  payload: {
    warningThresholdPct?: number;
    defaultPaymentAccountId?: string;
    reminderEnabled?: boolean;
    billingCycleDay?: number;
    dueDay?: number;
    creditLimit?: number;
  },
) => patchJson<CreditCard>(`/api/v1/settings-center/cards/${encodeURIComponent(id)}`, payload);

export const fetchRichRules = () => getJson<RichRule[]>('/api/v1/settings-center/rules');
export const createRichRule = (payload: RichRulePayload) =>
  postJson<RichRule>('/api/v1/settings-center/rules', payload);
export const updateRichRule = (id: string, payload: RichRulePayload) =>
  putJson<RichRule>(`/api/v1/settings-center/rules/${encodeURIComponent(id)}`, payload);
export const testRichRule = (payload: {
  pattern: string;
  matchType: string;
  categoryId?: string;
  ruleId?: string;
}) => postJson<RuleTestResult>('/api/v1/settings-center/rules/test', payload);
export const reapplyRichRule = (id: string) =>
  postNoBodyJson<{ updated: number }>(`/api/v1/settings-center/rules/${encodeURIComponent(id)}/reapply`);
export const fetchRuleAudit = () => getJson<RuleQualityIssue[]>('/api/v1/settings-center/rules/audit');
export const fetchRuleHistory = (id: string) =>
  getJson<RuleHistoryEntry[]>(`/api/v1/settings-center/rules/${encodeURIComponent(id)}/history`);
export const rollbackRichRule = (id: string, historyId: string) =>
  postNoBodyJson<RichRule>(
    `/api/v1/settings-center/rules/${encodeURIComponent(id)}/rollback/${encodeURIComponent(historyId)}`,
  );

export const exportBackupWithManifest = (modules?: string[]) => {
  const qs = modules && modules.length ? `?modules=${encodeURIComponent(modules.join(','))}` : '';
  return getJson<Record<string, unknown>>(`/api/v1/settings-center/backup/export${qs}`);
};
export const previewBackupRestore = (payload: Record<string, unknown>) =>
  postJson<RestorePreview>('/api/v1/settings-center/backup/preview', payload);
export const restoreBackupManifested = (payload: Record<string, unknown>, mode: 'MERGE' | 'REPLACE' = 'MERGE') =>
  postJson<{ imported: number; skipped: number }>(
    `/api/v1/settings-center/backup/restore?mode=${mode}`,
    payload,
  );

export const fetchStorageOverview = () => getJson<Record<string, unknown>>('/api/v1/settings-center/storage');
export const purgeOldAttachments = (olderThanDays = 365) =>
  postNoBodyJson<{ removed: number; olderThanDays: number }>(
    `/api/v1/settings-center/storage/purge-attachments?olderThanDays=${olderThanDays}`,
  );
export const reindexRagDocuments = () =>
  postNoBodyJson<{ chunksIndexed: number }>('/api/v1/settings-center/rag/reindex');
export const clearRagChunks = () =>
  postNoBodyJson<{ cleared: boolean }>('/api/v1/settings-center/rag/clear');
export const fetchDiagnostics = () => getJson<Record<string, unknown>>('/api/v1/settings-center/diagnostics');
export const fetchSecurityEvents = () => getJson<SecurityEvent[]>('/api/v1/settings-center/security-events');
