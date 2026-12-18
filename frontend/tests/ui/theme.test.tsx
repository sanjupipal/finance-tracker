// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOOK_CACHE_KEY, useTheme } from '../../src/context/UserPreferencesContext';
import {
  USER_PREFERENCES,
  cleanup,
  clickButton,
  hasText,
  installBackend,
  jsonResponse,
  renderWithProviders,
  settle,
  waitFor,
} from '../security/helpers';

const initScript = readFileSync(resolve(process.cwd(), 'public/theme-init.js'), 'utf8');
/** Runs the pre-paint script the way the browser would, before React. */
const prePaint = () => new Function(initScript)();
const root = () => document.documentElement;
const cached = () => JSON.parse(window.localStorage.getItem(LOOK_CACHE_KEY) ?? 'null');
const look = (owner: string, theme: string) =>
  window.localStorage.setItem(LOOK_CACHE_KEY, JSON.stringify({ owner, theme, density: 'comfortable', motion: 'normal', contrast: 'normal' }));
const clean = () => {
  window.localStorage.clear();
  ['data-theme', 'data-density', 'data-motion', 'data-contrast'].forEach((a) => root().removeAttribute(a));
};

beforeEach(clean);
afterEach(async () => {
  await cleanup();
  clean();
});

function Probe() {
  const { theme, preference, toggleTheme } = useTheme();
  return (
    <>
      <output>{`${preference}/${theme}`}</output>
      <button type="button" onClick={toggleTheme}>toggle</button>
    </>
  );
}
const output = (c: HTMLElement) => c.querySelector('output')!.textContent;

describe('pre-paint script', () => {
  it('sets nothing without a cache, so the light default applies, and drops the old toggle key', () => {
    window.localStorage.setItem('finance-tracker-theme', 'dark');
    prePaint();
    expect(root().getAttribute('data-theme')).toBeNull();
    expect(window.localStorage.getItem('finance-tracker-theme')).toBeNull();
  });

  it('applies the cached look and ignores a corrupt one', () => {
    window.localStorage.setItem(LOOK_CACHE_KEY, JSON.stringify({ theme: 'dark', density: 'compact', motion: 'reduced', contrast: 'high' }));
    prePaint();
    expect(['data-theme', 'data-density', 'data-motion', 'data-contrast'].map((a) => root().getAttribute(a))).toEqual(['dark', 'compact', 'reduced', 'high']);
    clean();
    window.localStorage.setItem(LOOK_CACHE_KEY, '{not json');
    expect(prePaint).not.toThrow();
    expect(root().getAttribute('data-theme')).toBeNull();
  });
});

describe('one theme owner', () => {
  it('keeps the painted theme while the session loads, then applies the server preference', async () => {
    look('u-user', 'dark');
    prePaint();
    const backend = installBackend({ me: 'PENDING' });
    await renderWithProviders(<Probe />);
    await settle(backend);
    expect(root().getAttribute('data-theme')).toBe('dark');
    expect(cached()).not.toBeNull();
  });

  it('wipes the look and the cache when there is no session', async () => {
    look('u-user', 'dark');
    prePaint();
    installBackend({ me: null });
    const { container } = await renderWithProviders(<Probe />);
    await waitFor(() => root().getAttribute('data-theme') === null, 'reset');
    expect(cached()).toBeNull();
    expect(output(container)).toBe('light/light');
  });

  it("discards another user's cached look before this user's preferences arrive", async () => {
    look('someone-else', 'dark');
    prePaint();
    const backend = installBackend({ routes: { 'GET /api/v1/me/preferences': () => new Promise(() => undefined) } });
    await renderWithProviders(<Probe />);
    await waitFor(() => backend.find('/api/v1/me/preferences').length === 1, 'preferences requested');
    expect(root().getAttribute('data-theme')).toBeNull();
    expect(cached()).toBeNull();
  });

  it('toggle PATCHes the preference and updates document and cache on success', async () => {
    const backend = installBackend({
      fixtures: { '/api/v1/me/preferences': { ...USER_PREFERENCES, theme: 'light' } },
      routes: { 'PATCH /api/v1/me/preferences': () => ({ ...USER_PREFERENCES, theme: 'dark' }) },
    });
    const { container } = await renderWithProviders(<Probe />);
    await waitFor(() => cached()?.theme === 'light', 'loaded');
    expect(cached().owner).toBe('u-user');
    await clickButton(container, 'toggle');
    await waitFor(() => root().getAttribute('data-theme') === 'dark', 'dark');
    expect(JSON.parse(backend.find('/api/v1/me/preferences', 'PATCH')[0].body!)).toEqual({ theme: 'dark' });
    expect(cached().theme).toBe('dark');
    expect(output(container)).toBe('dark/dark');
  });

  it('a failed save changes nothing', async () => {
    const backend = installBackend({
      fixtures: { '/api/v1/me/preferences': { ...USER_PREFERENCES, theme: 'light' } },
      routes: { 'PATCH /api/v1/me/preferences': () => jsonResponse(500, { message: 'boom' }, '/api/v1/me/preferences') },
    });
    const { container } = await renderWithProviders(<Probe />);
    await waitFor(() => cached()?.theme === 'light', 'loaded');
    await clickButton(container, 'toggle');
    await settle(backend);
    expect(root().getAttribute('data-theme')).toBe('light');
    expect(cached().theme).toBe('light');
    expect(hasText(container, 'light/light')).toBe(true);
  });
});
