import { useState, useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';

const items = [
  ['/dashboard', 'Dashboard'],
  ['/budget', 'Budget'],
  ['/mailbox', 'Mailbox'],
  ['/credit-cards', 'Credit Cards'],
  ['/subscriptions', 'Subscriptions'],
  ['/transactions', 'Transactions'],
  ['/import', 'Import'],
  ['/review', 'Review'],
  ['/investments', 'Investments'],
  ['/goals', 'Goals'],
  ['/assistant', 'Assistant'],
  ['/settings', 'Settings'],
] as const;

export function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const handleClose = () => {
    setMenuOpen(false);
    if (onNavigate) onNavigate();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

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
        <div className="desktop-nav" aria-label="Primary navigation">
          {items.map(([path, label]) => (
            <NavLink key={path} to={path} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              {label}
            </NavLink>
          ))}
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
              {items.map(([path, label]) => (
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
