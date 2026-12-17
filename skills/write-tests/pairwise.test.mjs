// node --test skills/write-tests/pairwise.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pairwise, table } from './pairwise.mjs';

const SCRIPT = fileURLToPath(new URL('./pairwise.mjs', import.meta.url));

// Every allowed pair of values shows up in some row.
function uncovered(params, rows, allowed = () => true) {
  const names = Object.keys(params);
  const out = [];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      for (const a of params[names[i]]) {
        for (const b of params[names[j]]) {
          if (!allowed(names[i], a, names[j], b)) continue;
          if (!rows.some((r) => r[names[i]] === a && r[names[j]] === b)) out.push(`${names[i]}=${a},${names[j]}=${b}`);
        }
      }
    }
  }
  return out;
}

test('3 booleans: 4 rows instead of 8', () => {
  const params = { a: [true, false], b: [true, false], c: [true, false] };
  const r = pairwise(params);
  assert.equal(r.full, 8);
  assert.equal(r.pairs, 12);
  assert.ok(r.rows.length <= 5, String(r.rows.length));
  assert.deepEqual(uncovered(params, r.rows), []);
});

test('4 params x 3 values: all pairs in far fewer than 81 rows', () => {
  const params = { os: ['win', 'mac', 'linux'], browser: ['chrome', 'firefox', 'safari'], role: ['admin', 'user', 'guest'], lang: ['en', 'de', 'tr'] };
  const r = pairwise(params);
  assert.equal(r.full, 81);
  assert.ok(r.rows.length <= 13, String(r.rows.length));
  assert.deepEqual(uncovered(params, r.rows), []);
});

test('mixed sizes cover all pairs', () => {
  const params = { a: [1, 2, 3, 4, 5], b: ['x', 'y'], c: [null, 0], d: ['p', 'q', 'r'] };
  const r = pairwise(params);
  assert.ok(r.rows.length >= 15 && r.rows.length <= 20, String(r.rows.length));
  assert.deepEqual(uncovered(params, r.rows), []);
});

test('exclude: forbidden pair never appears, other pairs still covered', () => {
  const params = { role: ['admin', 'guest'], mfa: [true, false], remember: [true, false] };
  const r = pairwise(params, [{ role: 'guest', mfa: true }]);
  assert.ok(!r.rows.some((x) => x.role === 'guest' && x.mfa === true));
  assert.deepEqual(uncovered(params, r.rows, (n1, a, n2, b) => !(n1 === 'role' && a === 'guest' && n2 === 'mfa' && b === true)), []);
});

test('exclude with three keys', () => {
  const params = { a: [0, 1], b: [0, 1], c: [0, 1] };
  const r = pairwise(params, [{ a: 1, b: 1, c: 1 }]);
  assert.ok(!r.rows.some((x) => x.a === 1 && x.b === 1 && x.c === 1));
  assert.deepEqual(uncovered(params, r.rows), []);
});

test('deterministic', () => {
  const params = { x: [1, 2, 3], y: [1, 2, 3], z: [1, 2] };
  assert.deepEqual(pairwise(params).rows, pairwise(params).rows);
});

test('bad models throw', () => {
  assert.throws(() => pairwise({ a: [1] }), /at least 2/);
  assert.throws(() => pairwise({ a: [1], b: [] }), /non-empty/);
});

test('table escapes pipes', () => {
  assert.match(table([{ a: 'x|y', b: 1 }]), /x\\\|y/);
});

test('CLI: table, --json, errors', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pairwise-'));
  const model = join(dir, 'm.json');
  writeFileSync(model, JSON.stringify({ params: { a: [1, 2], b: [1, 2], c: [1, 2] } }));
  const out = execFileSync(process.execPath, [SCRIPT, model], { encoding: 'utf8' });
  assert.match(out, /^\| # \| a \| b \| c \|/);
  assert.match(out, /rows cover all 12 value pairs \(all combinations: 8\)/);
  const j = JSON.parse(execFileSync(process.execPath, [SCRIPT, model, '--json'], { encoding: 'utf8' }));
  assert.equal(j.ok, true);
  assert.equal(j.data.pairs, 12);
  writeFileSync(model, JSON.stringify({ params: { a: [1] } }));
  let e;
  try { execFileSync(process.execPath, [SCRIPT, model, '--json'], { encoding: 'utf8' }); } catch (x) { e = x; }
  assert.equal(e.status, 2);
  assert.equal(JSON.parse(e.stdout).error.code, 'model');
});

test('a greedy pick that blocks a later parameter still covers the pair; impossible pairs are listed', () => {
  const params = { a: [1, 2], b: ['x', 'y'], c: ['p', 'q'], d: ['m', 'n'] };
  const r = pairwise(params, [{ c: 'p', d: 'm' }, { c: 'p', d: 'n' }]);
  assert.deepEqual(uncovered(params, r.rows, (n1, v1, n2, v2) => !(n2 === 'c' && v2 === 'p') && !(n1 === 'c' && v1 === 'p')), []);
  assert.deepEqual(r.missed, [{ a: 1, c: 'p' }, { a: 2, c: 'p' }, { b: 'x', c: 'p' }, { b: 'y', c: 'p' }]);
});
