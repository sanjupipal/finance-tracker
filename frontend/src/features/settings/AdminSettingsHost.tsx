import { useQuery } from '@tanstack/react-query';
import { loadSettings } from '../../services/api/settings';
import { ErrorState, LoadingState } from '../../components/common/ui';
import type { SettingsSectionKey } from '../../security/settings-sections';
import { HouseholdMembersSection } from './sections/HouseholdMembersSection';
import { AccountsCardsSection } from './sections/AccountsCardsSection';
import { MerchantRulesSection } from './sections/MerchantRulesSection';
import { AutomationAndPlanningSection } from './sections/AutomationAndPlanningSection';
import { IntegrationsAndSecuritySection } from './sections/IntegrationsAndSecuritySection';
import { AiSection } from './sections/AiSection';
import { BackupAndDiagnosticsSection } from './sections/BackupAndDiagnosticsSection';

interface Props {
  section: SettingsSectionKey;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

/**
 * Administration sections only. Mounted exclusively when the caller already passed the section's
 * permission check, so the administrative requests below (`/settings/rules`, `/settings-center/**`)
 * are never issued for a role that cannot use them.
 */
export function AdminSettingsHost({ section, onNotify }: Props) {
  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: loadSettings });

  if (settingsQuery.isLoading) return <LoadingState label="Loading settings..." />;
  if (settingsQuery.isError || !settingsQuery.data) {
    return (
      <ErrorState
        message={settingsQuery.error instanceof Error ? settingsQuery.error.message : 'Failed to load settings'}
        onRetry={() => void settingsQuery.refetch()}
      />
    );
  }

  const { categories, persons } = settingsQuery.data;
  switch (section) {
    case 'household':
      return <HouseholdMembersSection onNotify={onNotify} />;
    case 'accounts':
      return <AccountsCardsSection categories={categories} onNotify={onNotify} />;
    case 'rules':
      return <MerchantRulesSection categories={categories} onNotify={onNotify} />;
    case 'automation':
      return <AutomationAndPlanningSection mode="automation" categories={categories} onNotify={onNotify} />;
    case 'budgets':
      return <AutomationAndPlanningSection mode="budgets" categories={categories} onNotify={onNotify} />;
    case 'statement':
      return <AutomationAndPlanningSection mode="statement" categories={categories} onNotify={onNotify} />;
    case 'integrations':
      return <IntegrationsAndSecuritySection mode="integrations" persons={persons} onNotify={onNotify} />;
    case 'security-events':
      return <IntegrationsAndSecuritySection mode="security-events" persons={persons} onNotify={onNotify} />;
    case 'ai':
      return <AiSection onNotify={onNotify} />;
    case 'backup':
      return <BackupAndDiagnosticsSection mode="backup" onNotify={onNotify} />;
    case 'diagnostics':
      return <BackupAndDiagnosticsSection mode="diagnostics" onNotify={onNotify} />;
    default:
      return null;
  }
}
