import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAssistant } from '../../context/AssistantContext';
import { useAuthorization } from '../../security/useAuthorization';
import { PlusIcon } from '../ui/icons';
import { PHONE_QUERY, useMediaQuery } from '../ui/useMediaQuery';
import { PrimaryNav } from './PrimaryNav';
import { ProfileDisclosure } from './ProfileDisclosure';

/** `lg`: the header has no room for the full Add label. */
const SHORT_ADD_QUERY = '(min-width: 1024px) and (max-width: 1279px)';
/** `xl` and up: the brand has its subtitle. */
const SUBTITLE_QUERY = '(min-width: 1280px)';

type Menu = 'more' | 'profile';

export function AppHeader() {
  const { can } = useAuthorization();
  const { openQuickAdd } = useAssistant();
  const { pathname, search } = useLocation();
  const phone = useMediaQuery(PHONE_QUERY);
  const shortAdd = useMediaQuery(SHORT_ADD_QUERY);
  const subtitle = useMediaQuery(SUBTITLE_QUERY);
  const [menu, setMenu] = useState<Menu | null>(null);

  const setMore = useCallback((open: boolean) => setMenu((now) => (open ? 'more' : now === 'more' ? null : now)), []);
  const setProfile = useCallback(
    (open: boolean) => setMenu((now) => (open ? 'profile' : now === 'profile' ? null : now)),
    [],
  );

  useEffect(() => {
    setMenu(null);
  }, [pathname, search]);

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">₹</span>
          <span className="brand-text">
            <span className="brand-name">
              FinanceTracker<span>.AI</span>
            </span>
            {subtitle ? <span className="brand-sub">Household finance</span> : null}
          </span>
          {/* The name keeps the words on screen and adds where the link goes (WCAG 2.5.3). */}
          <span className="sr-only">, Dashboard</span>
        </Link>
        <PrimaryNav phone={phone} moreOpen={menu === 'more'} onMoreOpenChange={setMore} />
        <div className="header-actions">
          {can('transactions.create') ? (
            <button type="button" className="add-cta" aria-label="Add income / expense" onClick={() => openQuickAdd()}>
              <PlusIcon />
              <span className="add-cta-label" aria-hidden="true">
                {shortAdd ? 'Add' : 'Add Income / Expense'}
              </span>
            </button>
          ) : null}
          <ProfileDisclosure phone={phone} open={menu === 'profile'} onOpenChange={setProfile} />
        </div>
      </div>
    </header>
  );
}
