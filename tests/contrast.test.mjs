import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { contrast } from '../src/lib/color.ts';

const css = await readFile(new URL('../src/styles/global.css', import.meta.url), 'utf8');
const tokens = Object.fromEntries(
  [...css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]),
);

// [foreground, background, minimum ratio, usage]
const pairs = [
  ['charcoal', 'ivory', 4.5, 'body text'],
  ['charcoal', 'white', 4.5, 'body text on white'],
  ['charcoal', 'stone', 4.5, 'body text on stone panels'],
  ['graphite', 'ivory', 4.5, 'secondary text'],
  ['graphite', 'stone', 4.5, 'secondary text on stone panels'],
  ['forest', 'ivory', 4.5, 'links and buttons'],
  ['forest', 'stone', 4.5, 'links on stone panels'],
  ['sage-ink', 'ivory', 4.5, 'small sage text'],
  ['brass-ink', 'ivory', 4.5, 'small brass text'],
  ['ivory', 'forest', 4.5, 'text on forest'],
  ['ivory', 'forest-deep', 4.5, 'text on footer'],
  ['stone', 'forest', 4.5, 'secondary text on forest'],
  ['white', 'forest-soft', 4.5, 'hover button text'],
  ['error', 'ivory', 4.5, 'form errors'],
  ['error', 'white', 4.5, 'form errors on inputs'],
  ['brass', 'forest-deep', 4.5, 'footer headings'],
  ['stone', 'forest-deep', 4.5, 'footer text'],
  ['brass', 'forest', 3, 'large text and accents on forest'],
  ['sage', 'ivory', 3, 'large headings / UI accents'],
  ['graphite', 'white', 3, 'input borders'],
];

for (const [fg, bg, min, usage] of pairs) {
  test(`${fg} on ${bg} ≥ ${min}:1 (${usage})`, () => {
    assert.ok(tokens[fg], `missing token --color-${fg}`);
    assert.ok(tokens[bg], `missing token --color-${bg}`);
    const ratio = contrast(tokens[fg], tokens[bg]);
    assert.ok(ratio >= min, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
  });
}

test('brass is not legible as body text on ivory (documents the rule)', () => {
  assert.ok(contrast(tokens.brass, tokens.ivory) < 3);
});
