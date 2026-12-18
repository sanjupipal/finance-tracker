import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { fetchOverview } from '../../services/api/settingsCenter';
import { LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { Input } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import { useAuth } from '../../context/AuthContext';
import { useUserPreferences } from '../../context/UserPreferencesContext';
import { useAuthorization } from '../../security/useAuthorization';
import { SETTINGS_OVERVIEW_KEY } from '../../security/settings-sections';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import {
  GROUP_LABELS,
  GROUP_ORDER,
  matchesSearch,
  resolveSectionAlias,
  SETTINGS_CATALOG,
} from './catalog';
import { SettingsOverviewSection } from './sections/SettingsOverviewSection';
import { PersonalSettingsHost } from './PersonalSettingsHost';
import { AdminSettingsHost } from './AdminSettingsHost';

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isReady, canOpenSettingsSection } = useAuthorization();
  const { user } = useAuth();
  const { preferences } = useUserPreferences();
  const [searchQuery, setSearchQuery] = useState('');
  const { toast, show, clear } = useToast();

  const requestedKey = resolveSectionAlias(searchParams.get('section') || SETTINGS_OVERVIEW_KEY);
  const requested = SETTINGS_CATALOG.find((item) => item.key === requestedKey);
  // A known section the user may not open is denied in place (nothing mounted, nothing fetched);
  // an unknown key falls back to the overview.
  const denied = requested !== undefined && !canOpenSettingsSection(requested.key);
  const active = requested !== undefined && !denied ? requested : undefined;

  const permitted = SETTINGS_CATALOG.filter((item) => canOpenSettingsSection(item.key));
  const hasAdministration = permitted.some((item) => item.group === 'administration');

  // Administrative status badges are requested only when an administration area is on screen
  // (the overview or an administration section) and the user holds the administration capability.
  const adminOverviewEnabled = hasAdministration && (active === undefined || active.group === 'administration');
  const overviewQuery = useQuery({
    queryKey: ['settings-overview'],
    queryFn: fetchOverview,
    enabled: adminOverviewEnabled,
  });
  const statuses = adminOverviewEnabled ? (overviewQuery.data ?? []) : [];

  if (!isReady) {
    return (
      <div className="stack-lg">
        <PageTitle title="Settings" />
        <LoadingState label="Loading settings..." />
      </div>
    );
  }

  if (denied) return <ForbiddenPage />;

  const selectSection = (key: string) => {
    setSearchParams(key === SETTINGS_OVERVIEW_KEY ? {} : { section: key });
  };

  const summaries: Record<string, string> = {};
  if (user) summaries.profile = `${user.name} · ${user.email}`;
  if (preferences) {
    summaries.preferences = `${preferences.defaultCurrency} · ${preferences.dateFormat} · ${preferences.theme} theme`;
  }

  const q = searchQuery.trim().toLowerCase();

  return (
    <div className="stack-lg">
      <PageTitle
        title={hasAdministration ? 'Settings & Configuration Center' : 'Settings'}
        description={
          hasAdministration
            ? 'Manage your account and preferences, plus household profile, categorization engine, integrations, AI privacy and validated backups.'
            : 'Manage your profile, password and sessions, display preferences and notifications.'
        }
        actions={
          <div style={{ minWidth: 260 }}>
            <Input
              aria-label="Search settings"
              placeholder="Search settings (e.g., password, dark, currency)..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim() && active !== undefined) {
                  selectSection(SETTINGS_OVERVIEW_KEY);
                }
              }}
            />
          </div>
        }
      />

      <div className="settings-shell">
        <aside className="settings-sidebar" aria-label="Settings sections">
          <button
            type="button"
            className={`settings-nav-item ${active === undefined ? 'active' : ''}`}
            onClick={() => selectSection(SETTINGS_OVERVIEW_KEY)}
          >
            <span>Overview</span>
          </button>
          {GROUP_ORDER.map((group) => {
            const entries = permitted.filter((item) => item.group === group && matchesSearch(item, q));
            if (entries.length === 0) return null;
            return (
              <div key={group} role="group" aria-label={GROUP_LABELS[group]} style={{ display: 'contents' }}>
                <span
                  className="muted"
                  style={{ padding: '8px 11px 2px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4 }}
                >
                  {GROUP_LABELS[group]}
                </span>
                {entries.map((item) => {
                  const live = statuses.find((s) => s.key === item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={`settings-nav-item ${active?.key === item.key ? 'active' : ''}`}
                      onClick={() => selectSection(item.key)}
                    >
                      <span>{item.title}</span>
                      {live?.status === 'ATTENTION' ? (
                        <span style={{ color: 'var(--warning)', fontSize: 11, fontWeight: 700 }}>!</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </aside>

        <main>
          {active === undefined ? (
            <SettingsOverviewSection
              items={permitted}
              statuses={statuses}
              summaries={summaries}
              searchQuery={searchQuery}
              onSelectSection={selectSection}
            />
          ) : active.group === 'personal' ? (
            <PersonalSettingsHost section={active.key} onNotify={show} />
          ) : (
            <AdminSettingsHost section={active.key} onNotify={show} />
          )}
        </main>
      </div>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
