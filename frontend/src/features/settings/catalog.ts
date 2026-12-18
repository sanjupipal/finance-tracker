import {
  SETTINGS_SECTION_POLICIES,
  type SettingsGroup,
  type SettingsSectionKey,
  type SettingsSectionPolicy,
} from '../../security/settings-sections';

/**
 * Presentation data for each settings section. Which group a section belongs to and who may open
 * it comes only from `SETTINGS_SECTION_POLICIES`; this table adds titles, copy and search keywords.
 * `Record<SettingsSectionKey, …>` makes the compiler reject a section without presentation data.
 */
interface SectionCopy {
  title: string;
  description: string;
  keywords: readonly string[];
}

const SECTION_COPY: Record<SettingsSectionKey, SectionCopy> = {
  profile: {
    title: 'Profile',
    description: 'Your name, sign-in email, role and account details',
    keywords: ['profile', 'name', 'email', 'account', 'role'],
  },
  security: {
    title: 'Security',
    description: 'Change your password, review recent activity and manage signed-in devices',
    keywords: ['security', 'password', 'session', 'device', 'activity', 'sign out'],
  },
  preferences: {
    title: 'Preferences',
    description: 'Theme, density, currency, date & number formats, region and defaults',
    keywords: ['preferences', 'theme', 'dark', 'light', 'compact', 'contrast', 'motion', 'currency', 'inr', 'date', 'fy', 'timezone', 'language', 'format'],
  },
  notifications: {
    title: 'Notifications',
    description: 'Budget, bill due, card utilization & anomaly alerts for your account',
    keywords: ['notification', 'alert', 'quiet hours', 'reminder', 'threshold'],
  },
  household: {
    title: 'Household & Members',
    description: 'Members, income frequency, quality warnings, archive/restore',
    keywords: ['member', 'household', 'income', 'salary'],
  },
  accounts: {
    title: 'Accounts & Cards',
    description: 'Net worth inclusion, low-balance alerts, billing cycles & limits',
    keywords: ['account', 'card', 'credit', 'billing', 'due', 'net worth', 'wealth'],
  },
  rules: {
    title: 'Transactions & Categorization',
    description: 'Priority merchant rules, regex tester, quality audit & rollback',
    keywords: ['rule', 'merchant', 'regex', 'audit', 'category', 'rollback'],
  },
  automation: {
    title: 'Transaction Automation',
    description: 'Auto-classification confidence, deduplication and transfer handling',
    keywords: ['automation', 'duplicate', 'dedup', 'confidence', 'transfer'],
  },
  budgets: {
    title: 'Budget & Financial Planning',
    description: '50/30/20 allocation, thresholds, reset day & goals overview',
    keywords: ['budget', '50/30/20', 'needs', 'wants', 'rollover', 'goal'],
  },
  statement: {
    title: 'Statement Import Preferences',
    description: 'OCR fallback, AI assist, upload limits & reconciliation rules',
    keywords: ['statement', 'ocr', 'pdf', 'upload', 'csv', 'reconciliation'],
  },
  integrations: {
    title: 'Bank & Email Integrations',
    description: 'Gmail sync schedule, PDF password vault & connector registry',
    keywords: ['gmail', 'email', 'oauth', 'password', 'vault', 'pdf'],
  },
  ai: {
    title: 'AI & Automation',
    description: 'Local LLM privacy, PII masking & hybrid RAG retrieval tuning',
    keywords: ['ai', 'ollama', 'opencode', 'rag', 'mask', 'reindex', 'vector'],
  },
  'security-events': {
    title: 'System Security & Privacy',
    description: 'Encryption posture, retention windows & immutable security log',
    keywords: ['security', 'privacy', 'encryption', 'retention', 'audit'],
  },
  backup: {
    title: 'Backup & Data Management',
    description: 'Manifested export, dry-run validation preview, restore & storage',
    keywords: ['backup', 'restore', 'export', 'import', 'storage', 'purge'],
  },
  diagnostics: {
    title: 'Advanced & Diagnostics',
    description: 'Sanitized system diagnostics, schema state & runtime flags',
    keywords: ['diagnostics', 'system', 'flyway', 'version', 'debug'],
  },
};

export interface CatalogItem extends SettingsSectionPolicy {
  readonly key: SettingsSectionKey;
  readonly title: string;
  readonly description: string;
  readonly keywords: readonly string[];
}

export const SETTINGS_CATALOG: readonly CatalogItem[] = SETTINGS_SECTION_POLICIES.map((policy) => ({
  ...policy,
  ...SECTION_COPY[policy.key],
}));

export const GROUP_LABELS: Readonly<Record<SettingsGroup, string>> = {
  personal: 'Personal Settings',
  administration: 'Administration',
};

export const GROUP_ORDER: readonly SettingsGroup[] = ['personal', 'administration'];

/** Old deep links keep working: the appearance fields now live inside Preferences. */
const LEGACY_SECTION_ALIASES: Readonly<Record<string, string>> = { appearance: 'preferences' };

export function resolveSectionAlias(key: string): string {
  return Object.hasOwn(LEGACY_SECTION_ALIASES, key) ? LEGACY_SECTION_ALIASES[key] : key;
}

export function matchesSearch(item: CatalogItem, query: string, extra = ''): boolean {
  if (!query) return true;
  return (
    item.title.toLowerCase().includes(query)
    || item.description.toLowerCase().includes(query)
    || item.keywords.some((k) => k.includes(query))
    || extra.toLowerCase().includes(query)
  );
}
