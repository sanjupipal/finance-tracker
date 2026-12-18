// @vitest-environment jsdom
import { act, useState } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { BarList } from '../../src/components/ui/BarList';
import { Button } from '../../src/components/ui/Button';
import { budgetTone } from '../../src/components/ui/budgetTone';
import { EmptyState, InlineAlert, Skeleton, WidgetError } from '../../src/components/ui/Feedback';
import { Field, Input, MoneyInput } from '../../src/components/ui/Form';
import { Meter } from '../../src/components/ui/Meter';
import { MetricCard } from '../../src/components/ui/MetricCard';
import { PeriodSelector, type PeriodValue } from '../../src/components/ui/PeriodSelector';
import { SegmentedControl } from '../../src/components/ui/SegmentedControl';
import { labelFor, StatusPill } from '../../src/components/ui/StatusPill';
import { TabPanel, Tabs, useTabParam } from '../../src/components/ui/Tabs';
import { TrendChart } from '../../src/components/ui/TrendChart';
import { zodResolver } from '../../src/components/ui/zodResolver';
import { invalidateLedgerWrites } from '../../src/services/queryKeys';
import {
  buttonLabels,
  cleanup,
  clickButton,
  findButton,
  installBackend,
  renderWithProviders,
  sleep,
  typeInto,
} from '../security/helpers';

afterEach(cleanup);

async function render(ui: React.ReactElement, path = '/') {
  installBackend();
  return renderWithProviders(ui, { path });
}
async function key(target: Element, name: string) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  });
}

function TabsDemo() {
  const [tab, setTab] = useTabParam<'a' | 'b' | 'c'>('a');
  return (
    <>
      <Tabs idBase="demo" label="Demo" active={tab} onChange={setTab} tabs={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B', badge: 2 }, { id: 'c', label: 'C' }]} />
      <TabPanel idBase="demo" id={tab}>panel {tab}</TabPanel>
    </>
  );
}

describe('Tabs and SegmentedControl', () => {
  it('has a roving tab stop, arrow/Home/End keys, a labelled panel and keeps other params', async () => {
    const mounted = await render(<TabsDemo />, '/x?keep=1');
    const c = mounted.container;
    const tabs = () => Array.from(c.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    tabs()[0].focus();
    await key(tabs()[0], 'ArrowRight');
    expect(document.activeElement).toBe(tabs()[1]);
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    expect(mounted.location().search).toContain('keep=1');
    expect(mounted.location().search).toContain('tab=b');
    await key(tabs()[1], 'End');
    await key(tabs()[2], 'ArrowRight');
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
    await key(tabs()[0], 'ArrowLeft');
    await key(tabs()[2], 'Home');
    const panel = c.querySelector('[role="tabpanel"]')!;
    expect(panel.id).toBe(tabs()[0].getAttribute('aria-controls'));
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[0].id);
  });

  it('SegmentedControl is a labelled group of toggle buttons', async () => {
    const onChange = vi.fn();
    const { container } = await render(
      <SegmentedControl label="Theme" value="light" onChange={onChange} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />,
    );
    expect(container.querySelector('[role="group"]')!.getAttribute('aria-label')).toBe('Theme');
    expect(findButton(container, 'Light')!.getAttribute('aria-pressed')).toBe('true');
    await clickButton(container, 'Dark');
    expect(onChange).toHaveBeenCalledWith('dark');
  });
});

function PeriodDemo({ onChange }: { onChange: (v: PeriodValue) => void }) {
  const [value, setValue] = useState<PeriodValue>({ periodType: 'MONTH' });
  return (
    <PeriodSelector value={value} onChange={(v) => { setValue(v); onChange(v); }} members={[{ id: 'P01', name: 'Alex' }]} onMemberChange={vi.fn()} />
  );
}

describe('PeriodSelector', () => {
  it('offers all six periods in the row and the phone sheet, and validates a custom range', async () => {
    const onChange = vi.fn();
    const { container } = await render(<PeriodDemo onChange={onChange} />);
    const row = () => Array.from(container.querySelectorAll('.period-row button')).map((b) => b.textContent);
    expect(row()).toEqual(['Day', 'Week', 'Month', 'Quarter', 'Financial year', 'Custom']);
    expect(container.querySelector('select[aria-label="Household member filter"]')!.textContent).toBe('Whole householdAlexShared only');

    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Period: Month. Change period"]')!.click());
    const sheet = container.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(sheet.querySelectorAll('.menu-item')).toHaveLength(6);
    await act(async () => sheet.querySelectorAll<HTMLButtonElement>('.menu-item')[5].click());

    const [from, to] = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="date"]'));
    await typeInto(from, '2026-12-10');
    await typeInto(to, '2026-12-01');
    await clickButton(container, 'Apply');
    expect(container.textContent).toContain('The start date must not be after the end date.');
    expect(to.getAttribute('aria-invalid')).toBe('true');
    expect(onChange).not.toHaveBeenCalled();
    await typeInto(to, '2026-12-18');
    await clickButton(container, 'Apply');
    expect(onChange).toHaveBeenCalledWith({ periodType: 'CUSTOM', fromDate: '2026-12-10', toDate: '2026-12-18' });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('data display', () => {
  it('StatusPill uses the closed vocabulary and never prints a raw enum', async () => {
    expect(labelFor('NEEDS_REVIEW')).toBe('Needs review');
    expect(labelFor('GMAIL_SYNC')).toBe('Gmail sync');
    const { container } = await render(<StatusPill status="OVER_BUDGET" />);
    expect(container.textContent).toBe('Over budget');
    expect(container.querySelector('span')!.className).toBe('status-pill danger');
  });

  it('BarList ranks the top five, groups the rest as Other and hides the bars', async () => {
    const items = [10, 70, 60, 50, 40, 30, 20].map((value, i) => ({ id: `c${i}`, label: `Cat ${value}`, value }));
    const { container } = await render(<BarList items={items} scope="Dec" label="Spending by category" />);
    const rows = Array.from(container.querySelectorAll('li'));
    expect(rows.map((r) => r.querySelector('.bar-list-label')!.textContent)).toEqual(['Cat 70', 'Cat 60', 'Cat 50', 'Cat 40', 'Cat 30', 'Other']);
    expect(rows[5].textContent).toContain('₹30');
    expect(rows[0].textContent).toContain('25%');
    expect(rows[5].querySelector('.series-other')).not.toBeNull();
    expect(rows.every((r) => r.querySelector('.bar-list-track')!.getAttribute('aria-hidden') === 'true')).toBe(true);
    await cleanup();
    const empty = await render(<BarList items={[]} scope="Dec 2026" label="x" />);
    expect(empty.container.textContent).toBe('No spending recorded for Dec 2026');
  });

  it('Meter follows the budget rule and describes itself', async () => {
    expect([79, 80, 99, 100].map(budgetTone)).toEqual(['positive', 'warning', 'warning', 'negative']);
    const { container } = await render(<Meter label="Shopping" value={7900} max={6000} />);
    const meter = container.querySelector('[role="meter"]')!;
    expect(meter.getAttribute('aria-label')).toBe('Shopping');
    expect(meter.getAttribute('aria-valuenow')).toBe('100');
    expect(meter.getAttribute('aria-valuetext')).toBe('₹7,900 of ₹6,000, 132%');
    expect(container.textContent).toContain('Over by ₹1,900');
  });

  it('MetricCard: no delta for an incomplete period; loading, error and missing states', async () => {
    const delta = { pct: -3.6, versus: 'Nov', goodWhen: 'down' as const };
    const { container } = await render(
      <>
        <MetricCard label="Spending" value={18350} context="Nov total ₹19,035" delta={{ ...delta, complete: false }} />
        <MetricCard label="Spent" value={18350} delta={{ ...delta, complete: true }} />
        <MetricCard label="Income" value={null} unavailableReason="No income recorded" />
        <MetricCard label="Savings" value={1} loading />
        <MetricCard label="Net worth" value={1} error />
      </>,
    );
    const cards = Array.from(container.querySelectorAll('.metric-card'));
    expect(cards[0].textContent).toBe('Spending₹18,350Nov total ₹19,035');
    expect(cards[1].querySelector('.metric-delta.positive')!.textContent).toBe('↓ 3.6% vs Nov');
    expect(cards[2].textContent).toBe('Income—No income recorded');
    expect(cards[3].querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(cards[4].textContent).toContain("Couldn't load net worth.");
  });

  it('TrendChart has a legend, a hidden table, a partial month and arrow-key columns', async () => {
    const data = [
      { yearMonth: '2026-11', income: 185000, expense: 19035 },
      { yearMonth: '2026-12', income: 185000, expense: 18350 },
    ];
    const { container } = await render(<TrendChart data={data} currentMonth="2026-12" />);
    expect(Array.from(container.querySelectorAll('.trend-legend li')).map((li) => li.textContent)).toEqual(['Income', 'Spending']);
    expect(container.querySelectorAll('table tbody tr')).toHaveLength(2);
    expect(container.querySelector('svg')!.textContent).toContain('so far');
    const columns = Array.from(container.querySelectorAll<SVGGElement>('.trend-column'));
    expect(columns[1].getAttribute('aria-label')).toBe('Dec 2026 (so far): income ₹1,85,000, spending ₹18,350');
    expect(columns.map((g) => g.getAttribute('tabindex'))).toEqual(['0', '-1']);
    await act(async () => columns[0].focus());
    expect(container.querySelector('.trend-tooltip')!.textContent).toContain('Nov 2026');
    await key(columns[0], 'ArrowRight');
    expect(document.activeElement).toBe(columns[1]);
    expect(container.querySelector('.trend-tooltip')!.textContent).toContain('Dec 2026');
  });
});

describe('buttons, forms and feedback', () => {
  it('Button forwards native and aria props; ghost and danger-ghost have their own looks', async () => {
    const { container } = await render(
      <>
        <Button variant="ghost" aria-describedby="why" data-x="1" title="t">Quiet</Button>
        <Button variant="danger-ghost" size="touch" disabled>Remove</Button>
      </>,
    );
    const quiet = findButton(container, 'Quiet')!;
    expect([quiet.getAttribute('aria-describedby'), quiet.getAttribute('data-x'), quiet.title, quiet.type]).toEqual(['why', '1', 't', 'button']);
    expect(quiet.className).toBe('btn btn-quiet');
    expect(findButton(container, 'Remove')!.className).toBe('btn btn-danger-ghost btn-touch');
    expect(findButton(container, 'Remove')!.disabled).toBe(true);
  });

  it('Field links label, hint and error; MoneyInput is decimal and capped', async () => {
    const { container } = await render(
      <Field label="Amount" hint="In rupees" error="Required" required>
        <MoneyInput />
      </Field>,
    );
    const input = container.querySelector('input')!;
    expect(container.querySelector('label')!.textContent).toBe('Amount (required)');
    expect(container.querySelector('label')!.htmlFor).toBe(input.id);
    expect(input.required).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = input.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent);
    expect(described).toEqual(['In rupees', 'Required']);
    expect(input.getAttribute('inputmode')).toBe('decimal');
    expect(input.max).toBe('1000000000');
  });

  it('zodResolver puts errors inline and focuses the first invalid field', async () => {
    const schema = z.object({ name: z.string().min(1, 'Name is required'), note: z.string() });
    const onValid = vi.fn();
    function Demo() {
      const form = useForm({ defaultValues: { name: '', note: '' }, resolver: zodResolver(schema) });
      return (
        <form onSubmit={form.handleSubmit(onValid)}>
          <Field label="Name" error={form.formState.errors.name?.message}>
            <Input {...form.register('name')} />
          </Field>
          <button type="submit">Save</button>
        </form>
      );
    }
    const { container } = await render(<Demo />);
    await clickButton(container, 'Save');
    await sleep();
    expect(container.querySelector('.field-error')!.textContent).toBe('Name is required');
    expect(document.activeElement).toBe(container.querySelector('input'));
    await typeInto(container.querySelector('input')!, 'Rent');
    await clickButton(container, 'Save');
    await sleep();
    expect(onValid.mock.calls[0][0]).toEqual({ name: 'Rent', note: '' });
  });

  it('InlineAlert, Skeleton, WidgetError and EmptyState expose their states', async () => {
    const retry = vi.fn();
    const clear = vi.fn();
    const { container } = await render(
      <>
        <InlineAlert variant="warning">Partial</InlineAlert>
        <InlineAlert variant="error" assertive>Failed</InlineAlert>
        <Skeleton rows={5} />
        <WidgetError what="spending by category" onRetry={retry} />
        <EmptyState variant="filtered" message="No transactions match these filters" onClearFilters={clear} />
      </>,
    );
    expect(container.querySelector('.inline-alert-warning')!.getAttribute('role')).toBe('status');
    expect(container.querySelector('.inline-alert-error')!.getAttribute('role')).toBe('alert');
    expect(container.querySelectorAll('.skeleton')).toHaveLength(5);
    expect(container.textContent).toContain("Couldn't load spending by category.");
    expect(buttonLabels(container)).toEqual(['Retry', 'Clear filters']);
    await clickButton(container, 'Retry');
    await clickButton(container, 'Clear filters');
    expect(retry).toHaveBeenCalled();
    expect(clear).toHaveBeenCalled();
  });

  it('invalidateLedgerWrites marks every ledger-derived query stale and no other', async () => {
    const client = new QueryClient();
    const keys = [['transactions'], ['dashboard', 'overview'], ['net-worth', 'ALL'], ['inbox-summary'], ['me', 'profile']];
    keys.forEach((k) => client.setQueryData(k, 1));
    await invalidateLedgerWrites(client);
    expect(keys.map((k) => client.getQueryState(k)!.isInvalidated)).toEqual([true, true, true, true, false]);
  });
});
