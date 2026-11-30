#!/usr/bin/env node
// Runs a step's check command so its exit code means what it says. Under bash with pipefail,
// so `npm test | tail -20` fails when the tests fail. Refuses to call a pass "proof" when the
// command hides failure itself: `|| true`, `|| exit 0`, `|| echo`, or a no-op after `;`.
// Idea from itsthecsguy/ratchet (MIT), which marks such test runs as "masked".
//
// It also reads how many tests ran (node:test/TAP, jest, vitest, pytest, mocha, cargo, go -v,
// dotnet) and shows the count next to the last run of the same command. That line is information
// only: fewer tests can be right (a test removed on purpose), so it never changes the exit code.
// Idea from EL4CTEO/shrink-anything (MIT), which keeps a cut only if as many tests still ran.
//
// Usage: node check-run.mjs [--cwd <dir>] -- <command>
// Exit: the command's own exit code; 3 when it passed but a mask means the pass proves nothing.

import { spawnSync } from 'node:child_process';
import { realpathSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const TAIL_LINES = 40;
export const NOT_PROOF = 3;

/** Splits a shell command at top-level `;`, `&&`, `||`, `|`, keeping quotes and $( ) intact. */
export function segments(command) {
  const out = [];
  let cur = '';
  let quote = null;
  let depth = 0;
  for (let i = 0; i < command.length; i += 1) {
    const c = command[i];
    const two = command.slice(i, i + 2);
    if (quote) {
      cur += c;
      if (c === '\\' && quote === '"') { cur += command[i + 1] || ''; i += 1; } else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"') { quote = c; cur += c; continue; }
    if (c === '#' && (cur === '' || /\s$/.test(cur))) { while (i + 1 < command.length && command[i + 1] !== '\n') i += 1; continue; }
    if (two === '$(') { depth += 1; cur += two; i += 1; continue; }
    if (c === ')' && depth) { depth -= 1; cur += c; continue; }
    if (!depth && (two === '&&' || two === '||')) { out.push({ text: cur.trim(), op: two }); cur = ''; i += 1; continue; }
    if (!depth && (c === ';' || c === '|' || c === '\n')) { out.push({ text: cur.trim(), op: c === '\n' ? ';' : c }); cur = ''; continue; }
    cur += c;
  }
  out.push({ text: cur.trim(), op: null });
  return out.filter((s) => s.text);
}

// Bare `exit` keeps the last status, so it is not here.
const NO_OP = /^((\/usr)?\/bin\/true|true|:|exit 0|echo\b.*|printf\b.*)$/;
// `(false || true)` and `{ false || true; }` split into `(false` and `true)`: test the inside.
const isNoOp = (text) => NO_OP.test(text.replace(/^[({]\s*/, '').replace(/\s*;?\s*[)}]$/, '').trim());
// Quoted text runs nothing: `echo "set +e"` sets nothing.
const unquoted = (command) => command.replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, '""');

/** Ways the command's exit code can say pass when the check failed. [] when none. */
export function masks(command) {
  const segs = segments(command);
  const found = [];
  segs.forEach((s, i) => {
    const prev = segs[i - 1];
    if (prev?.op === '||' && isNoOp(s.text)) found.push(`\`|| ${s.text}\` turns a failure into a pass`);
  });
  const last = segs[segs.length - 1];
  const beforeLast = segs[segs.length - 2];
  if (segs.length > 1 && beforeLast?.op === ';' && isNoOp(last.text)) found.push(`the exit code is \`${last.text}\`'s, not the check's`);
  if (/\bset\s+\+e\b/.test(unquoted(command))) found.push('`set +e` lets a failing command carry on');
  if (/\bset\s+\+o\s+pipefail\b/.test(unquoted(command))) found.push('`set +o pipefail` hides a failure before a pipe');
  return found;
}

const hasPipe = (command) => segments(command).some((s) => s.op === '|');

// --- test counts -------------------------------------------------------------------------

const num = (m, i) => (m && m[i] !== undefined ? Number(m[i]) : 0);
const sumAll = (text, re, map) => {
  const all = [...text.matchAll(re)];
  if (!all.length) return null;
  return all.reduce((acc, m) => {
    const c = map(m);
    return { passed: acc.passed + c.passed, failed: acc.failed + c.failed, skipped: acc.skipped + c.skipped };
  }, { passed: 0, failed: 0, skipped: 0 });
};
const pick = (line, word) => num(line.match(new RegExp(`(\\d+)\\s+${word}`)), 1);

// Each returns { passed, failed, skipped } or null. First match wins; order puts the specific ones first.
const PARSERS = [
  ['cargo', (t) => sumAll(t, /test result: \w+\. (\d+) passed; (\d+) failed; (\d+) ignored/g, (m) => ({ passed: num(m, 1), failed: num(m, 2), skipped: num(m, 3) }))],
  ['dotnet', (t) => sumAll(t, /Failed:\s*(\d+), Passed:\s*(\d+), Skipped:\s*(\d+), Total:/g, (m) => ({ passed: num(m, 2), failed: num(m, 1), skipped: num(m, 3) }))],
  ['jest', (t) => {
    const line = [...t.matchAll(/^Tests:\s+(.+total)\s*$/gm)].pop()?.[1];
    return line ? { passed: pick(line, 'passed'), failed: pick(line, 'failed'), skipped: pick(line, 'skipped') + pick(line, 'todo') } : null;
  }],
  ['vitest', (t) => {
    const line = [...t.matchAll(/^\s*Tests\s+(.+\(\d+\))\s*$/gm)].pop()?.[1];
    return line ? { passed: pick(line, 'passed'), failed: pick(line, 'failed'), skipped: pick(line, 'skipped') + pick(line, 'todo') } : null;
  }],
  ['pytest', (t) => {
    const line = [...t.matchAll(/^=+ (.*\b(?:passed|failed|skipped|errors?)\b.*) in [\d.]+s.*=+\s*$/gm)].pop()?.[1];
    return line ? { passed: pick(line, 'passed'), failed: pick(line, 'failed') + pick(line, 'errors?'), skipped: pick(line, 'skipped') + pick(line, 'xfailed') + pick(line, 'deselected') } : null;
  }],
  ['node-test', (t) => {
    // TAP prints `# pass N`; the spec reporter prints `ℹ pass N`.
    if (!/^(?:#|ℹ) pass \d+/m.test(t)) return null;
    const last = (w) => num([...t.matchAll(new RegExp(`^(?:#|ℹ) ${w} (\\d+)`, 'gm'))].pop(), 1);
    return { passed: last('pass'), failed: last('fail'), skipped: last('skipped') + last('todo') };
  }],
  ['mocha', (t) => {
    const p = [...t.matchAll(/^\s*(\d+) passing\b/gm)].pop();
    return p ? { passed: num(p, 1), failed: num([...t.matchAll(/^\s*(\d+) failing\b/gm)].pop(), 1), skipped: num([...t.matchAll(/^\s*(\d+) pending\b/gm)].pop(), 1) } : null;
  }],
  ['go', (t) => {
    const c = (w) => (t.match(new RegExp(`^\\s*--- ${w}: `, 'gm')) || []).length;
    return c('PASS') + c('FAIL') + c('SKIP') ? { passed: c('PASS'), failed: c('FAIL'), skipped: c('SKIP') } : null;
  }],
];

/** How many tests ran, from a runner's summary. { runner, passed, failed, skipped } or null. */
export function testCounts(output) {
  for (const [runner, parse] of PARSERS) {
    const c = parse(output);
    if (c) return { runner, ...c };
  }
  return null;
}

/** Where the last counts live: inside .git (never committed), else the temp folder. */
function ledgerPath(cwd) {
  const g = spawnSync('git', ['rev-parse', '--git-dir'], { cwd, encoding: 'utf8' });
  if (g.status === 0 && g.stdout.trim()) {
    const dir = g.stdout.trim();
    return join(isAbsolute(dir) ? dir : resolve(cwd, dir), 'contexture-test-counts.json');
  }
  return join(tmpdir(), `contexture-test-counts-${createHash('sha1').update(resolve(cwd)).digest('hex').slice(0, 12)}.json`);
}

/** Compares with the last run of the same command in `cwd`, records this one, returns one line or null. */
export function compareCounts(command, counts, cwd, now = new Date().toISOString()) {
  if (!counts) return null;
  const file = ledgerPath(cwd);
  // The ledger is a convenience: a read or write failure must never change the exit code.
  let ledger = {};
  if (existsSync(file)) {
    try { ledger = JSON.parse(readFileSync(file, 'utf8')); } catch { ledger = {}; }
  }
  if (!ledger || typeof ledger !== 'object') ledger = {};
  const prev = ledger[command];
  ledger[command] = { ...counts, at: now };
  try {
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, `${JSON.stringify(ledger, null, 2)}\n`);
  } catch { /* not recorded; the line still shows */ }
  const ran = (c) => c.passed + c.failed;
  const nowText = `${counts.passed} passed, ${counts.failed} failed, ${counts.skipped} skipped`;
  if (!prev) return `tests: ${nowText} (first run of this command)`;
  const was = `${prev.passed} passed, ${prev.failed} failed, ${prev.skipped} skipped`;
  const d = ran(counts) - ran(prev);
  const ds = counts.skipped - prev.skipped;
  const change = [d < 0 && `${-d} fewer ran`, d > 0 && `${d} more ran`, ds > 0 && `${ds} more skipped`].filter(Boolean).join(', ') || 'same';
  return `tests: ${nowText}; last run: ${was} (${change})${d < 0 || ds > 0 ? '. Fine if tests were removed or skipped on purpose; say which.' : ''}`;
}

function tail(text, n) {
  const lines = text.replace(/\s+$/, '').split('\n');
  return lines.length > n ? [`... (${lines.length - n} lines above)`, ...lines.slice(-n)].join('\n') : lines.join('\n');
}

/** Runs `command` in `cwd` under bash -o pipefail. Returns { status, output, masks, pipefail }. */
export function run(command, cwd = process.cwd()) {
  const opts = { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 };
  let r = spawnSync('bash', ['-o', 'pipefail', '-c', command], opts);
  let pipefail = true;
  if (r.error && r.error.code === 'ENOENT') {
    r = spawnSync(command, { ...opts, shell: true });
    pipefail = false;
  }
  if (r.error) throw r.error;
  return { status: r.status ?? 1, output: `${r.stdout || ''}${r.stderr || ''}`, masks: masks(command), pipefail };
}

function main(argv) {
  const dash = argv.indexOf('--');
  if (dash < 0 || dash === argv.length - 1) {
    console.error('usage: check-run.mjs [--cwd <dir>] -- <command>');
    process.exit(2);
  }
  const ci = argv.indexOf('--cwd');
  const cwd = ci >= 0 && ci < dash ? argv[ci + 1] : process.cwd();
  const command = argv.slice(dash + 1).join(' ');
  const r = run(command, cwd);
  if (r.output.trim()) console.log(tail(r.output, TAIL_LINES));
  const notes = [];
  if (hasPipe(command)) notes.push(r.pipefail ? 'ran with pipefail, so a failure before the pipe counts' : 'no bash here: a failure before the pipe may not count; run the check without the pipe');
  console.log(`check-run: exit ${r.status}${notes.length ? ` (${notes.join('; ')})` : ''}`);
  const counts = compareCounts(command, testCounts(r.output), cwd);
  if (counts) console.log(`check-run: ${counts}`);
  if (r.status === 0 && r.masks.length) {
    console.log(`check-run: NOT PROOF: ${r.masks.join('; ')}. Remove that part and run the check again.`);
    process.exit(NOT_PROOF);
  }
  process.exit(r.status);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
