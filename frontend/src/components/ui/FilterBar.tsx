import { useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Drawer } from './Dialog';
import { Input } from './Form';
import { CloseIcon } from './icons';

export interface FilterChip {
  id: string;
  label: string;
  /** e.g. "Date filter is temporarily unavailable" */
  error?: string;
  onRemove: () => void;
}

/** A visible search field, the remaining filters in a drawer, and removable chips (spec C8). */
export function FilterBar({
  search,
  onSearchChange,
  searchLabel = 'Search',
  chips,
  onClearAll,
  children,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  searchLabel?: string;
  chips: readonly FilterChip[];
  onClearAll: () => void;
  /** The filter controls shown in the drawer. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="filter-bar">
      <div className="filter-bar-row">
        <Input
          type="search"
          aria-label={searchLabel}
          placeholder={searchLabel}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
        <Button variant="secondary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {`Filters (${chips.length})`}
        </Button>
      </div>
      {chips.length ? (
        <ul className="filter-chips" aria-label="Active filters">
          {chips.map((chip) => (
            <li key={chip.id}>
              <button
                type="button"
                className={`filter-chip ${chip.error ? 'invalid' : ''}`.trim()}
                aria-label={`Remove filter ${chip.label}`}
                onClick={chip.onRemove}
              >
                {chip.label}
                <CloseIcon />
              </button>
              {chip.error ? (
                <span className="field-error" role="status">
                  {chip.error}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <Drawer open={open} title="Filters" onClose={() => setOpen(false)}>
        <div className="stack-md">{children}</div>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClearAll}>
            Clear filters
          </Button>
          <Button onClick={() => setOpen(false)}>Done</Button>
        </div>
      </Drawer>
    </div>
  );
}
