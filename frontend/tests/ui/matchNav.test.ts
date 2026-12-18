import { describe, expect, it } from 'vitest';
import { pageName } from '../../src/components/layout/pageName';
import { NAV_ITEMS, ROUTE_POLICIES, TAB_POLICIES, matchNav } from '../../src/security/route-permissions';

const CASES: ReadonlyArray<[path: string, search: string, expected: string]> = [
  ['/', '', 'dashboard'],
  ['/dashboard', '', 'dashboard'],
  ['/transactions', '', 'transactions'],
  ['/transactions', '?tab=ledger', 'transactions'],
  ['/transactions', '?tab=review', 'transactions'],
  ['/transactions', '?tab=sources', 'transactions'],
  ['/review', '', 'transactions'],
  ['/import', '', 'transactions'],
  ['/mailbox', '', 'transactions'],
  ['/planning', '', 'budget'],
  ['/planning', '?tab=budgets', 'budget'],
  ['/planning', '?tab=bills', 'bills'],
  ['/planning', '?tab=goals', 'goals'],
  ['/planning', '?tab=nope', 'budget'],
  ['/budget', '', 'budget'],
  ['/subscriptions', '', 'bills'],
  ['/goals', '', 'goals'],
  ['/goals', '?tab=bills', 'bills'],
  ['/wealth', '', 'accounts'],
  ['/wealth', '?tab=accounts', 'accounts'],
  ['/wealth', '?tab=investments', 'investments'],
  ['/wealth', '?tab=cards', 'credit-cards'],
  ['/investments', '', 'investments'],
  ['/credit-cards', '', 'credit-cards'],
  ['/credit-cards', '?tab=accounts', 'accounts'],
  ['/insights', '', 'insights'],
  ['/assistant', '', 'assistant'],
  ['/settings', '', 'settings'],
  ['/settings', '?section=profile', 'settings'],
  ['/settings/', '', 'settings'],
];

describe('matchNav', () => {
  it.each(CASES)('%s%s belongs to %s', (path, search, expected) => {
    expect(matchNav(path, search)).toBe(expected);
  });

  it('covers every protected route and tab', () => {
    for (const policy of ROUTE_POLICIES.filter((p) => p.access === 'protected')) {
      expect(matchNav(policy.path, ''), policy.path).not.toBeNull();
    }
    for (const [path, tabs] of Object.entries(TAB_POLICIES)) {
      for (const tab of Object.keys(tabs)) expect(CASES.some(([p, s]) => p === path && s === `?tab=${tab}`)).toBe(true);
    }
  });

  it('matches nothing outside the app', () => {
    expect(matchNav('/login', '')).toBeNull();
    expect(matchNav('/nope', '')).toBeNull();
  });

  it('every item except the profile links is matched by its own URL, or sits under Transactions', () => {
    for (const item of NAV_ITEMS.filter((i) => i.group !== 'account')) {
      const [path, query = ''] = item.to.split('?');
      expect(matchNav(path, query)).toBe(item.id === 'review' || item.id === 'sources' ? 'transactions' : item.id);
    }
  });
});

describe('pageName', () => {
  it.each([
    ['/transactions', '', 'ADMIN', 'Transactions'],
    ['/transactions', '?tab=review', 'USER', 'Review'],
    ['/review', '', 'USER', 'Review'],
    ['/transactions', '?tab=sources', 'ADMIN', 'Import & sources'],
    ['/import', '', 'ADMIN', 'Import & sources'],
    ['/transactions', '?connected=true', 'ADMIN', 'Import & sources'],
    ['/mailbox', '?tab=ledger', 'ADMIN', 'Transactions'],
    // A tab the role may not open shows the ledger.
    ['/transactions', '?tab=sources', 'USER', 'Transactions'],
  ])('%s%s for %s is "%s"', (path, search, role, name) => {
    expect(pageName(path, search, role)).toBe(name);
  });
});
