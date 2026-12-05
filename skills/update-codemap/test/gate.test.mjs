import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check, findCycles, globToRegExp, initialConfig } from '../gate.mjs';

const GATE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'gate.mjs');
const map = (files) => ({ updated: '2026-12-05', files });
const f = (imports = [], extra = {}) => ({ imports, lines: 10, ...extra });

test('cycles are the groups of files that import each other, self-imports aside', () => {
  const files = { 'a.ts': f(['b.ts']), 'b.ts': f(['c.ts']), 'c.ts': f(['a.ts']), 'd.ts': f(['d.ts', 'a.ts']), 'e.ts': f(['f.ts']), 'f.ts': f(['e.ts']) };
  assert.deepEqual(findCycles(files), [['a.ts', 'b.ts', 'c.ts'], ['e.ts', 'f.ts']]);
});

test('globs match folders, file names anywhere and nested paths', () => {
  assert.ok(globToRegExp('**/vendor/**').test('lib/vendor/x.js'));
  assert.ok(globToRegExp('**/vendor/**').test('vendor/x.js'));
  assert.ok(globToRegExp('*.test.ts').test('src/a.test.ts'));
  assert.ok(globToRegExp('src/gen/').test('src/gen/a/b.ts'));
  assert.ok(!globToRegExp('src/gen/').test('src/general.ts'));
});

test('a new cycle and a file over a limit fail; accepted ones pass; stale accepts warn', () => {
  const json = map({ 'a.ts': f(['b.ts']), 'b.ts': f(['a.ts']), 'big.ts': f([], { lines: 2000 }), 'old.ts': f([], { lines: 1500 }) });
  const config = { limits: { lines: 1000 }, accept: [{ file: 'old.ts', metric: 'lines', max: 1600, reason: 'split later' }, { files: ['x.ts', 'y.ts'], reason: 'gone' }] };
  const r = check(json, config);
  assert.deepEqual(r.errors.map((e) => e.rule), ['cycles', 'lines']);
  assert.deepEqual(r.errors[1].files, ['big.ts']);
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0].message, /x\.ts, y\.ts.*remove it/);
  const accepted = check(json, { ...config, accept: [...config.accept, { files: ['b.ts', 'a.ts'], reason: 'known' }, { file: 'big.ts', metric: 'lines', reason: 'generated' }] });
  assert.equal(accepted.errors.length, 0);
});

test('an accepted file that grows past its accepted size fails again', () => {
  const r = check(map({ 'old.ts': f([], { lines: 1700 }) }), { accept: [{ file: 'old.ts', metric: 'lines', max: 1600 }] });
  assert.match(r.errors[0].message, /over its accepted 1600/);
});

test('a limit on a number the map lacks warns that it checks nothing', () => {
  const r = check(map({ 'a.ts': f() }), { limits: { churn: 500 } });
  assert.deepEqual(r.errors, []);
  assert.match(r.warnings[0].message, /churn/);
});

test('--init accepts what exists today, so only new problems fail after it', () => {
  const json = map({ 'a.ts': f(['b.ts']), 'b.ts': f(['a.ts']), 'big.ts': f([], { lines: 1200 }) });
  const config = initialConfig(json);
  assert.equal(config.accept.length, 2);
  assert.deepEqual(check(json, config), { errors: [], warnings: [] });
});

test('the CLI exits 1 on a failure and 0 once it is accepted', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-'));
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src/a.ts'), "import { b } from './b';\nexport const a = () => b;\n");
  fs.writeFileSync(path.join(root, 'src/b.ts'), "import { a } from './a';\nexport const b = () => a;\n");
  const run = (...args) => spawnSync(process.execPath, [GATE, '--root', root, ...args], { encoding: 'utf8' });
  const fail = run();
  assert.equal(fail.status, 1, fail.stdout + fail.stderr);
  assert.match(fail.stdout, /FAIL import cycle: src\/a\.ts → src\/b\.ts → src\/a\.ts/);
  assert.equal(run('--no-refresh', '--init').status, 0);
  const pass = run('--no-refresh');
  assert.equal(pass.status, 0, pass.stdout);
});
