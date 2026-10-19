export type SelectOption = { value: string; label: string };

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
}

export interface RuleView {
  pattern: string;
  merchantName: string;
  categoryId: string;
}

export interface TransactionResponse {
  id: string;
  txDate: string;
  amount: number;
  currency?: string;
  type: string;
  merchant: string;
  categoryId?: string;
  categoryName?: string;
  personId?: string;
  accountId?: string;
  source?: string;
  confidence?: number;
  status: string;
  notes?: string;
}

export interface InvestmentView {
  investmentDate: string;
  name: string;
  type: string;
  contributionAmount: number;
}

export interface GoalSummary {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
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
  savings: number;
  savingsRate: number;
}

export interface CategorySpend {
  categoryId: string;
  total: number;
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

export interface WidgetChatResponse {
  success: boolean;
  response?: string;
  conversationId?: string;
  errorMessage?: string;
}

export interface AssistantResponse {
  answer: string;
}
