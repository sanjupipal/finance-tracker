import { PermissionGuard } from '../../../security/PermissionGuard';
import { useAuthorization } from '../../../security/useAuthorization';
import { PasswordChangeCard } from './PasswordChangeCard';
import { SecurityActivityCard } from './SecurityActivityCard';
import { SessionsCard } from './SessionsCard';

interface Props {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

/** Personal security: each card is guarded (and fetches) only with its own `security.*.self` permission. */
export function SecuritySection({ onNotify }: Props) {
  const { can } = useAuthorization();
  return (
    <div className="stack-md">
      <PermissionGuard permission="security.password.change.self">
        <PasswordChangeCard onNotify={onNotify} />
      </PermissionGuard>
      <PermissionGuard permission="security.activity.view.self">
        <SecurityActivityCard />
      </PermissionGuard>
      <PermissionGuard permission="security.sessions.manage.self">
        <SessionsCard canRevoke={can('security.sessions.manage.self')} onNotify={onNotify} />
      </PermissionGuard>
    </div>
  );
}
