import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { useAssistant } from '../../context/AssistantContext';
import { getInboxSummary } from '../../services/api/dashboard';

export function Navigation() {
  const { user, logout, isAdmin } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { setQuickAddOpen, theme, toggleTheme } = useAssistant();

  const inboxQuery = useQuery({
    queryKey: ['inbox-summary'],
    queryFn: getInboxSummary,
    staleTime: 30_000,
  });

  const actionBadge = inboxQuery.data?.totalActionable ?? 0;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && moreOpen) setMoreOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [moreOpen]);

  const primaryItems = [
    { path: '/', label: 'Overview', end: true, badge: 0 },
    { path: '/transactions', label: 'Transactions', end: false, badge: actionBadge },
    { path: '/planning', label: 'Planning', end: false, badge: 0 },
    { path: '/insights', label: 'Insights', end: false, badge: 0 },
    { path: '/wealth', label: 'Wealth', end: false, badge: 0 },
  ];

  const isTransactionsActive = ['/transactions', '/import', '/mailbox', '/review'].includes(location.pathname);
  const isPlanningActive = ['/planning', '/budget', '/subscriptions', '/goals'].includes(location.pathname);
  const isWealthActive = ['/wealth', '/investments', '/credit-cards'].includes(location.pathname);

  const isActivePath = (path: string) => {
    if (path === '/') return location.pathname === '/' || location.pathname === '/dashboard';
    if (path === '/transactions') return isTransactionsActive;
    if (path === '/planning') return isPlanningActive;
    if (path === '/wealth') return isWealthActive;
    return location.pathname === path;
  };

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
            {primaryItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                className={() => `nav-link ${isActivePath(item.path) ? 'active' : ''}`}
              >
                <span>{item.label}</span>
                {item.badge > 0 ? <span className="nav-badge">{item.badge}</span> : null}
              </NavLink>
            ))}
          </div>

          <div className="nav-utilities">
            {isAdmin ? (
              <>
            <NavLink
              to="/assistant"
              className={({ isActive }) => `icon-pill-btn ${isActive ? 'active' : ''}`}
            >
              Ask AI
            </NavLink>
            <NavLink
              to="/settings"
              className={({ isActive }) => `icon-pill-btn desktop-only-util ${isActive ? 'active' : ''}`}
            >
              Settings
            </NavLink>
              </>
            ) : null}
            <button
              type="button"
              className="icon-pill-btn desktop-only-util"
              aria-label="Toggle color theme"
              onClick={toggleTheme}
            >
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button
              type="button"
              className="add-cta"
              onClick={() => setQuickAddOpen(true)}
            >
              + Add Transaction
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Bottom Tab Bar */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobile-tab ${isActivePath('/') ? 'active' : ''}`}
          onClick={() => navigate('/')}
        >
          <span>Overview</span>
        </button>
        <button
          type="button"
          className={`mobile-tab ${isActivePath('/transactions') ? 'active' : ''}`}
          onClick={() => navigate('/transactions')}
        >
          <span>Ledger</span>
          {actionBadge > 0 ? (
            <span className="nav-badge" style={{ position: 'absolute', top: '2px', right: '10px' }}>
              {actionBadge}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className="mobile-fab"
          aria-label="Add transaction"
          onClick={() => setQuickAddOpen(true)}
        >
          +
        </button>
        <button
          type="button"
          className={`mobile-tab ${isActivePath('/planning') ? 'active' : ''}`}
          onClick={() => navigate('/planning')}
        >
          <span>Plan</span>
        </button>
        <button
          type="button"
          className={`mobile-tab ${moreOpen || isActivePath('/insights') || isActivePath('/wealth') || location.pathname === '/settings' ? 'active' : ''}`}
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
            <Link to="/insights" className={`sheet-link ${location.pathname === '/insights' ? 'active' : ''}`} onClick={() => setMoreOpen(false)}>
              <span>Financial Insights</span>
              <span>→</span>
            </Link>
            <Link to="/wealth" className={`sheet-link ${isWealthActive ? 'active' : ''}`} onClick={() => setMoreOpen(false)}>
              <span>Investments & Assets</span>
              <span>→</span>
            </Link>
            {isAdmin ? (
            <Link to="/assistant" className={`sheet-link ${location.pathname === '/assistant' ? 'active' : ''}`} onClick={() => setMoreOpen(false)}>
              <span>AI Financial Assistant</span>
              <span>→</span>
            </Link>
            ) : null}
            {isAdmin ? (
            <Link to="/settings" className={`sheet-link ${location.pathname === '/settings' ? 'active' : ''}`} onClick={() => setMoreOpen(false)}>
              <span>Settings & Rules</span>
              <span>→</span>
            </Link>
            ) : null}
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
