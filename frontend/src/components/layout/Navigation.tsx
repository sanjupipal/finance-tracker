import { useState, useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

const primaryItems = [
  ['/dashboard', 'Dashboard'],
  ['/budget', 'Budget'],
  ['/transactions', 'Transactions'],
  ['/credit-cards', 'Credit Cards'],
  ['/investments', 'Investments'],
] as const;

const moreItems = [
  ['/goals', 'Goals'],
  ['/subscriptions', 'Subscriptions'],
  ['/mailbox', 'Mailbox'],
  ['/import', 'Import'],
  ['/review', 'Review'],
  ['/assistant', 'Assistant'],
  ['/settings', 'Settings'],
] as const;

const allItems = [...primaryItems, ...moreItems];

export function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  const handleClose = () => {
    setMenuOpen(false);
    setMoreOpen(false);
    if (onNavigate) onNavigate();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) setMenuOpen(false);
        if (moreOpen) setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen, moreOpen]);

  const isMoreActive = moreItems.some(([path]) => location.pathname === path);

  return (
    <nav className="top-nav">
      <div className="nav-inner">
        <div className="brand-row">
          <button
            type="button"
            className="hamburger-btn"
            aria-label="Open navigation menu"
            onClick={() => setMenuOpen(true)}
          >
            ☰
          </button>
          <div className="brand-mark" aria-hidden="true">⚡</div>
          <Link to="/" className="brand-name" onClick={handleClose}>FinanceTracker<span>.AI</span></Link>
        </div>
        <div className="desktop-nav" aria-label="Primary navigation" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {primaryItems.map(([path, label]) => (
            <NavLink key={path} to={path} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              {label}
            </NavLink>
          ))}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className={`nav-link ${isMoreActive ? 'active' : ''}`}
              onClick={() => setMoreOpen(!moreOpen)}
              style={{ background: 'transparent', border: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', font: 'inherit' }}
              aria-expanded={moreOpen}
            >
              More ▾
            </button>
            {moreOpen && (
              <>
                <div
                  className="dropdown-backdrop"
                  onClick={() => setMoreOpen(false)}
                  style={{ position: 'fixed', inset: 0, zIndex: 90 }}
                />
                <div
                  className="dropdown-menu"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 8px)',
                    background: '#fff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    boxShadow: '0 10px 25px rgba(15,23,42,0.12)',
                    padding: '8px',
                    minWidth: '180px',
                    zIndex: 95,
                    display: 'grid',
                    gap: '4px',
                  }}
                >
                  {moreItems.map(([path, label]) => (
                    <NavLink
                      key={path}
                      to={path}
                      onClick={handleClose}
                      className={({ isActive }) => `side-menu-link ${isActive ? 'active' : ''}`}
                      style={{
                        padding: '9px 12px',
                        borderRadius: '8px',
                        fontSize: '13.5px',
                        fontWeight: 650,
                        color: '#334155',
                        display: 'block',
                      }}
                    >
                      {label}
                    </NavLink>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <Link to="/transactions" className="add-cta">+ Add Income/Expense</Link>
      </div>

      {/* Mobile Side Menu Drawer */}
      {menuOpen ? (
        <>
          <div className="mobile-menu-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <div className="mobile-side-menu" aria-label="Mobile side menu">
            <div className="side-menu-header">
              <div className="brand-row">
                <div className="brand-mark" aria-hidden="true">⚡</div>
                <span className="brand-name">FinanceTracker<span>.AI</span></span>
              </div>
              <button
                type="button"
                className="icon-btn close-btn"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="side-menu-links">
              {allItems.map(([path, label]) => (
                <NavLink
                  key={path}
                  to={path}
                  onClick={handleClose}
                  className={({ isActive }) => `side-menu-link ${isActive ? 'active' : ''}`}
                >
                  {label}
                </NavLink>
              ))}
            </div>
            <div className="side-menu-footer">
              <Link
                to="/transactions"
                className="btn btn-primary side-menu-cta"
                onClick={handleClose}
              >
                + Add Income/Expense
              </Link>
            </div>
          </div>
        </>
      ) : null}
    </nav>
  );
}
