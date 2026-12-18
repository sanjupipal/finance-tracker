// @vitest-environment jsdom
import { act, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable, type Column, type DataTableProps } from '../../src/components/ui/DataTable';
import { FilterBar } from '../../src/components/ui/FilterBar';
import { cleanup, clickButton, findButton, installBackend, renderWithProviders, typeInto } from '../security/helpers';

afterEach(cleanup);

interface Row { id: string; date: string; merchant: string; amount: number }
const rows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `r${i}`,
    date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
    merchant: `M${String(i).padStart(3, '0')}`,
    amount: (i * 37) % 101,
  }));
const columns: Array<Column<Row>> = [
  { id: 'merchant', header: 'Merchant', cell: (r) => r.merchant, sortValue: (r) => r.merchant },
  { id: 'date', header: 'Date', cell: (r) => r.date, sortValue: (r) => r.date },
  { id: 'amount', header: 'Amount', align: 'end', cell: (r) => r.amount, sortValue: (r) => r.amount },
];
const base = { columns, rowKey: (r: Row) => r.id, rowLabel: (r: Row) => r.merchant, caption: 'Ledger' };

async function render(ui: React.ReactElement) {
  installBackend();
  return (await renderWithProviders(ui)).container;
}
const table = (props: Partial<DataTableProps<Row>> & { rows: Row[] }) => <DataTable<Row> {...base} {...props} />;
const cells = (c: HTMLElement, column = 0) =>
  Array.from(c.querySelectorAll('tbody tr')).map((tr) => tr.querySelectorAll('td')[column]?.textContent ?? '');
const header = (c: HTMLElement, name: string) =>
  Array.from(c.querySelectorAll('th')).find((th) => th.textContent?.startsWith(name))!;

describe('DataTable', () => {
  it('sorts loaded rows with aria-sort, newest first by default', async () => {
    const c = await render(table({ rows: rows(5), initialSort: { id: 'date', direction: 'desc' } }));
    expect(cells(c, 1)[0]).toBe('2026-12-05');
    expect(header(c, 'Date').getAttribute('aria-sort')).toBe('descending');
    await clickButton(c, 'Amount↕');
    expect(header(c, 'Amount').getAttribute('aria-sort')).toBe('descending');
    const amounts = cells(c, 2).map(Number);
    expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
    expect(header(c, 'Date').hasAttribute('aria-sort')).toBe(false);
  });

  it('pages in fifties and shows the cap notice only at the cap', async () => {
    const c = await render(table({ rows: rows(200) }));
    expect(c.querySelectorAll('tbody tr')).toHaveLength(50);
    expect(c.textContent).toContain('1–50 of 200 loaded');
    expect(c.textContent).toContain('Showing the latest 200 transactions. Narrow the filters to see older ones.');
    expect(findButton(c, 'Previous')!.disabled).toBe(true);
    await clickButton(c, 'Next');
    expect(c.textContent).toContain('51–100 of 200 loaded');
    await cleanup();
    expect((await render(table({ rows: rows(199) }))).textContent).not.toContain('Showing the latest');
  });

  it('selects only rows on screen and clears when the filters change', async () => {
    const bulk = vi.fn();
    function Demo() {
      const [filter, setFilter] = useState('');
      return (
        <>
          <button type="button" onClick={() => setFilter('x')}>filter</button>
          {table({ rows: rows(60), resetKey: filter, bulkActions: (ids) => <button type="button" onClick={() => bulk(ids)}>Confirm</button> })}
        </>
      );
    }
    const c = await render(<Demo />);
    const all = () => c.querySelector<HTMLInputElement>('input[aria-label="Select all rows shown"]')!;
    await act(async () => all().click());
    expect(c.querySelector('.bulk-bar')!.textContent).toContain('50 selected (of 50 shown)');
    await clickButton(c, 'Confirm');
    expect(bulk.mock.calls[0][0]).toHaveLength(50);
    await clickButton(c, 'Next');
    expect(c.querySelector('.bulk-bar')).toBeNull();
    await act(async () => c.querySelector<HTMLInputElement>('input[aria-label="Select M050"]')!.click());
    expect(c.querySelector('.bulk-bar')!.textContent).toContain('1 selected (of 10 shown)');
    expect(all().indeterminate).toBe(true);
    await clickButton(c, 'filter');
    expect(c.querySelector('.bulk-bar')).toBeNull();
  });

  it('names row actions and groups by day', async () => {
    const c = await render(
      table({ rows: rows(2), groupBy: (r) => r.date, actions: () => [{ id: 'edit', label: 'Edit', onSelect: vi.fn() }] }),
    );
    expect(c.querySelector('button[aria-label="Actions for M001"]')).not.toBeNull();
    expect(c.querySelectorAll('th[scope="rowgroup"]')).toHaveLength(2);
    expect(c.querySelector('caption')!.textContent).toBe('Ledger');
  });

  it('has loading, error, new, filtered and refreshing states', async () => {
    const retry = vi.fn();
    expect((await render(table({ rows: [], loading: true }))).querySelectorAll('.skeleton')).toHaveLength(5);
    const failed = await render(table({ rows: [], error: true, onRetry: retry }));
    await clickButton(failed, 'Retry');
    expect(retry).toHaveBeenCalled();
    expect((await render(table({ rows: [] }))).textContent).toBe('No transactions yet');
    expect((await render(table({ rows: [], filtered: true, onClearFilters: vi.fn() }))).textContent).toContain(
      'No transactions match these filters',
    );
    const stale = await render(table({ rows: rows(3), refreshing: true }));
    expect(stale.textContent).toContain('Refreshing…');
    expect(stale.querySelectorAll('tbody tr')).toHaveLength(3);
  });

  it('becomes a card list on a phone', async () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes('max-width'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      const c = await render(table({ rows: rows(2), bulkActions: () => null }));
      expect(c.querySelector('table')).toBeNull();
      expect(c.querySelectorAll('.mobile-card-item')).toHaveLength(2);
      expect(c.querySelector('input[aria-label="Select M000"]')).not.toBeNull();
    } finally {
      delete (window as { matchMedia?: unknown }).matchMedia;
    }
  });
});

describe('FilterBar', () => {
  it('keeps search visible, puts filters in a drawer and shows removable chips', async () => {
    const remove = vi.fn();
    const search = vi.fn();
    const c = await render(
      <FilterBar
        search=""
        onSearchChange={search}
        onClearAll={vi.fn()}
        chips={[{ id: 'from', label: 'From 1 Dec', error: 'Date filter is temporarily unavailable', onRemove: remove }]}
      >
        <span>extra filters</span>
      </FilterBar>,
    );
    expect(c.textContent).not.toContain('extra filters');
    await typeInto(c.querySelector<HTMLInputElement>('input[type="search"]')!, 'cafe');
    expect(search).toHaveBeenCalledWith('cafe');
    expect(c.textContent).toContain('Date filter is temporarily unavailable');
    await act(async () => c.querySelector<HTMLButtonElement>('button[aria-label="Remove filter From 1 Dec"]')!.click());
    expect(remove).toHaveBeenCalled();
    await clickButton(c, 'Filters (1)');
    expect(c.querySelector('[role="dialog"]')!.textContent).toContain('extra filters');
    await clickButton(c, 'Done');
    expect(c.querySelector('[role="dialog"]')).toBeNull();
  });
});
