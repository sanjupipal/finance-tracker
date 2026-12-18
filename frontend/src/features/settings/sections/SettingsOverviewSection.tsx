import { StatusPill } from '../../../components/common/ui';
import type { SectionStatus } from '../../../services/api/settingsCenter';
import { GROUP_LABELS, GROUP_ORDER, matchesSearch, type CatalogItem } from '../catalog';

interface Props {
  /** Only the sections the signed-in user may open (the caller applies the policy). */
  items: readonly CatalogItem[];
  /** Live server statuses; only ever populated for administration sections. */
  statuses: readonly SectionStatus[];
  /** Client-side one-line summaries for personal sections (no request needed). */
  summaries: Readonly<Record<string, string>>;
  searchQuery: string;
  onSelectSection: (key: string) => void;
}

export function SettingsOverviewSection({ items, statuses, summaries, searchQuery, onSelectSection }: Props) {
  const q = searchQuery.trim().toLowerCase();
  const statusMap = new Map(statuses.map((s) => [s.key, s]));

  const visible = items.filter((item) => matchesSearch(item, q, statusMap.get(item.key)?.summary ?? summaries[item.key] ?? ''));
  const groups = GROUP_ORDER
    .map((group) => ({ group, entries: visible.filter((item) => item.group === group) }))
    .filter((g) => g.entries.length > 0);

  return (
    <div className="stack-md">
      <div className="flex-between">
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>Settings Overview</h2>
          <p className="muted">
            {q
              ? `Showing ${visible.length} section(s) matching "${searchQuery}"`
              : 'Manage your own profile, security, preferences and notifications'
                + (items.some((i) => i.group === 'administration')
                  ? ', plus household administration: categorization, integrations, AI privacy, and backups.'
                  : '.')}
          </p>
        </div>
      </div>

      {groups.map(({ group, entries }) => (
        <section key={group} className="stack-md" aria-label={GROUP_LABELS[group]}>
          <h3 style={{ margin: 0, fontSize: 14, textTransform: 'uppercase', letterSpacing: 0.4 }} className="muted">
            {GROUP_LABELS[group]}
          </h3>
          <div className="settings-overview-grid">
            {entries.map((item) => {
              const live = statusMap.get(item.key);
              const summary = live?.summary ?? summaries[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  className="settings-overview-card"
                  onClick={() => onSelectSection(item.key)}
                >
                  <div className="flex-between">
                    <strong style={{ fontSize: 14.5 }}>{item.title}</strong>
                    <StatusPill status={live?.status || 'READY'} />
                  </div>
                  <div className="muted" style={{ marginTop: 0, fontSize: 12.5 }}>
                    {live?.description || item.description}
                  </div>
                  {summary ? (
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary)' }}>{summary}</div>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
