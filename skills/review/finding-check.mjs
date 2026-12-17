#!/usr/bin/env node
// Check that each finding's quote is really in its file, at or near its line,
// before the finding is ranked. The grounding gate as a script: a model can
// misquote or cite the wrong line and still sound sure. From
// stoyan-stoyanov/openbotpolice findings.py keep_finding (MIT, read 2026-12-13).
//
//   node finding-check.mjs <findings.json | -> [--ref <git-ref>] [--window N] [--json]
//
// Input: findings.json, a bare findings array, or either on stdin (`-`). Files
// are read from disk, or with --ref from `git show <ref>:<file>` (a PR head).
// Each quote line must be in the file, trimmed and with runs of spaces as one;
// blank lines are skipped. --window: lines allowed either side of `line`
// (default 3).
//
// One line per finding that is not `ok`:
//   moved <id> <file>:<line> -> <found>   every line is there, elsewhere: fix the line
//   missing <id> <file>:<line> "<quote line>"   not in the file
//   no-file <id> <file>   no-quote <id>
// Then what to do with them. Exit 1 when any finding is missing, no-file or
// no-quote; 2 when it could not run.

import { readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const norm = (s) => s.trim().replace(/\s+/g, ' ');

// "42", "42-48" or 42 -> [42, 48]; anything else -> null.
export function lineRange(line) {
  const m = String(line ?? '').match(/^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/);
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null;
}

// One finding against its file text (null when the file can't be read).
export function checkFinding(f, text, window = 3) {
  const quoted = String(f.quote ?? '').replace(/\r/g, '').split('\n').map(norm).filter(Boolean);
  if (!quoted.length) return { status: 'no-quote' };
  if (text == null) return { status: 'no-file' };
  const lines = text.replace(/\r/g, '').split('\n').map(norm);
  const at = (q) => lines.reduce((hits, l, i) => (l.includes(q) ? [...hits, i + 1] : hits), []);
  const hits = quoted.map(at);
  const lost = quoted.find((_, i) => !hits[i].length);
  if (lost) return { status: 'missing', lost };
  const range = lineRange(f.line);
  if (range) {
    const [lo, hi] = [range[0] - window, range[1] + window];
    if (hits.every((h) => h.some((n) => n >= lo && n <= hi))) return { status: 'ok' };
  }
  return { status: 'moved', found: hits[0][0] };
}

function readFile(file, ref) {
  try {
    if (ref) return execFileSync('git', ['show', `${ref}:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

export function checkAll(findings, { ref = null, window = 3, read = readFile } = {}) {
  return findings.map((f) => ({ id: f.id, file: f.file, line: f.line, ...checkFinding(f, f.file ? read(f.file, ref) : null, window) }));
}

function render(r) {
  if (r.status === 'moved') return `moved ${r.id} ${r.file}:${r.line} -> ${r.found}`;
  if (r.status === 'missing') return `missing ${r.id} ${r.file}:${r.line} "${r.lost}"`;
  return `${r.status} ${r.id}${r.file ? ` ${r.file}` : ''}`;
}

function main(args) {
  const opt = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 ? args.splice(i, 2)[1] : fallback;
  };
  const ref = opt('--ref', null);
  const window = Number(opt('--window', 3));
  const isJson = args.includes('--json');
  const src = args.filter((a) => a !== '--json')[0];
  if (!src || !Number.isInteger(window) || window < 0) {
    console.error('usage: node finding-check.mjs <findings.json | -> [--ref <git-ref>] [--window N] [--json]');
    process.exitCode = 2;
    return;
  }
  let findings;
  try {
    const data = JSON.parse(readFileSync(src === '-' ? 0 : src, 'utf8'));
    findings = Array.isArray(data) ? data : data.findings;
    if (!Array.isArray(findings)) throw new Error('no findings array');
  } catch (e) {
    console.error(`finding-check: cannot read findings: ${e.message}`);
    process.exitCode = 2;
    return;
  }
  const results = checkAll(findings, { ref, window });
  const isFailed = (r) => ['missing', 'no-file', 'no-quote'].includes(r.status);
  if (isJson) console.log(JSON.stringify(results));
  else {
    for (const r of results) if (r.status !== 'ok') console.log(render(r));
    const ok = results.filter((r) => r.status === 'ok').length;
    console.log(`${ok} of ${results.length} findings quote their file at the cited line`);
    if (results.some((r) => r.status === 'moved')) console.log('moved: set the finding\'s line to where the code is.');
    if (results.some(isFailed)) console.log('missing, no-file, no-quote: ask the agent that found it once, with the real code at that line. Still not grounded: verdict unverified, under Needs validation, never ranked.');
  }
  if (results.some(isFailed)) process.exitCode = 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
