import { Link } from 'react-router-dom';
import type { NavGroup, NavId, NavItem, NavMatch } from '../../security/route-permissions';
import { useAuthorization } from '../../security/useAuthorization';
import { ChevronDownIcon, MoreIcon } from '../ui/icons';
import { Disclosure } from './Disclosure';
import { NAV_ICONS } from './navIcons';
import { ReviewBadge } from './ReviewBadge';
import { ThemeControl } from './ThemeControl';

const GROUPS: ReadonlyArray<{ id: NavGroup; label: string }> = [
  { id: 'money', label: 'Money' },
  { id: 'plan', label: 'Plan' },
  { id: 'analyse', label: 'Analyse' },
];

export type VisibleNavItem = NavItem & { id: NavId };

export function MoreDisclosure({
  items,
  match,
  inBar,
  phone,
  reviewCount,
  open,
  onOpenChange,
}: {
  /** Already filtered by permission. */
  items: readonly VisibleNavItem[];
  match: NavMatch | null;
  /** The bar already marks the section of the current page. */
  inBar: boolean;
  phone: boolean;
  reviewCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { can } = useAuthorization();
  const listed = (group: NavGroup) =>
    items.filter((item) => item.group === group || (phone && item.phoneGroup === group));
  const groups = GROUPS.map((group) => ({ ...group, items: listed(group.id) })).filter((g) => g.items.length > 0);
  if (groups.length === 0) return null;

  // Settings is highlighted here too, although its links live in the profile menu.
  const current =
    match === 'settings' || (!inBar && groups.some((group) => group.items.some((item) => item.id === match)));

  return (
    <Disclosure
      open={open}
      onOpenChange={onOpenChange}
      sheet={phone}
      title="More"
      className="more-disclosure"
      buttonClassName="nav-item"
      current={current}
      trigger={
        <>
          <MoreIcon className="nav-icon" />
          <span className="nav-label">More</span>
          <ChevronDownIcon className="nav-chevron" />
        </>
      }
    >
      {groups.map((group) => (
        <div className="disc-section" key={group.id}>
          <h2 className="disc-heading">{group.label}</h2>
          <ul>
            {group.items.map((item) => {
              const Icon = NAV_ICONS[item.id];
              return (
                <li key={item.id}>
                  <Link
                    to={item.to}
                    className="disc-link"
                    aria-current={item.id === match ? 'page' : undefined}
                    onClick={() => onOpenChange(false)}
                  >
                    <Icon />
                    <span>{item.label}</span>
                    {item.id === 'review' ? <ReviewBadge count={reviewCount} /> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {phone && can('preferences.view.self') ? <ThemeControl /> : null}
    </Disclosure>
  );
}
