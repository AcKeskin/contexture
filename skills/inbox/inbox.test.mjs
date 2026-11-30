// node --test skills/inbox/inbox.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { itemLine, parseItems, resolveText } from './inbox.mjs';

const SCRIPT = fileURLToPath(new URL('./inbox.mjs', import.meta.url));
const D = new Date(2026, 10, 30, 9, 5);

test('itemLine: one line, stamped, sender kept apart from the text', () => {
  assert.equal(itemLine('run\n  the scan', 'cron', D), '- [ ] 2026-11-30 09:05 · cron · run the scan');
  assert.equal(itemLine('x', 'a · b', D), '- [ ] 2026-11-30 09:05 · a - b · x');
  assert.throws(() => itemLine('   ', 'me', D), /request is empty/);
  assert.throws(() => itemLine('x'.repeat(501), 'me', D), /longer than 500/);
});

test('parseItems numbers item lines only, CRLF included', () => {
  const items = parseItems('# Inbox\r\n\r\n- [ ] a\r\n- [x] b → done\r\nnote\r\n- [ ] c\r\n');
  assert.deepEqual(items.map((i) => [i.n, i.done, i.body]), [[1, false, 'a'], [2, true, 'b → done'], [3, false, 'c']]);
});

test('resolveText: in place, refuses done items, wrong rows and missing ones', () => {
  const text = '# Inbox\r\n- [ ] eval Acme\r\n- [x] old → done\r\n- [ ] draft follow-up\r\n';
  assert.equal(resolveText(text, 3, 'sent', 'follow-up'), '# Inbox\r\n- [ ] eval Acme\r\n- [x] old → done\r\n- [x] draft follow-up → sent\r\n');
  assert.throws(() => resolveText(text, 2, 'again'), /#2 is already resolved/);
  assert.throws(() => resolveText(text, 1, 'x', 'follow-up'), /#1 does not contain "follow-up"/);
  assert.throws(() => resolveText(text, 9, 'x'), /no item #9 \(3 items\)/);
});

test('CLI: add, list, resolve with stable numbers', () => {
  const dir = mkdtempSync(join(tmpdir(), 'inbox-'));
  try {
    const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { cwd: dir, env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' });
    assert.match(run('list').stdout, /inbox is empty/);
    assert.match(run('add', 'evaluate the new repo').stdout, /^#1 added/);
    assert.match(run('add', 'run /docs-drift', '--from', 'cron').stdout, /^#2 added/);
    assert.match(run('add', 'third').stdout, /^#3 added/);
    assert.equal(run('resolve', '2', '--result', 'clean', '--expect', 'docs-drift').status, 0);
    const open = run('list').stdout;
    assert.match(open, /^#1 \[ \] .* · me · evaluate the new repo$/m);
    assert.match(open, /^#3 \[ \] /m);
    assert.doesNotMatch(open, /#2/);
    assert.match(run('list', '--all').stdout, /^#2 \[x\] .* · cron · run \/docs-drift → clean$/m);
    const again = run('resolve', '2', '--result', 'x');
    assert.equal(again.status, 1);
    assert.match(again.stderr, /already resolved/);
    assert.equal(run('resolve', '1').status, 1, '--result required');
    assert.match(readFileSync(join(dir, '.claude', 'inbox.md'), 'utf8'), /^# Inbox\n/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI: appends after a hand edit with no final newline', () => {
  const dir = mkdtempSync(join(tmpdir(), 'inbox-'));
  try {
    const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { cwd: dir, env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' });
    run('add', 'one');
    const f = join(dir, '.claude', 'inbox.md');
    writeFileSync(f, readFileSync(f, 'utf8') + '- [ ] typed by hand');
    run('add', 'two');
    assert.deepEqual(parseItems(readFileSync(f, 'utf8')).map((i) => i.body.split(' · ').pop()), ['one', 'typed by hand', 'two']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI: add and resolve wait for the lock, so neither overwrites the other', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'inbox-'));
  try {
    const env = { ...process.env, CLAUDE_PROJECT_DIR: dir };
    const go = (...a) => new Promise((done) => spawn(process.execPath, [SCRIPT, ...a], { env, stdio: 'ignore' }).on('exit', done));
    const file = join(dir, '.claude', 'inbox.md');
    await go('add', 'first');
    const before = readFileSync(file, 'utf8');
    writeFileSync(`${file}.lock`, '');
    const runs = Promise.all([go('resolve', '1', '--result', 'done'), go('add', 'second'), go('add', 'third')]);
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(readFileSync(file, 'utf8'), before, 'nothing written while the lock is held');
    rmSync(`${file}.lock`);
    assert.deepEqual(await runs, [0, 0, 0]);
    const text = readFileSync(file, 'utf8');
    assert.equal(text.match(/^# Inbox$/gm).length, 1);
    assert.deepEqual(parseItems(text).map((it) => it.done), [true, false, false]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI: a stale lock from a crashed run is taken over', () => {
  const dir = mkdtempSync(join(tmpdir(), 'inbox-'));
  try {
    mkdirSync(join(dir, '.claude'));
    const lock = join(dir, '.claude', 'inbox.md.lock');
    writeFileSync(lock, '');
    utimesSync(lock, 1, 1);
    const r = spawnSync(process.execPath, [SCRIPT, 'add', 'x'], { env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(parseItems(readFileSync(join(dir, '.claude', 'inbox.md'), 'utf8')).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
