import { useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getInboxSummary } from '../../services/api/dashboard';
import { NAV_ITEMS, canSeeNavItem, matchNav, navParent } from '../../security/route-permissions';
import { useAuthorization } from '../../security/useAuthorization';
import { MoreDisclosure, type VisibleNavItem } from './MoreDisclosure';
import { NAV_ICONS } from './navIcons';
import { ReviewBadge } from './ReviewBadge';

/** One navigation DOM at every width; `styles/layout.css` restyles it per breakpoint (spec A3). */
export function PrimaryNav({
  phone,
  moreOpen,
  onMoreOpenChange,
}: {
  phone: boolean;
  moreOpen: boolean;
  onMoreOpenChange: (open: boolean) => void;
}) {
  const { role, can } = useAuthorization();
  const { pathname, search } = useLocation();
  const match = matchNav(pathname, search);

  const canReview = can('transactions.review');
  const inbox = useQuery({
    queryKey: ['inbox-summary'],
    queryFn: getInboxSummary,
    staleTime: 30_000,
    enabled: canReview,
  });
  const reviewCount = canReview
    ? (inbox.data?.needsReviewCount ?? 0) + (inbox.data?.pendingDuplicatesCount ?? 0)
    : 0;

  const visible: VisibleNavItem[] = NAV_ITEMS.filter((item) => canSeeNavItem(role, item));
  const primary = visible.filter((item) => item.group === 'primary');
  // The section a tabbed page sits in, when the bar shows it at this width.
  const parent = primary.find((item) => item.id === navParent(match) && !(phone && item.phoneGroup))?.id;

  return (
    <nav className="primary-nav" aria-label="Primary">
      <ul>
        {primary.map((item) => {
          const Icon = NAV_ICONS[item.id];
          return (
            <Fragment key={item.id}>
              {/* The phone bar's centre gap, where the Add button sits. */}
              {item.id === 'transactions' && can('transactions.create') ? <li className="nav-gap" aria-hidden="true" /> : null}
              <li className={`nav-slot nav-slot-${item.id}${item.phoneGroup ? ' nav-wide-only' : ''}`}>
                <Link to={item.to} className="nav-item" aria-current={item.id === match ? 'page' : item.id === parent ? 'true' : undefined}>
                  <Icon className="nav-icon" />
                  <span className="nav-label">{item.label}</span>
                  {item.id === 'transactions' ? <ReviewBadge count={reviewCount} /> : null}
              </Link>
              </li>
            </Fragment>
          );
        })}
        <li className="nav-slot nav-slot-more">
          <MoreDisclosure
            items={visible}
            match={match}
            inBar={parent !== undefined}
            phone={phone}
            reviewCount={reviewCount}
            open={moreOpen}
            onOpenChange={onMoreOpenChange}
          />
        </li>
      </ul>
    </nav>
  );
}
