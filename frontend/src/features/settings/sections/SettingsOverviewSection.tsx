import { StatusPill } from '../../../components/common/ui';
import type { SectionStatus } from '../../../services/api/settingsCenter';

export interface CatalogItem {
  key: string;
  title: string;
  description: string;
  keywords: string[];
}

export const SETTINGS_CATALOG: CatalogItem[] = [
  { key: 'overview', title: 'Overview', description: 'All configuration categories and live status', keywords: ['home', 'search', 'all', 'status'] },
  { key: 'profile', title: 'Profile & Preferences', description: 'Identity, currency, Indian FY, date and timezone formats', keywords: ['profile', 'currency', 'inr', 'date', 'fy', 'timezone', 'language'] },
  { key: 'household', title: 'Household & Members', description: 'Members, income frequency, quality warnings, archive/restore', keywords: ['member', 'household', 'sanju', 'ekta', 'sa', 'income', 'salary'] },
  { key: 'accounts', title: 'Accounts & Cards', description: 'Net worth inclusion, low-balance alerts, billing cycles & limits', keywords: ['account', 'card', 'credit', 'billing', 'due', 'net worth', 'wealth'] },
  { key: 'rules', title: 'Transactions & Categorization', description: 'Priority merchant rules, regex tester, quality audit & rollback', keywords: ['rule', 'merchant', 'regex', 'audit', 'category', 'rollback'] },
  { key: 'automation', title: 'Transaction Automation', description: 'Auto-classification confidence, deduplication and transfer handling', keywords: ['automation', 'duplicate', 'dedup', 'confidence', 'transfer'] },
  { key: 'budgets', title: 'Budget & Financial Planning', description: '50/30/20 allocation, thresholds, reset day & goals overview', keywords: ['budget', '50/30/20', 'needs', 'wants', 'rollover', 'goal'] },
  { key: 'integrations', title: 'Bank & Email Integrations', description: 'Gmail sync schedule, PDF password vault & connector registry', keywords: ['gmail', 'email', 'oauth', 'password', 'vault', 'pdf'] },
  { key: 'statement', title: 'Statement Import Preferences', description: 'OCR fallback, AI assist, upload limits & reconciliation rules', keywords: ['statement', 'ocr', 'pdf', 'upload', 'csv', 'reconciliation'] },
  { key: 'notifications', title: 'Notifications & Alerts', description: 'Budget, bill due, card utilization & anomaly alert rules', keywords: ['notification', 'alert', 'quiet hours', 'reminder', 'threshold'] },
  { key: 'ai', title: 'AI & Automation', description: 'Local LLM privacy, PII masking & hybrid RAG retrieval tuning', keywords: ['ai', 'ollama', 'opencode', 'rag', 'mask', 'reindex', 'vector'] },
  { key: 'security', title: 'Security & Privacy', description: 'Encryption posture, retention windows & immutable security log', keywords: ['security', 'privacy', 'encryption', 'retention', 'audit'] },
  { key: 'backup', title: 'Backup & Data Management', description: 'Manifested export, dry-run validation preview, restore & storage', keywords: ['backup', 'restore', 'export', 'import', 'storage', 'purge'] },
  { key: 'appearance', title: 'Appearance & Accessibility', description: 'Light/Dark/System theme, density, contrast & reduced motion', keywords: ['theme', 'dark', 'light', 'compact', 'contrast', 'motion'] },
  { key: 'diagnostics', title: 'Advanced & Diagnostics', description: 'Sanitized system diagnostics, schema state & runtime flags', keywords: ['diagnostics', 'system', 'flyway', 'version', 'debug'] },
];

interface Props {
  statuses: SectionStatus[];
  searchQuery: string;
  onSelectSection: (key: string) => void;
}

export function SettingsOverviewSection({ statuses, searchQuery, onSelectSection }: Props) {
  const q = searchQuery.trim().toLowerCase();
  const statusMap = new Map(statuses.map((s) => [s.key, s]));

  const visible = SETTINGS_CATALOG.filter((item) => item.key !== 'overview').filter((item) => {
    if (!q) return true;
    const live = statusMap.get(item.key);
    return (
      item.title.toLowerCase().includes(q)
      || item.description.toLowerCase().includes(q)
      || item.keywords.some((k) => k.includes(q))
      || (live?.summary.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <div className="stack-md">
      <div className="flex-between">
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>Settings Overview</h2>
          <p className="muted">
            {q
              ? `Showing ${visible.length} section(s) matching "${searchQuery}"`
              : 'Configure household profile, categorization engine, integrations, AI privacy, and backups.'}
          </p>
        </div>
      </div>

      <div className="settings-overview-grid">
        {visible.map((item) => {
          const live = statusMap.get(item.key);
          const status = live?.status || 'READY';
          return (
            <button
              key={item.key}
              type="button"
              className="settings-overview-card"
              onClick={() => onSelectSection(item.key)}
            >
              <div className="flex-between">
                <strong style={{ fontSize: 14.5 }}>{item.title}</strong>
                <StatusPill status={status} />
              </div>
              <div className="muted" style={{ marginTop: 0, fontSize: 12.5 }}>
                {live?.description || item.description}
              </div>
              {live?.summary ? (
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary)' }}>
                  {live.summary}
                </div>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
