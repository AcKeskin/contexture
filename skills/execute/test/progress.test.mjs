// node --test skills/execute/test/progress.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { advance, stepNumbers } from '../progress.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'progress.mjs');
const PLAN = '# Plan\r\n\r\n## Step 1: a\r\n- Files: x\r\n\r\n## Step 2: b\r\n\r\n## Step 3: c\r\n\r\n## Notes\r\n';

function planDir(t, text = PLAN) {
  const dir = mkdtempSync(join(tmpdir(), 'progress-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'v2.md'), text);
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, join(dir, 'v2.md'), ...args], { encoding: 'utf8' });
  const read = () => JSON.parse(readFileSync(join(dir, 'v2.progress.json'), 'utf8'));
  return { dir, run, read };
}

test('step numbers come from the headings, not from other text', () => {
  assert.deepEqual(stepNumbers(PLAN), [1, 2, 3]);
  assert.deepEqual(stepNumbers('See Step 4.\n### Step 5: no\n## Steps\n'), []);
});

test('a whole run: start, each step, the end', (t) => {
  const { dir, run, read } = planDir(t);
  assert.equal(run('start').status, 0);
  assert.deepEqual({ ...read(), updatedAt: '' }, { plan: 'v2.md', total: 3, next: 1, updatedAt: '', steps: [] });
  run('done', '1');
  assert.equal(read().next, 2);
  run('unsure', '2');
  const last = run('done', '3');
  assert.match(last.stdout, /step 3 done, no steps left/);
  assert.equal(read().next, null);
  assert.deepEqual(read().steps.map((s) => [s.step, s.state]), [[1, 'done'], [2, 'unsure'], [3, 'done']]);
  assert.ok(read().steps.every((s) => !Number.isNaN(Date.parse(s.at))));
  assert.deepEqual(readdirSync(dir).sort(), ['v2.md', 'v2.progress.json'], 'no temp file left');
});

test('a stop keeps the step to go on from, and going on keeps what was done', (t) => {
  const { run, read } = planDir(t);
  run('start');
  run('done', '1');
  run('stopped', '2', 'tests fail twice');
  assert.equal(read().next, 2);
  assert.equal(read().steps[1].why, 'tests fail twice');
  run('start', '--from', '2');
  assert.deepEqual(read().steps.map((s) => s.step), [1], 'the stop is gone, step 1 stays');
  assert.equal(read().next, 2);
});

test('a fresh start drops the last run', (t) => {
  const { run, read } = planDir(t);
  for (const n of ['1', '2', '3']) run('done', n);
  run('start');
  assert.deepEqual(read().steps, []);
  assert.equal(read().next, 1);
});

test('next follows the headings when numbers have a gap', () => {
  const r = advance({ prior: null, plan: 'v1.md', numbers: [1, 3], command: 'done', step: 1, now: 'T' });
  assert.equal(r.next, 3);
  assert.equal(r.total, 2);
});

test('an unreadable file is replaced, and says so', (t) => {
  const { dir, run, read } = planDir(t);
  for (const bad of ['{"steps": [', 'null', '{}']) {
    writeFileSync(join(dir, 'v2.progress.json'), bad);
    const r = run('done', '1');
    assert.equal(r.status, 0, bad);
    assert.match(r.stderr, /not readable/);
    assert.equal(read().next, 2);
  }
});

test('bad input writes nothing', (t) => {
  const { dir, run } = planDir(t);
  for (const args of [[], ['done'], ['done', 'x'], ['done', '1', '2'], ['stopped', '1'], ['start', '--from'], ['start', '2'], ['finish', '1']]) {
    assert.equal(run(...args).status, 2, args.join(' '));
  }
  assert.equal(run('done', '9').status, 1);
  assert.equal(spawnSync(process.execPath, [SCRIPT, join(dir, 'none.md'), 'start']).status, 1);
  assert.equal(existsSync(join(dir, 'v2.progress.json')), false);
});
