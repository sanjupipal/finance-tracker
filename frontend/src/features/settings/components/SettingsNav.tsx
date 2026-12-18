import { Input } from '../../../components/common/FormInput';
import type { SectionStatus } from '../../../services/api/settingsCenter';
import { GROUP_LABELS, GROUP_ORDER, matchesSearch, type CatalogItem } from '../catalog';

interface Props {
  /** Only the sections the signed-in user may open (the caller applies the policy). */
  items: readonly CatalogItem[];
  /** Live server statuses; only ever populated for administration sections. */
  statuses: readonly SectionStatus[];
  activeKey: string | undefined;
  searchQuery: string;
  onSearch: (query: string) => void;
  onSelect: (key: string) => void;
}

/** The section list: a sidebar from 768 px, the body of a sheet below. */
export function SettingsNav({ items, statuses, activeKey, searchQuery, onSearch, onSelect }: Props) {
  const q = searchQuery.trim().toLowerCase();
  const visible = items.filter((item) => matchesSearch(item, q));

  return (
    <div className="settings-nav">
      <Input
        type="search"
        aria-label="Search settings"
        placeholder="Search settings"
        value={searchQuery}
        onChange={(e) => onSearch(e.target.value)}
      />
      <div className={visible.length === 0 ? 'muted' : 'sr-only'} role="status">
        {q ? `${visible.length} matching section${visible.length === 1 ? '' : 's'}` : ''}
      </div>
      {GROUP_ORDER.map((group) => {
        const entries = visible.filter((item) => item.group === group);
        if (entries.length === 0) return null;
        return (
          <div key={group} className="settings-nav-group" role="group" aria-label={GROUP_LABELS[group]}>
            <span className="eyebrow">{GROUP_LABELS[group]}</span>
            {entries.map((item) => (
              <button
                key={item.key}
                type="button"
                className="settings-nav-item"
                aria-current={activeKey === item.key ? 'page' : undefined}
                onClick={() => onSelect(item.key)}
              >
                <span>{item.title}</span>
                {statuses.some((s) => s.key === item.key && s.status === 'ATTENTION') ? (
                  <span className="settings-attention">
                    <span aria-hidden="true">!</span>
                    <span className="sr-only"> (needs attention)</span>
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
