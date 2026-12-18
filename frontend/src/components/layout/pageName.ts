import { NAV_ITEMS, canAccessPath, findRoutePolicy, matchNav, type NavMatch } from '../../security/route-permissions';

export const APP_NAME = 'FinanceTracker.AI';

const TRANSACTION_ALIASES: Readonly<Record<string, string>> = {
  '/review': 'review',
  '/import': 'sources',
  '/mailbox': 'sources',
};

/**
 * Review and Import stay under Transactions in the navigation, but the page is named after the open
 * tab (spec B1). A tab the role may not open shows the ledger, so it keeps the ledger's name.
 */
function transactionsName(pathname: string, search: string, role: unknown): NavMatch {
  const params = new URLSearchParams(search);
  const raw = params.get('tab');
  const tab =
    raw === 'review' || raw === 'sources' || raw === 'ledger'
      ? raw
      : params.get('connected') || params.get('error')
        ? 'sources'
        : TRANSACTION_ALIASES[pathname.replace(/\/+$/, '')];
  return (tab === 'review' || tab === 'sources') && canAccessPath(role, `/transactions?tab=${tab}`)
    ? tab
    : 'transactions';
}

/** The name used for the document title and the route announcement: the navigation label. */
export function pageName(pathname: string, search: string, role: unknown): string {
  const nav = matchNav(pathname, search);
  const match = nav === 'transactions' ? transactionsName(pathname, search, role) : nav;
  if (match === 'settings') return 'Settings';
  return NAV_ITEMS.find((item) => item.id === match)?.label ?? findRoutePolicy(pathname)?.title ?? APP_NAME;
}
