import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { useAssistant } from '../../context/AssistantContext';
import { getInboxSummary } from '../../services/api/dashboard';
import { NAV_ITEMS, isNavItemActive, navItemLabel, type NavPlacement } from '../../security/route-permissions';
import { useAuthorization } from '../../security/useAuthorization';

export function Navigation() {
  const { user, logout } = useAuth();
  const { can, canAccessPath } = useAuthorization();
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { setQuickAddOpen, theme, toggleTheme } = useAssistant();

  const canReview = can('transactions.review');
  const canCreate = can('transactions.create');

  const inboxQuery = useQuery({
    queryKey: ['inbox-summary'],
    queryFn: getInboxSummary,
    staleTime: 30_000,
    enabled: canReview,
  });

  const actionBadge = canReview ? (inboxQuery.data?.totalActionable ?? 0) : 0;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && moreOpen) setMoreOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [moreOpen]);

  const itemsFor = (placement: NavPlacement) =>
    NAV_ITEMS.filter((item) => (item.placements as readonly NavPlacement[]).includes(placement) && canAccessPath(item.to));

  const badgeFor = (id: string) => (id === 'transactions' ? actionBadge : 0);

  const desktopPrimary = itemsFor('desktop-primary');
  const desktopUtility = itemsFor('desktop-utility');
  const mobileTabs = itemsFor('mobile-tab');
  const mobileMore = itemsFor('mobile-more');

  const mobileTabButton = (item: (typeof NAV_ITEMS)[number]) => {
    const badge = badgeFor(item.id);
    return (
      <button
        key={item.id}
        type="button"
        className={`mobile-tab ${isNavItemActive(item, location.pathname) ? 'active' : ''}`}
        onClick={() => navigate(item.to)}
      >
        <span>{navItemLabel(item, 'mobile-tab')}</span>
        {badge > 0 ? (
          <span className="nav-badge" style={{ position: 'absolute', top: '2px', right: '10px' }}>
            {badge}
          </span>
        ) : null}
      </button>
    );
  };

  // Mobile bar layout: two tabs, centre FAB, remaining tab(s), then "More".
  const leadingTabs = mobileTabs.slice(0, 2);
  const trailingTabs = mobileTabs.slice(2);
  const moreActive = moreOpen || mobileMore.some((item) => isNavItemActive(item, location.pathname));

  return (
    <>
      <nav className="top-nav">
        <div className="nav-inner">
          <div className="brand-row">
            <div className="brand-mark" aria-hidden="true">₹</div>
            <Link to="/" className="brand-name">
              FinanceTracker<span>.AI</span>
            </Link>
          </div>
          <div className="auth-user-controls">
            {user ? <span className="auth-user-name" title={user.email}>{user.name}</span> : null}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void logout()}>
              Sign out
            </button>
          </div>

          <div className="desktop-nav" aria-label="Primary navigation">
            {desktopPrimary.map((item) => {
              const badge = badgeFor(item.id);
              return (
                <NavLink
                  key={item.id}
                  to={item.to}
                  end={'end' in item ? item.end : false}
                  className={() => `nav-link ${isNavItemActive(item, location.pathname) ? 'active' : ''}`}
                >
                  <span>{navItemLabel(item, 'desktop-primary')}</span>
                  {badge > 0 ? <span className="nav-badge">{badge}</span> : null}
                </NavLink>
              );
            })}
          </div>

          <div className="nav-utilities">
            {desktopUtility.map((item) => (
              <NavLink
                key={item.id}
                to={item.to}
                className={({ isActive }) =>
                  `icon-pill-btn${item.id === 'settings' ? ' desktop-only-util' : ''} ${isActive ? 'active' : ''}`
                }
              >
                {navItemLabel(item, 'desktop-utility')}
              </NavLink>
            ))}
            <button
              type="button"
              className="icon-pill-btn desktop-only-util"
              aria-label="Toggle color theme"
              onClick={toggleTheme}
            >
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            {canCreate ? (
              <button
                type="button"
                className="add-cta"
                onClick={() => setQuickAddOpen(true)}
              >
                + Add Transaction
              </button>
            ) : null}
          </div>
        </div>
      </nav>

      {/* Mobile Bottom Tab Bar */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {leadingTabs.map(mobileTabButton)}
        {canCreate ? (
          <button
            type="button"
            className="mobile-fab"
            aria-label="Add transaction"
            onClick={() => setQuickAddOpen(true)}
          >
            +
          </button>
        ) : null}
        {trailingTabs.map(mobileTabButton)}
        <button
          type="button"
          className={`mobile-tab ${moreActive ? 'active' : ''}`}
          onClick={() => setMoreOpen(true)}
        >
          <span>More</span>
        </button>
      </nav>

      {moreOpen ? (
        <>
          <div className="mobile-more-backdrop" onClick={() => setMoreOpen(false)} aria-hidden="true" />
          <div className="mobile-more-sheet" role="dialog" aria-label="More destinations">
            <div className="flex-between">
              <strong>Explore</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMoreOpen(false)}>Close</button>
            </div>
            {mobileMore.map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className={`sheet-link ${isNavItemActive(item, location.pathname) ? 'active' : ''}`}
                onClick={() => setMoreOpen(false)}
              >
                <span>{navItemLabel(item, 'mobile-more')}</span>
                <span>→</span>
              </Link>
            ))}
            <button
              type="button"
              className="sheet-link"
              onClick={() => { toggleTheme(); setMoreOpen(false); }}
            >
              <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'} Theme</span>
              <span>◐</span>
            </button>
          </div>
        </>
      ) : null}
    </>
  );
}
