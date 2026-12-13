import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { loadSettings } from '../../services/api/settings';
import { fetchOverview } from '../../services/api/settingsCenter';
import { ErrorState, LoadingState, PageTitle, Toast } from '../../components/common/ui';
import { Input } from '../../components/common/FormInput';
import { useToast } from '../../hooks';
import { SETTINGS_CATALOG, SettingsOverviewSection } from './sections/SettingsOverviewSection';
import { ProfilePreferencesSection } from './sections/ProfilePreferencesSection';
import { HouseholdMembersSection } from './sections/HouseholdMembersSection';
import { AccountsCardsSection } from './sections/AccountsCardsSection';
import { MerchantRulesSection } from './sections/MerchantRulesSection';
import { AutomationAndPlanningSection } from './sections/AutomationAndPlanningSection';
import { IntegrationsAndSecuritySection } from './sections/IntegrationsAndSecuritySection';
import { NotificationsAndAiSection } from './sections/NotificationsAndAiSection';
import { BackupAndDiagnosticsSection } from './sections/BackupAndDiagnosticsSection';

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = searchParams.get('section') || 'overview';
  const [searchQuery, setSearchQuery] = useState('');
  const { toast, show, clear } = useToast();

  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: loadSettings });
  const overviewQuery = useQuery({ queryKey: ['settings-overview'], queryFn: fetchOverview });

  const selectSection = (key: string) => {
    setSearchParams(key === 'overview' ? {} : { section: key });
  };

  if (settingsQuery.isLoading) {
    return (
      <div className="stack-lg">
        <PageTitle title="Settings & Configuration Center" />
        <LoadingState label="Loading settings..." />
      </div>
    );
  }

  if (settingsQuery.isError || !settingsQuery.data) {
    return (
      <ErrorState
        message={(settingsQuery.error as Error)?.message || 'Failed to load settings'}
        onRetry={() => {
          void settingsQuery.refetch();
          void overviewQuery.refetch();
        }}
      />
    );
  }

  const { categories, persons } = settingsQuery.data;
  const statuses = overviewQuery.data || [];
  const q = searchQuery.trim().toLowerCase();

  const filteredNav = SETTINGS_CATALOG.filter((item) =>
    !q
    || item.key === 'overview'
    || item.title.toLowerCase().includes(q)
    || item.keywords.some((k) => k.includes(q)),
  );

  const renderSection = () => {
    switch (activeSection) {
      case 'profile':
        return <ProfilePreferencesSection mode="profile" onNotify={show} />;
      case 'appearance':
        return <ProfilePreferencesSection mode="appearance" onNotify={show} />;
      case 'household':
        return <HouseholdMembersSection onNotify={show} />;
      case 'accounts':
        return <AccountsCardsSection categories={categories} onNotify={show} />;
      case 'rules':
        return <MerchantRulesSection categories={categories} onNotify={show} />;
      case 'automation':
        return <AutomationAndPlanningSection mode="automation" categories={categories} onNotify={show} />;
      case 'budgets':
        return <AutomationAndPlanningSection mode="budgets" categories={categories} onNotify={show} />;
      case 'statement':
        return <AutomationAndPlanningSection mode="statement" categories={categories} onNotify={show} />;
      case 'integrations':
        return <IntegrationsAndSecuritySection mode="integrations" persons={persons} onNotify={show} />;
      case 'security':
        return <IntegrationsAndSecuritySection mode="security" persons={persons} onNotify={show} />;
      case 'notifications':
        return <NotificationsAndAiSection mode="notifications" onNotify={show} />;
      case 'ai':
        return <NotificationsAndAiSection mode="ai" onNotify={show} />;
      case 'backup':
        return <BackupAndDiagnosticsSection mode="backup" onNotify={show} />;
      case 'diagnostics':
        return <BackupAndDiagnosticsSection mode="diagnostics" onNotify={show} />;
      default:
        return (
          <SettingsOverviewSection
            statuses={statuses}
            searchQuery={searchQuery}
            onSelectSection={selectSection}
          />
        );
    }
  };

  return (
    <div className="stack-lg">
      <PageTitle
        title="Settings & Configuration Center"
        description="Manage household profile, categorization engine, integrations, AI privacy, notifications, and validated backups."
        actions={
          <div style={{ minWidth: 260 }}>
            <Input
              aria-label="Search settings"
              placeholder="Search settings (e.g., regex, dark, gmail, tax)..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim() && activeSection !== 'overview') {
                  selectSection('overview');
                }
              }}
            />
          </div>
        }
      />

      <div className="settings-shell">
        <aside className="settings-sidebar" aria-label="Settings sections">
          {filteredNav.map((item) => {
            const live = statuses.find((s) => s.key === item.key);
            return (
              <button
                key={item.key}
                type="button"
                className={`settings-nav-item ${activeSection === item.key ? 'active' : ''}`}
                onClick={() => selectSection(item.key)}
              >
                <span>{item.title}</span>
                {live?.status === 'ATTENTION' ? (
                  <span style={{ color: 'var(--warning)', fontSize: 11, fontWeight: 700 }}>!</span>
                ) : null}
              </button>
            );
          })}
        </aside>

        <main>{renderSection()}</main>
      </div>

      {toast ? <Toast message={toast.message} type={toast.type} onClose={clear} /> : null}
    </div>
  );
}
