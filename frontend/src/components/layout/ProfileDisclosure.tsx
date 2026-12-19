import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NAV_ITEMS, canSeeNavItem } from '../../security/route-permissions';
import { useAuthorization } from '../../security/useAuthorization';
import { ChevronDownIcon, SignOutIcon } from '../ui/icons';
import { Disclosure } from './Disclosure';
import { NAV_ICONS } from './navIcons';
import { ThemeControl } from './ThemeControl';

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const last = words.length > 1 ? words[words.length - 1] : '';
  return `${words[0]?.[0] ?? ''}${last[0] ?? ''}`.toUpperCase();
}

const roleLabel = (role: string) => role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();

export function ProfileDisclosure({
  phone,
  open,
  onOpenChange,
}: {
  phone: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user, logout } = useAuth();
  const { role, can } = useAuthorization();
  const { pathname, search } = useLocation();
  if (!user) return null;

  const items = NAV_ITEMS.filter((item) => item.group === 'account' && canSeeNavItem(role, item));
  const section = new URLSearchParams(search).get('section');
  const isCurrent = (to: string) =>
    pathname === '/settings' && (new URLSearchParams(to.split('?')[1]).get('section') ?? null) === section;

  return (
    <Disclosure
      open={open}
      onOpenChange={onOpenChange}
      sheet={phone}
      title="Account"
      className="profile-disclosure"
      buttonClassName="avatar-btn"
      // The initials on the button are part of its name, so voice control can say what it sees.
      buttonLabel={`Account menu, ${user.name}, ${initials(user.name)}`}
      trigger={
        <>
          <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
          <ChevronDownIcon className="nav-chevron" />
        </>
      }
    >
      <div className="profile-head">
        <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
        <div className="profile-identity">
          <strong className="profile-name">{user.name}</strong>
          <span className="profile-email">{user.email}</span>
          <span className="role-badge">{roleLabel(user.role)}</span>
        </div>
      </div>
      {items.length > 0 ? (
        <ul className="disc-section">
          {items.map((item) => {
            const Icon = NAV_ICONS[item.id];
            return (
              <li key={item.id}>
                <Link
                  to={item.to}
                  className="disc-link"
                  aria-current={isCurrent(item.to) ? 'page' : undefined}
                  onClick={() => onOpenChange(false)}
                >
                  <Icon />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
      {can('preferences.view.self') ? <ThemeControl /> : null}
      <div className="disc-section">
        <button type="button" className="disc-link" onClick={() => void logout()}>
          <SignOutIcon />
          <span>Sign out</span>
        </button>
      </div>
    </Disclosure>
  );
}
