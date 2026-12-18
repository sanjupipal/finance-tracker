// @vitest-environment jsdom
import { act, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionMenu } from '../../src/components/ui/ActionMenu';
import { ConfirmDialog, Drawer } from '../../src/components/ui/Dialog';
import { ToastRegion } from '../../src/components/ui/Toast';
import { useToast } from '../../src/hooks';
import { cleanup, clickButton, findButton, installBackend, renderWithProviders, sleep } from '../security/helpers';

afterEach(async () => {
  vi.useRealTimers();
  await cleanup();
});

async function key(name: string, options: KeyboardEventInit = {}) {
  await act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...options }),
    );
  });
}
const active = () => document.activeElement?.textContent?.trim();
async function render(ui: React.ReactElement) {
  installBackend();
  return (await renderWithProviders(ui)).container;
}

function Layers() {
  const [drawer, setDrawer] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <header>
        <button type="button" onClick={() => setDrawer(true)}>Open</button>
      </header>
      <Drawer open={drawer} title="Details" onClose={() => setDrawer(false)}>
        <button type="button" onClick={() => setConfirm(true)}>Remove</button>
        <button type="button">Last</button>
      </Drawer>
      {confirm ? (
        <ConfirmDialog
          title="Delete Sample Cafe?"
          description="It is removed from the ledger."
          variant="danger"
          confirmLabel="Delete"
          onConfirm={() => setConfirm(false)}
          onCancel={() => setConfirm(false)}
        />
      ) : null}
    </>
  );
}

describe('dialogs', () => {
  it('moves focus in, traps Tab, inerts the page and returns focus', async () => {
    const c = await render(<Layers />);
    const opener = findButton(c, 'Open')!;
    opener.focus();
    await clickButton(c, 'Open');

    const dialog = c.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('Details');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(c.querySelector('header')!.hasAttribute('inert')).toBe(true);
    expect(c.querySelector('header')!.getAttribute('aria-hidden')).toBe('true');

    findButton(c, 'Last')!.focus();
    await key('Tab');
    expect(active()).toBe('Close');
    await key('Tab', { shiftKey: true });
    expect(active()).toBe('Last');

    await key('Escape');
    expect(c.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(c.querySelector('header')!.hasAttribute('inert')).toBe(false);
    expect(c.querySelector('header')!.hasAttribute('aria-hidden')).toBe(false);
  });

  it('Escape closes only the topmost layer, and focus goes back one layer at a time', async () => {
    const c = await render(<Layers />);
    findButton(c, 'Open')!.focus();
    await clickButton(c, 'Open');
    findButton(c, 'Remove')!.focus();
    await clickButton(c, 'Remove');

    expect(c.querySelectorAll('[role="dialog"]')).toHaveLength(2);
    expect(active()).toBe('Cancel'); // the safe choice
    const ids = Array.from(c.querySelectorAll('[role="dialog"]')).map((d) => d.getAttribute('aria-labelledby'));
    expect(new Set(ids).size).toBe(2);

    await key('Escape');
    expect(c.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(active()).toBe('Remove');
    await key('Escape');
    expect(c.querySelector('[role="dialog"]')).toBeNull();
    expect(active()).toBe('Open');
  });

  it('a pending confirm is busy and ignores further clicks', async () => {
    const onConfirm = vi.fn();
    const c = await render(
      <ConfirmDialog title="Mark paid?" description="Moves the due date." pending onConfirm={onConfirm} onCancel={vi.fn()} />,
    );
    const confirm = findButton(c, 'Confirm')!;
    expect(confirm.getAttribute('aria-busy')).toBe('true');
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    expect(confirm.className).toContain('btn-primary');
    await clickButton(c, 'Confirm');
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('ActionMenu', () => {
  const edit = vi.fn();
  const items = [
    { id: 'edit', label: 'Edit', onSelect: edit },
    { id: 'inspect', label: 'Inspect', onSelect: vi.fn() },
    { id: 'delete', label: 'Delete', tone: 'danger' as const, onSelect: vi.fn() },
  ];

  it('is a disclosure with arrow, Home, End and Escape keys', async () => {
    const c = await render(<ActionMenu label="Actions for Sample Cafe" items={items} />);
    const trigger = c.querySelector<HTMLButtonElement>('button[aria-label="Actions for Sample Cafe"]')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    await act(async () => trigger.click());
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(c.querySelector('[role="menu"]')).toBeNull();
    expect(active()).toBe('Edit');
    await key('ArrowDown');
    expect(active()).toBe('Inspect');
    await key('End');
    expect(active()).toBe('Delete');
    await key('ArrowDown');
    expect(active()).toBe('Edit');
    await key('ArrowUp');
    expect(active()).toBe('Delete');
    await key('Home');
    expect(active()).toBe('Edit');
    await key('Escape');
    expect(findButton(c, 'Edit')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await act(async () => trigger.click());
    await clickButton(c, 'Edit');
    expect(edit).toHaveBeenCalledTimes(1);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('is a modal sheet on a phone', async () => {
    vi.stubGlobal('matchMedia', undefined);
    window.matchMedia = ((query: string) => ({
      matches: query.includes('max-width'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      const c = await render(<ActionMenu label="Row actions" items={items} />);
      const trigger = c.querySelector<HTMLButtonElement>('button[aria-label="Row actions"]')!;
      trigger.focus();
      await act(async () => trigger.click());
      expect(c.querySelector('[role="dialog"][aria-modal="true"]')).not.toBeNull();
      expect(active()).toBe('Edit');
      await key('Escape');
      expect(c.querySelector('[role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    } finally {
      delete (window as { matchMedia?: unknown }).matchMedia;
    }
  });
});

function Toaster() {
  const { toast, show } = useToast();
  return (
    <>
      <button type="button" onClick={() => show('Saved.')}>ok</button>
      <button type="button" onClick={() => show('Failed.', 'error')}>bad</button>
      <output>{toast ? `local:${toast.message}` : 'none'}</output>
    </>
  );
}

describe('toasts', () => {
  it('useToast stays local when no ToastRegion is mounted', async () => {
    const c = await render(<Toaster />);
    await clickButton(c, 'ok');
    expect(c.querySelector('output')!.textContent).toBe('local:Saved.');
  });

  it('with a region: persistent live regions, errors assertive, at most three, Escape dismisses', async () => {
    const c = await render(
      <ToastRegion>
        <Toaster />
      </ToastRegion>,
    );
    const polite = c.querySelector('[aria-live="polite"]')!;
    const assertive = c.querySelector('.toast-region [role="alert"]')!;
    expect(polite.textContent).toBe('');
    await clickButton(c, 'ok');
    await clickButton(c, 'bad');
    expect(c.querySelector('output')!.textContent).toBe('none');
    expect(polite.textContent).toContain('Saved.');
    expect(assertive.textContent).toContain('Failed.');
    await clickButton(c, 'ok');
    await clickButton(c, 'ok');
    expect(c.querySelectorAll('.toast')).toHaveLength(3);
    const dismiss = assertive.querySelector<HTMLButtonElement>('button[aria-label="Dismiss notification"]')!;
    dismiss.focus();
    await key('Escape');
    expect(assertive.textContent).toBe('');
  });

  it('auto-dismisses after six seconds and pauses while focused', async () => {
    const c = await render(
      <ToastRegion>
        <Toaster />
      </ToastRegion>,
    );
    await sleep(0);
    vi.useFakeTimers();
    const advance = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
    await act(async () => findButton(c, 'ok')!.click());
    await advance(5000);
    const dismiss = c.querySelector<HTMLButtonElement>('button[aria-label="Dismiss notification"]')!;
    await act(async () => dismiss.focus());
    await advance(10_000);
    expect(c.querySelector('.toast')).not.toBeNull();
    await act(async () => dismiss.blur());
    await advance(900);
    expect(c.querySelector('.toast')).not.toBeNull();
    await advance(200);
    expect(c.querySelector('.toast')).toBeNull();
  });
});
