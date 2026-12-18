// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`  ${selector} {`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const light = block(':root');
const dark = { ...light, ...block(':root[data-theme="dark"]') };

type Rgb = [number, number, number];
function parse(value: string, under?: Rgb): Rgb {
  if (value.startsWith('#')) return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as Rgb;
  const [r, g, b, a] = value.match(/[\d.]+/g)!.map(Number);
  return [r, g, b].map((c, i) => c * a + under![i] * (1 - a)) as Rgb;
}
function luminance([r, g, b]: Rgb): number {
  const [x, y, z] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}
function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = ['--ink', '--ink-2', '--muted', '--brass-text', '--positive', '--negative', '--warning', '--info'];
const GRAPHIC = ['--field-border', '--brass', '--focus', '--chart-other', ...[1, 2, 3, 4, 5, 6].map((n) => `--chart-${n}`)];

describe.each([
  ['light', light],
  ['dark', dark],
])('token contrast (%s)', (_name, theme) => {
  const colour = (token: string, under?: Rgb) => parse(theme[token], under);
  const surface = colour('--surface');

  it.each(TEXT)('%s is at least 4.5:1 on every neutral surface', (token) => {
    for (const background of ['--surface', '--surface-sunken', '--bg', '--surface-subtle']) {
      // The specification states 5.18 for muted on subtle and holds the rest to the text minimum.
      expect(ratio(colour(token), colour(background)), `${token} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each([
    ['--on-primary', '--primary'],
    ['--on-primary', '--primary-hover'],
    ['--on-danger', '--danger'],
  ])('%s on %s is at least 4.5:1', (text, fill) => {
    expect(ratio(colour(text), colour(fill))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['--positive', '--negative', '--warning'])('%s is at least 4.5:1 on its soft pill', (token) => {
    expect(ratio(colour(token), colour(`${token}-soft`, surface))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colour('--ink'), colour(`${token}-soft`, surface))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(GRAPHIC)('%s is at least 3:1 on the card surface', (token) => {
    expect(ratio(colour(token), surface)).toBeGreaterThanOrEqual(3);
  });
});
