import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActionMenu, type ActionItem } from './ActionMenu';
import { Button } from './Button';
import { EmptyState, Skeleton, WidgetError } from './Feedback';
import { PHONE_QUERY, useMediaQuery } from './useMediaQuery';

export interface Column<Row> {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** Right-aligned: amounts. */
  align?: 'end';
  /** Truncated to one line; the cell must carry the full text in its title. */
  clip?: boolean;
  /** Makes the column sortable. */
  sortValue?: (row: Row) => string | number;
}

export interface Sort {
  id: string;
  direction: 'asc' | 'desc';
}

export interface DataTableProps<Row> {
  rows: readonly Row[];
  columns: ReadonlyArray<Column<Row>>;
  rowKey: (row: Row) => string;
  /** Names the row in checkbox and row-action labels. */
  rowLabel: (row: Row) => string;
  caption: string;
  initialSort?: Sort;
  pageSize?: number;
  /** The API's row limit; a notice appears when it is reached. */
  cap?: number;
  capNotice?: string;
  /** Plural noun used in messages. */
  noun?: string;
  groupBy?: (row: Row) => string;
  actions?: (row: Row) => ActionItem[];
  /** Enables selection; receives the ids of the selected bulk set and a way to clear it. */
  bulkActions?: (ids: string[], clear: () => void) => ReactNode;
  /** Changes whenever the filters do; the selection and page are reset. */
  resetKey?: string;
  loading?: boolean;
  refreshing?: boolean;
  error?: boolean;
  onRetry?: () => void;
  /** True when a filter is set, which changes the empty state. */
  filtered?: boolean;
  onClearFilters?: () => void;
  emptyAction?: ReactNode;
}

/**
 * A table from 768 px and a card list below (spec C7). Sorting and paging run over the rows
 * already loaded; no totals are computed. Selection only ever covers rows on screen.
 */
export function DataTable<Row>({
  rows,
  columns,
  rowKey,
  rowLabel,
  caption,
  initialSort,
  pageSize = 50,
  cap = 200,
  capNotice,
  noun = 'transactions',
  groupBy,
  actions,
  bulkActions,
  resetKey = '',
  loading = false,
  refreshing = false,
  error = false,
  onRetry,
  filtered = false,
  onClearFilters,
  emptyAction,
}: DataTableProps<Row>) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [sort, setSort] = useState<Sort | undefined>(initialSort);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const selectAll = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPage(0);
  }, [resetKey]);
  useEffect(() => {
    setSelected(new Set());
  }, [resetKey, page, sort]);

  const sortColumn = columns.find((column) => column.id === sort?.id);
  const sorted = sortColumn?.sortValue
    ? [...rows].sort((a, b) => {
        const left = sortColumn.sortValue!(a);
        const right = sortColumn.sortValue!(b);
        const order =
          typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right));
        return sort?.direction === 'desc' ? -order : order;
      })
    : rows;

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = sorted.slice(current * pageSize, (current + 1) * pageSize);
  const picked = visible.map(rowKey).filter((id) => selected.has(id));
  const allPicked = visible.length > 0 && picked.length === visible.length;

  useEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = picked.length > 0 && !allPicked;
  });

  if (rows.length === 0) {
    if (loading) return <Skeleton rows={5} />;
    if (error) return <WidgetError what={noun} onRetry={onRetry} />;
    return filtered ? (
      <EmptyState variant="filtered" message={`No ${noun} match these filters`} onClearFilters={onClearFilters} />
    ) : (
      <EmptyState message={`No ${noun} yet`} action={emptyAction} />
    );
  }

  const toggle = (id: string) =>
    setSelected((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const toggleAll = () => setSelected(new Set(allPicked ? [] : visible.map(rowKey)));

  const changeSort = (column: Column<Row>) => {
    setSort((previous) => {
      if (previous?.id === column.id) return { id: column.id, direction: previous.direction === 'asc' ? 'desc' : 'asc' };
      const numeric = typeof column.sortValue?.(rows[0]) === 'number';
      return { id: column.id, direction: numeric ? 'desc' : 'asc' };
    });
    setPage(0);
  };

  const select = (row: Row) =>
    bulkActions ? (
      <label className="select-hit">
        <input
          type="checkbox"
          aria-label={`Select ${rowLabel(row)}`}
          checked={selected.has(rowKey(row))}
          onChange={() => toggle(rowKey(row))}
        />
      </label>
    ) : null;
  const rowActions = (row: Row) =>
    actions ? <ActionMenu label={`Actions for ${rowLabel(row)}`} items={actions(row)} /> : null;

  const groups: Array<{ name: string; rows: Row[] }> = [];
  for (const row of visible) {
    const name = groupBy?.(row) ?? '';
    const last = groups[groups.length - 1];
    if (last && last.name === name) last.rows.push(row);
    else groups.push({ name, rows: [row] });
  }
  const span = columns.length + (bulkActions ? 1 : 0) + (actions ? 1 : 0);

  return (
    <div className="data-table">
      {refreshing || loading ? (
        <div className="data-table-status" role="status">
          Refreshing…
        </div>
      ) : null}
      {error ? <WidgetError what={noun} onRetry={onRetry} /> : null}
      {rows.length >= cap ? (
        <p className="data-table-status">{capNotice ?? `Showing the latest ${cap} ${noun}. Narrow the filters to see older ones.`}</p>
      ) : null}

      {phone ? (
        <>
          {bulkActions ? (
            <label className="checkbox">
              <input type="checkbox" checked={allPicked} onChange={toggleAll} />
              <span>Select all shown</span>
            </label>
          ) : null}
          {groups.map((group) => (
            <section key={group.name} aria-label={group.name || caption}>
              {group.name ? <h3 className="eyebrow">{group.name}</h3> : null}
              <ul className="data-table-cards">
                {group.rows.map((row) => (
                  <li key={rowKey(row)} className="mobile-card-item">
                    <div className="data-table-card-head">
                      {select(row)}
                      <strong>{columns[0].cell(row)}</strong>
                      {rowActions(row)}
                    </div>
                    {columns.slice(1).map((column) => (
                      <div key={column.id} className="mobile-card-row">
                        <span className="muted">{column.header}</span>
                        <span>{column.cell(row)}</span>
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <table>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {bulkActions ? (
                <th scope="col" className="cell-select">
                  <label className="select-hit">
                    <input
                      ref={selectAll}
                      type="checkbox"
                      aria-label="Select all rows shown"
                      checked={allPicked}
                      onChange={toggleAll}
                    />
                  </label>
                </th>
              ) : null}
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  className={column.align === 'end' ? 'cell-end' : undefined}
                  aria-sort={
                    sort?.id === column.id ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined
                  }
                >
                  {column.sortValue ? (
                    <button type="button" className="sort-button" onClick={() => changeSort(column)}>
                      {column.header}
                      <span aria-hidden="true">
                        {sort?.id === column.id ? (sort.direction === 'asc' ? '↑' : '↓') : '↕'}
                      </span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              ))}
              {actions ? (
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              ) : null}
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.name}>
              {group.name ? (
                <tr className="group-row">
                  <th scope="rowgroup" colSpan={span}>
                    {group.name}
                  </th>
                </tr>
              ) : null}
              {group.rows.map((row) => (
                <tr key={rowKey(row)}>
                  {bulkActions ? <td className="cell-select">{select(row)}</td> : null}
                  {columns.map((column) => (
                    <td
                      key={column.id}
                      className={[column.align === 'end' ? 'cell-end' : '', column.clip ? 'cell-clip' : ''].join(' ').trim() || undefined}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                  {actions ? <td className="cell-end">{rowActions(row)}</td> : null}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      )}

      {pages > 1 ? (
        <div className="data-table-pager">
          <span>
            {current * pageSize + 1}–{current * pageSize + visible.length} of {sorted.length} loaded
          </span>
          <span className="inline-actions">
            <Button variant="secondary" disabled={current === 0} onClick={() => setPage(current - 1)}>
              Previous
            </Button>
            <Button variant="secondary" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>
              Next
            </Button>
          </span>
        </div>
      ) : null}

      {bulkActions && picked.length > 0 ? (
        <div className="bulk-bar">
          <span role="status">
            {picked.length} selected (of {visible.length} shown)
          </span>
          <div className="inline-actions">{bulkActions(picked, () => setSelected(new Set()))}</div>
        </div>
      ) : null}
    </div>
  );
}
