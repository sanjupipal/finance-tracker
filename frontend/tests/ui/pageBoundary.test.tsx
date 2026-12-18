// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageBoundary } from '../../src/components/layout/PageBoundary';
import { cleanup, findButton, installBackend, renderWithProviders, textOf } from '../security/helpers';

afterEach(cleanup);

function Broken(): never {
  throw new Error('chunk failed');
}

describe('PageBoundary', () => {
  it('shows a reload offer instead of the error text when a page fails', async () => {
    installBackend({ me: 'USER' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = await renderWithProviders(
      <PageBoundary resetKey="/">
        <Broken />
      </PageBoundary>,
    );
    expect(textOf(container, 'Unable to load this page.')).not.toBeNull();
    expect(findButton(container, 'Reload page')).not.toBeNull();
    expect(container.textContent).not.toContain('chunk failed');
  });
});
