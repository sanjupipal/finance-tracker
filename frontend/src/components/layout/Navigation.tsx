import { Link, NavLink } from 'react-router-dom';

const items = [
  ['/dashboard', 'Dashboard'],
  ['/transactions', 'Transactions'],
  ['/import', 'Import'],
  ['/review', 'Review'],
  ['/investments', 'Investments'],
  ['/goals', 'Goals'],
  ['/assistant', 'Assistant'],
  ['/settings', 'Settings'],
] as const;

export function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="top-nav">
      <div className="nav-inner">
        <div className="brand-row">
          <div className="brand-mark" aria-hidden="true">⚡</div>
          <Link to="/" className="brand-name" onClick={onNavigate}>FinanceTracker<span>.AI</span></Link>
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
      <div className="mobile-nav" aria-label="Mobile navigation">
        {items.map(([path, label]) => (
          <NavLink key={path} to={path} onClick={onNavigate} className={({ isActive }) => `mobile-nav-link ${isActive ? 'active' : ''}`}>
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
