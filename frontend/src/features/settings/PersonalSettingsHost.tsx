import type { SettingsSectionKey } from '../../security/settings-sections';
import { ProfileSection } from './sections/ProfileSection';
import { PreferencesSection } from './sections/PreferencesSection';
import { NotificationsSection } from './sections/NotificationsSection';
import { SecuritySection } from './sections/SecuritySection';

interface Props {
  section: SettingsSectionKey;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

/** Personal sections: the signed-in user's own data via `/api/v1/me/**`. Never calls an admin endpoint. */
export function PersonalSettingsHost({ section, onNotify }: Props) {
  switch (section) {
    case 'profile':
      return <ProfileSection onNotify={onNotify} />;
    case 'security':
      return <SecuritySection onNotify={onNotify} />;
    case 'preferences':
      return <PreferencesSection onNotify={onNotify} />;
    case 'notifications':
      return <NotificationsSection onNotify={onNotify} />;
    default:
      return null;
  }
}
