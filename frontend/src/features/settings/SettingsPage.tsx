import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { fetchOverview } from '../../services/api/settingsCenter';
import { LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { Button } from '../../components/ui/Button';
import { Sheet } from '../../components/ui/Dialog';
import { InlineAlert } from '../../components/ui/Feedback';
import { PHONE_QUERY, useMediaQuery } from '../../components/ui/useMediaQuery';
import { useToast } from '../../hooks';
import { useAuthorization } from '../../security/useAuthorization';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { resolveSectionAlias, SETTINGS_CATALOG } from './catalog';
import { readableSummary } from './formatting';
import { SettingsNav } from './components/SettingsNav';
import { PersonalSettingsHost } from './PersonalSettingsHost';
import { AdminSettingsHost } from './AdminSettingsHost';

/** `/settings` without a known `?section=` opens here. */
const DEFAULT_SECTION = 'profile';

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isReady, canOpenSettingsSection } = useAuthorization();
  const phone = useMediaQuery(PHONE_QUERY);
  const [searchQuery, setSearchQuery] = useState('');
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const { toast, show, clear } = useToast();

  const requestedKey = resolveSectionAlias(searchParams.get('section') ?? '');
  const requested = SETTINGS_CATALOG.find((item) => item.key === requestedKey);
  // A known section the user may not open is denied in place (nothing mounted, nothing fetched);
  // a missing or unknown key is the landing view.
  const denied = requested !== undefined && !canOpenSettingsSection(requested.key);
  const landing = requested === undefined;

  const permitted = SETTINGS_CATALOG.filter((item) => canOpenSettingsSection(item.key));
  const hasAdministration = permitted.some((item) => item.group === 'administration');
  const active = denied ? undefined : (requested ?? permitted.find((item) => item.key === DEFAULT_SECTION) ?? permitted[0]);

  // Administrative statuses are requested only when an administration area is on screen (the
  // landing view or an administration section) and the user holds the administration capability.
  const adminOverviewEnabled = hasAdministration && !denied && (landing || active?.group === 'administration');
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
    setSectionsOpen(false);
    setSearchParams({ section: key });
  };

  // Only states that need the user's attention are surfaced; healthy sections stay quiet.
  const attention = permitted.flatMap((item) => {
    const status = statuses.find((s) => s.key === item.key && s.status === 'ATTENTION');
    return status && (landing || active?.key === item.key) ? [{ item, summary: readableSummary(status.summary) }] : [];
  });

  const nav = (
    <SettingsNav
      items={permitted}
      statuses={statuses}
      activeKey={active?.key}
      searchQuery={searchQuery}
      onSearch={setSearchQuery}
      onSelect={selectSection}
    />
  );

  return (
    <div className="stack-lg settings-page">
      <PageTitle
        title="Settings"
        description={
          hasAdministration
            ? 'Your account, plus household administration.'
            : 'Your account and preferences.'
        }
      />

      <div className="settings-shell">
        {phone ? (
          <div>
            <Button
              variant="secondary"
              className="settings-section-button"
              aria-haspopup="dialog"
              onClick={() => setSectionsOpen(true)}
            >
              Section: {active?.title} <span aria-hidden="true">▾</span>
            </Button>
            <Sheet open={sectionsOpen} title="Settings sections" onClose={() => setSectionsOpen(false)}>
              {nav}
            </Sheet>
          </div>
        ) : (
          <aside className="settings-sidebar" aria-label="Settings sections">
            {nav}
          </aside>
        )}

        <div className="settings-content stack-md">
          {attention.map(({ item, summary }) => (
            <InlineAlert
              key={item.key}
              variant="warning"
              action={
                active?.key === item.key ? undefined : (
                  <Button variant="secondary" aria-label={`Review ${item.title}`} onClick={() => selectSection(item.key)}>
                    Review
                  </Button>
                )
              }
            >
              <strong>{item.title}:</strong> {summary}
            </InlineAlert>
          ))}

          {active === undefined ? null : active.group === 'personal' ? (
            <PersonalSettingsHost section={active.key} onNotify={show} />
          ) : (
            <AdminSettingsHost section={active.key} onNotify={show} />
          )}
        </div>
      </div>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
