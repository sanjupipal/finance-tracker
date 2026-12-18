export interface Category {
  id: string;
  name: string;
  groupType?: string;
}

export interface Person {
  id: string;
  name: string;
  monthlyIncome: number;
}

export interface Account {
  id: string;
  name: string;
  institution: string;
  accountType: string;
  personId?: string;
  currentBalance?: number | null;
  creditLimit?: number | null;
  includeInSafeToSpend?: boolean;
}

export interface RuleView {
  id?: string;
  pattern: string;
  merchantName: string;
  categoryId: string;
  categoryName?: string;
}

export interface SplitView {
  id: string;
  categoryId: string;
  amount: number;
  notes?: string;
}

export interface TransactionResponse {
  id: string;
  txDate: string;
  amount: number;
  currency?: string;
  type: string;
  subtype?: string;
  merchant: string;
  categoryId?: string;
  categoryName?: string;
  personId?: string;
  accountId?: string;
  source?: string;
  paymentMethod?: string;
  referenceId?: string;
  linkedTransactionId?: string;
  sourceDocumentId?: string;
  rawMessageId?: string;
  billId?: string;
  split?: boolean;
  splits?: SplitView[];
  tags?: string[];
  confidence?: number;
  status: string;
  notes?: string;
  flowDirection?: string;
  economicClass?: string;
  sourceEvidenceJson?: string;
}

export interface InvestmentView {
  id?: string;
  investmentDate: string;
  name: string;
  type: string;
  contributionAmount: number;
  personId?: string;
  accountId?: string;
  notes?: string;
}

export interface GoalSummary {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
  targetDate?: string | null;
  status: string;
}

export interface ImportBatchView {
  source: string;
  totalMessages: number;
  successfulMessages: number;
  reviewMessages: number;
  status: string;
  accountsCreated: number;
  rulesCreated: number;
}

export interface BudgetResponse {
  id: string;
  categoryId: string;
  categoryName: string;
  budgetAmount: number;
  actualSpent: number;
  remaining: number;
  percentage: number;
}

export interface ImportResult {
  batchId?: string;
  total: number;
  confirmed: number;
  review: number;
  ignored: number;
  duplicates: number;
  failed: number;
  accountsCreated?: number;
  rulesCreated?: number;
}

export interface SyncStats {
  totalRawMessages: number;
  processedMessages: number;
  pendingMessages: number;
  confirmedTransactions: number;
  reviewTransactions: number;
  lastSyncTime: string;
}

export interface DashboardSummary {
  yearMonth: string;
  income: number;
  expense: number;
  grossExpense?: number;
  samePeriodRefunds?: number;
  priorPeriodRefunds?: number;
  investments?: number;
  transfers?: number;
  savings: number;
  savingsRate: number;
}

export interface CategorySpend {
  categoryId: string;
  categoryName?: string;
  total: number;
}

/** A missed bill or card due. Its amount is already part of the unpaid totals. */
export interface OverdueDue {
  kind: 'BILL' | 'CARD';
  id: string;
  name: string;
  amount: number;
  dueDate: string;
}

export interface SafeToSpendResult {
  mode: 'BALANCE_BACKED' | 'CASHFLOW_ESTIMATE' | 'UNCONFIGURED';
  safeToSpend: number | null;
  liquidCash: number | null;
  unpaidBills: number;
  unpaidCardDues: number;
  budgetHeadroom: number;
  deficit: boolean;
  partialBalanceCoverage: boolean;
  untrackedAccounts: string[];
  windowDays: number;
  explanation: string;
  /** Absent from backends older than the overdue fields. */
  overdue?: boolean;
  overdueAmount?: number;
  overdueItems?: OverdueDue[];
}

export interface AccountOverview {
  id: string;
  name: string;
  institution: string;
  accountType: string;
  personId?: string;
  currentBalance: number | null;
  creditLimit: number | null;
  includeInSafeToSpend: boolean;
  periodSpend: number;
  periodIncome: number;
  transactionCount: number;
}

export interface CandidatePayment {
  id: string;
  txDate: string;
  merchant: string;
  amount: number;
}

export interface BillView {
  id: string;
  name: string;
  merchantPattern?: string;
  amount: number;
  variableAmount: boolean;
  cadence: string;
  dueDay?: number;
  nextDueDate: string;
  categoryId?: string;
  accountId?: string;
  autoPay: boolean;
  status: string;
  lastPaidTxId?: string;
  lastPaidDate?: string;
  daysUntilDue: number;
  candidatePaymentTxIds: string[];
  candidatePayments?: CandidatePayment[];
}

export interface RecurringPattern {
  merchant: string;
  estimatedAmount: number;
  cadence: string;
  occurrences: number;
  lastCharged: string;
  nextExpectedDue: string;
  trackedAsBill: boolean;
}

export interface FinancialInsight {
  id: string;
  kind: string;
  severity: string;
  title: string;
  description: string;
  amount: number;
  supportingTransactionIds: string[];
  categoryId?: string | null;
  actionRoute?: string | null;
}

export interface NetWorthSummary {
  liquidAssets: number;
  investedPrincipal: number;
  totalAssets: number;
  cardLiabilities: number;
  loanLiabilities: number;
  totalLiabilities: number;
  netWorth: number;
  trackedAccountsCount: number;
  untrackedAccountNames: string[];
  valuationNote: string;
}

export interface InboxSummary {
  needsReviewCount: number;
  pendingDuplicatesCount: number;
  totalActionable: number;
  mailboxAttentionCount: number;
}

export interface DuplicateCandidateView {
  id: string;
  status: string;
  matchScore: number;
  matchReason: string;
  primaryTx: TransactionResponse;
  candidateTx: TransactionResponse;
}

export interface DashboardOverview {
  period: { type: string; label: string; startDate: string; endDate: string };
  summary: DashboardSummary;
  previousSummary: DashboardSummary;
  expenseDelta: number;
  expenseDeltaPct: number;
  breakdown: Array<{ category_id: string; category_name: string; total: number }>;
  trend: Array<{ yearMonth: string; income: number; expense: number; savings: number }>;
  safeToSpend: SafeToSpendResult;
  accounts: AccountOverview[];
  upcomingBills: BillView[];
  recurring: RecurringPattern[];
  budgets: BudgetResponse[];
  insights: FinancialInsight[];
  goals: GoalSummary[];
  recent: TransactionResponse[];
  netWorth?: NetWorthSummary;
}

export interface SettingsData {
  persons: Person[];
  accounts: Account[];
  rules: RuleView[];
  categories: Category[];
}

export interface BackupResult {
  imported: number;
  skipped: number;
}

export interface RagAppliedScope {
  periodLabel: string;
  startDate: string;
  endDate: string;
  personId?: string | null;
  excludedTypes: string[];
  statusFilter: string;
}

export interface RagMetricItem {
  key: string;
  label: string;
  value: string;
  currency: string;
}

export interface RagTxCitation {
  id: string;
  txDate: string;
  merchant: string;
  amount: string;
  type: string;
  categoryName?: string;
}

export interface RagDocCitation {
  docId: string;
  chunkId: string;
  sourceProvider: string;
  documentType: string;
  title: string;
  snippet: string;
  score: number;
}

export interface RagCitations {
  transactions: RagTxCitation[];
  documents: RagDocCitation[];
}

export interface RagChartData {
  kind: 'BAR' | 'COMPARISON' | 'NONE';
  series: Array<{ label: string; value: number }>;
}

export interface AssistantUiContext {
  personId?: string;
  periodType?: string;
  yearMonth?: string;
  categoryId?: string;
  sourceRoute?: string;
  resetScope?: boolean;
  fromDate?: string;
  toDate?: string;
}

export interface WidgetChatResponse {
  success: boolean;
  response?: string;
  conversationId?: string;
  errorMessage?: string;
  routeType?: string;
  degradedMode?: boolean;
  appliedScope?: RagAppliedScope;
  metrics?: RagMetricItem[];
  citations?: RagCitations;
  chart?: RagChartData;
}

export interface AssistantResponse {
  answer: string;
  conversationId?: string;
  routeType?: string;
  degradedMode?: boolean;
  appliedScope?: RagAppliedScope;
  metrics?: RagMetricItem[];
  citations?: RagCitations;
  chart?: RagChartData;
}

export interface ChatHistoryMessage {
  id: string;
  role: 'USER' | 'ASSISTANT' | string;
  content: string;
  routeType?: string;
  degradedMode?: boolean;
  appliedScope?: RagAppliedScope;
  metrics?: RagMetricItem[];
  citations?: RagCitations;
  chart?: RagChartData;
}
