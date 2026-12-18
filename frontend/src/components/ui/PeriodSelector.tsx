import { useEffect, useState, type FormEvent } from 'react';
import { Button } from './Button';
import { Dialog, Sheet } from './Dialog';
import { Field, Input, Select } from './Form';
import { ChevronDownIcon } from './icons';
import { SegmentedControl } from './SegmentedControl';

export const PERIOD_OPTIONS = [
  { value: 'DAY', label: 'Day' },
  { value: 'WEEK', label: 'Week' },
  { value: 'MONTH', label: 'Month' },
  { value: 'QUARTER', label: 'Quarter' },
  { value: 'FY', label: 'Financial year' },
  { value: 'CUSTOM', label: 'Custom' },
] as const;

export type PeriodType = (typeof PERIOD_OPTIONS)[number]['value'];

export interface PeriodValue {
  periodType: PeriodType;
  /** `YYYY-MM-DD`, for CUSTOM only. */
  fromDate?: string;
  toDate?: string;
}

/** States what a widget's figure covers, e.g. "Household-wide · next 15 days" (spec B4). */
export function ScopeChip({ children }: { children: string }) {
  return <span className="scope-chip">{children}</span>;
}

function CustomRangeDialog({
  initial,
  onApply,
  onClose,
}: {
  initial: PeriodValue;
  onApply: (from: string, to: string) => void;
  onClose: () => void;
}) {
  const [from, setFrom] = useState(initial.fromDate ?? '');
  const [to, setTo] = useState(initial.toDate ?? '');
  const [error, setError] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!from || !to) setError('Choose both dates.');
    else if (from > to) setError('The start date must not be after the end date.');
    else onApply(from, to);
  };
  return (
    <Dialog title="Custom period" onClose={onClose}>
      <form className="stack-md" onSubmit={submit} noValidate>
        <Field label="From date">
          <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </Field>
        <Field label="To date" error={error || undefined}>
          <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </Field>
        <div className="modal-actions">
          <Button type="submit">Apply</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** All six periods: one button and a sheet on phones, a segmented row from 768 px (spec B4). */
export function PeriodSelector({
  value,
  onChange,
  members,
  memberId = 'ALL',
  onMemberChange,
}: {
  value: PeriodValue;
  onChange: (value: PeriodValue) => void;
  members?: ReadonlyArray<{ id: string; name: string }>;
  memberId?: string;
  onMemberChange?: (id: string) => void;
}) {
  const [layer, setLayer] = useState<'sheet' | 'leaving-sheet' | 'custom' | null>(null);
  // The sheet closes first and hands focus back to its button, so the dialog can return it there.
  useEffect(() => {
    if (layer === 'leaving-sheet') setLayer('custom');
  }, [layer]);
  const current = PERIOD_OPTIONS.find((option) => option.value === value.periodType)?.label ?? '';

  const choose = (periodType: PeriodType) => {
    if (periodType === 'CUSTOM') {
      setLayer(layer === 'sheet' ? 'leaving-sheet' : 'custom');
      return;
    }
    setLayer(null);
    onChange({ periodType });
  };

  return (
    <div className="period-selector">
      <button
        type="button"
        className="btn btn-secondary period-compact"
        aria-haspopup="dialog"
        aria-label={`Period: ${current}. Change period`}
        onClick={() => setLayer('sheet')}
      >
        {current}
        <ChevronDownIcon />
      </button>
      <SegmentedControl
        className="period-row"
        label="Period"
        options={PERIOD_OPTIONS}
        value={value.periodType}
        onChange={choose}
      />
      {onMemberChange ? (
        <Select
          className="period-member"
          aria-label="Household member filter"
          value={memberId}
          onChange={(event) => onMemberChange(event.target.value)}
        >
          <option value="ALL">Whole household</option>
          {(members ?? []).map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
          <option value="SHARED">Shared only</option>
        </Select>
      ) : null}
      {layer === 'sheet' ? (
        <Sheet title="Period" onClose={() => setLayer(null)}>
          <ul className="menu-list">
            {PERIOD_OPTIONS.map((option) => (
              <li key={option.value}>
                <button
                  type="button"
                  className="menu-item"
                  aria-pressed={option.value === value.periodType}
                  onClick={() => choose(option.value)}
                >
                  {option.label}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      ) : null}
      {layer === 'custom' ? (
        <CustomRangeDialog
          initial={value}
          onClose={() => setLayer(null)}
          onApply={(fromDate, toDate) => {
            setLayer(null);
            onChange({ periodType: 'CUSTOM', fromDate, toDate });
          }}
        />
      ) : null}
    </div>
  );
}
