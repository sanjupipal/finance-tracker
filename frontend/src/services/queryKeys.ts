import type { QueryClient } from '@tanstack/react-query';

/** Root query keys whose data is derived from the ledger. */
export const LEDGER_QUERY_ROOTS = [
  'transactions',
  'transactions-search',
  'review',
  'duplicates',
  'inbox-summary',
  'dashboard',
  'budgets',
  'zerobase',
  'insights',
  'forecast',
  'runway',
  'accounts',
  'credit-cards',
  'net-worth',
] as const;

/** Call after any write that adds, changes or removes a transaction. */
export async function invalidateLedgerWrites(client: QueryClient): Promise<void> {
  await Promise.all(LEDGER_QUERY_ROOTS.map((root) => client.invalidateQueries({ queryKey: [root] })));
}
