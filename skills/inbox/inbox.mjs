#!/usr/bin/env node
// Request inbox: a queue any tool can append to while no session is running.
// The next session start lists the open items (hooks/inbox-nudge.js).
//
//   node inbox.mjs add "<request>" [--from <label>]
//   node inbox.mjs list [--all]
//   node inbox.mjs resolve <n> --result "<what happened>" [--expect "<text in the item>"]
//
// File: <project>/.claude/inbox.md, one checklist line per item:
//   - [ ] 2026-11-30 10:12 · cron · run /docs-drift before the release
//   - [x] 2026-11-30 10:15 · me · try the new map page → done, looks fine
// Item numbers are positions among item lines. add only appends and resolve
// edits a line in place, so a number keeps its meaning once printed.
// add and resolve hold <file>.lock, so an add is not lost to a resolve's rename.
// Project: CLAUDE_PROJECT_DIR, else the git top level, else the current folder.
// Exit codes: 0 done, 1 bad input or a refused resolve.

import { execFileSync } from 'node:child_process';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_TEXT = 500;
const LOCK_WAIT_MS = 5000;
const LOCK_STALE_MS = 10000;
const ITEM = /^- \[( |x)\] (.*)$/;
const HEADER = '# Inbox\n\nRequests queued outside a session. Add with `inbox.mjs add "<request>"`; the next session lists the open ones.\n\n';

class InputError extends Error {}

export function parseItems(text) {
  const items = [];
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(ITEM);
    if (m) items.push({ n: items.length + 1, done: m[1] === 'x', body: m[2] });
  }
  return items;
}

function oneLine(value, name) {
  const v = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!v) throw new InputError(`${name} is empty`);
  if (v.length > MAX_TEXT) throw new InputError(`${name} is longer than ${MAX_TEXT} characters`);
  return v;
}

export function stamp(date) {
  const p = (x) => String(x).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

export function itemLine(text, from, date) {
  return `- [ ] ${stamp(date)} · ${oneLine(from, 'from').replace(/·/g, '-')} · ${oneLine(text, 'request')}`;
}

/** Pure: the file text with item n resolved, or an InputError. */
export function resolveText(text, n, result, expect) {
  const lines = String(text).split('\n');
  let seen = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].replace(/\r$/, '').match(ITEM);
    if (!m || ++seen !== n) continue;
    if (m[1] === 'x') throw new InputError(`#${n} is already resolved: ${m[2]}`);
    if (expect && !m[2].toLowerCase().includes(String(expect).toLowerCase())) {
      throw new InputError(`#${n} does not contain "${expect}": ${m[2]}`);
    }
    const eol = lines[i].endsWith('\r') ? '\r' : '';
    lines[i] = `- [x] ${m[2]} → ${oneLine(result, 'result')}${eol}`;
    return lines.join('\n');
  }
  throw new InputError(`no item #${n} (${seen} items)`);
}

function projectRoot() {
  if (process.env.CLAUDE_PROJECT_DIR) return process.env.CLAUDE_PROJECT_DIR;
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return process.cwd();
  }
}

function withLock(file, fn) {
  const lock = `${file}.lock`;
  const until = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try { closeSync(openSync(lock, 'wx')); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    // A lock left by a run that crashed.
    try { if (Date.now() - statSync(lock).mtimeMs > LOCK_STALE_MS) { rmSync(lock, { force: true }); continue; } } catch { continue; }
    if (Date.now() > until) throw new InputError(`${lock} is held by another run; try again`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  }
  try { return fn(); } finally { rmSync(lock, { force: true }); }
}

function flag(args, name) {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  if (args[i + 1] === undefined) throw new InputError(`${name} needs a value`);
  return args[i + 1];
}

function main(args) {
  const file = join(projectRoot(), '.claude', 'inbox.md');
  const [cmd, arg] = args;
  if (cmd === 'add') {
    const line = itemLine(arg, flag(args, '--from') ?? 'me', new Date());
    mkdirSync(dirname(file), { recursive: true });
    const n = withLock(file, () => {
      if (!existsSync(file)) writeFileSync(file, HEADER);
      const text = readFileSync(file, 'utf8');
      appendFileSync(file, (text.endsWith('\n') ? '' : '\n') + line + '\n');
      return parseItems(readFileSync(file, 'utf8')).length;
    });
    console.log(`#${n} added to ${file}`);
    return;
  }
  if (cmd === 'list') {
    const items = existsSync(file) ? parseItems(readFileSync(file, 'utf8')) : [];
    const shown = args.includes('--all') ? items : items.filter((it) => !it.done);
    if (!shown.length) { console.log(items.length ? 'no open items' : 'inbox is empty'); return; }
    for (const it of shown) console.log(`#${it.n} [${it.done ? 'x' : ' '}] ${it.body}`);
    return;
  }
  if (cmd === 'resolve') {
    const n = Number(arg);
    if (!Number.isInteger(n) || n < 1) throw new InputError('resolve needs an item number');
    if (!existsSync(file)) throw new InputError('inbox is empty');
    const result = flag(args, '--result');
    if (result === undefined) throw new InputError('resolve needs --result "<what happened>"');
    const expect = flag(args, '--expect');
    withLock(file, () => {
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, resolveText(readFileSync(file, 'utf8'), n, result, expect));
      renameSync(tmp, file);
    });
    console.log(`#${n} resolved`);
    return;
  }
  throw new InputError('usage: inbox.mjs add "<request>" [--from <label>] | list [--all] | resolve <n> --result "<text>" [--expect "<text>"]');
}

// realpath: skills are often installed as symlinks, and import.meta.url is the real path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    console.error(`inbox: ${e.message}`);
    process.exit(1);
  }
}
