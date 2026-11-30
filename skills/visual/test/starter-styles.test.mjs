// Tests for starter-styles.json and starter-styles.mjs. Run: node --test skills/visual/test/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STYLES, render, list } from '../starter-styles.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TELLS = JSON.parse(readFileSync(join(HERE, '..', 'contract-defaults.json'), 'utf8')).tells.map((t) => t.id);
// Families checked on fonts.googleapis.com/css2 on 2026-11-30. Add a family here only after checking it there.
const GOOGLE_FONTS = ['Archivo', 'Archivo Narrow', 'DM Mono', 'Fraunces', 'IBM Plex Mono', 'IBM Plex Sans', 'JetBrains Mono', 'Literata',
  'Manrope', 'Public Sans', 'Source Code Pro', 'Source Sans 3', 'Source Serif 4', 'Space Mono', 'Work Sans'];

test('styles hold no colors: the palette comes from the project or a seed', () => {
  const raw = readFileSync(join(HERE, '..', 'starter-styles.json'), 'utf8');
  assert.doesNotMatch(raw, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(|oklch\(/i);
  for (const s of STYLES) assert.ok(!('light' in s) && !('dark' in s), s.id);
});

test('every font a style names is a Google Fonts family', () => {
  for (const s of STYLES) {
    const named = [s.type.display, s.type.body, s.type.mono, ...[...s.type.scale.matchAll(/\bin ([A-Z][A-Za-z]*(?: [A-Z0-9][A-Za-z0-9]*)*)/g)].map((m) => m[1])];
    for (const f of named) assert.ok(GOOGLE_FONTS.includes(f), `${s.id}: ${f}`);
  }
});

test('styles cover every mode, avoid reflex fonts, and name real tells', () => {
  assert.deepEqual([...new Set(STYLES.map((s) => s.mode))].sort(), ['Experience', 'Operate', 'Persuade', 'Read']);
  assert.ok(STYLES.some((s) => s.polarity.startsWith('dark')) && STYLES.some((s) => s.polarity.startsWith('light')));
  for (const s of STYLES) {
    for (const f of [s.type.display, s.type.body]) assert.ok(!/^(Inter|Roboto|Geist|Space Grotesk)$/.test(f), `${s.id} uses ${f}`);
    for (const id of s.avoid) assert.ok(TELLS.includes(id), `${s.id} avoid: ${id} is a tell`);
  }
  assert.equal(new Set(STYLES.map((s) => s.id)).size, STYLES.length);
});

test('render writes the user\'s feeling and reason, rejected options as don\'ts, and no colors', () => {
  const md = render('console', { feeling: 'calm under load', why: 'they live in it all day', rejected: 'gallery (too showy)', date: '2026-11-30' });
  assert.match(md, /^## Direction\n/, 'no whole-file heading when appending');
  assert.match(md, /- Feeling: calm under load\n/);
  assert.match(md, /Mode: Operate/);
  assert.match(md, /2026-11-30: started from the "console" starter style for "calm under load"; they live in it all day\./);
  assert.match(md, /- Don'ts: gallery \(too showy\)\n/);
  assert.doesNotMatch(md, /#[0-9a-f]{6}|```/);
  assert.doesNotMatch(render('console', { feeling: 'f', why: 'w' }), /Don'ts/);
  assert.throws(() => render('console', { feeling: 'f' }), /--feeling and --why are required/);
  assert.throws(() => render('console', { why: 'w' }), /--feeling and --why are required/);
  assert.throws(() => render('nope', { feeling: 'f', why: 'w' }), /unknown style/);
  assert.equal(list().split('\n').length, STYLES.length * 2);
});
