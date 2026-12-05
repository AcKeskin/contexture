#!/usr/bin/env node
// Code gate: checks the codemap against the project's rules in .claude/code-gate.json.
//
//   node gate.mjs [--root <dir>] [--no-refresh] [--json] [--init]
//
// Rules: import cycles between files, and per-file limits on any number codemap.json keeps
// (lines, size, churn, fixCommits, ...). A known cycle or a file allowed past a limit is
// listed under `accept` with a reason; an accept entry that no longer matches anything is
// a warning, so it gets removed. --init writes the rules file with today's cycles and
// oversize files accepted, so from then on only new ones fail.
// Exit 0 pass (warnings allowed), 1 a rule failed, 2 the gate could not run.
// Idea from CodeCharta's `ccsh gate` (read 2026-12-05).

import { existsSync, readFileSync, realpathSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const CONFIG = join('.claude', 'code-gate.json');
const DEFAULT_LIMITS = { lines: 1000 };
const DEFAULT_EXCLUDE = ['**/vendor/**', '**/node_modules/**', '**/dist/**', '**/build/**'];

// `**/x/**`, `*.test.ts`, `src/gen/` → RegExp over a repo-relative path.
export function globToRegExp(glob) {
  const g = glob.endsWith('/') ? glob + '**' : glob;
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*' && g[i + 1] === '*') {
      re += g[i + 2] === '/' ? '(?:.*/)?' : '.*';
      i += g[i + 2] === '/' ? 2 : 1;
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${g.includes('/') ? '' : '(?:.*/)?'}${re}$`);
}

// Import cycles: strongly connected components of more than one file (Tarjan, iterative).
// Each cycle's files sorted, cycles sorted by their first file.
export function findCycles(files) {
  const index = new Map(), low = new Map(), onStack = new Set(), stack = [], out = [];
  let next = 0;
  for (const start of Object.keys(files).sort()) {
    if (index.has(start)) continue;
    const work = [[start, 0]];
    index.set(start, next); low.set(start, next); next++; stack.push(start); onStack.add(start);
    while (work.length) {
      const top = work[work.length - 1];
      const [v, i] = top;
      const targets = (files[v] && files[v].imports) || [];
      if (i < targets.length) {
        top[1]++;
        const w = targets[i];
        if (!files[w]) continue;
        if (!index.has(w)) {
          index.set(w, next); low.set(w, next); next++; stack.push(w); onStack.add(w);
          work.push([w, 0]);
        } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
        continue;
      }
      work.pop();
      if (work.length) { const u = work[work.length - 1][0]; low.set(u, Math.min(low.get(u), low.get(v))); }
      if (low.get(v) === index.get(v)) {
        const scc = [];
        let w;
        do { w = stack.pop(); onStack.delete(w); scc.push(w); } while (w !== v);
        if (scc.length > 1) out.push(scc.sort());
      }
    }
  }
  return out.sort((a, b) => a[0].localeCompare(b[0]));
}

const sameSet = (a, b) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);

// The check itself, pure: { errors, warnings } of { rule, message, files? }.
export function check(json, config) {
  const errors = [], warnings = [];
  const limits = config.limits || DEFAULT_LIMITS;
  const exclude = (config.exclude || DEFAULT_EXCLUDE).map(globToRegExp);
  const accept = config.accept || [];
  const used = new Set();
  const files = json.files || {};
  const isExcluded = (rel) => files[rel].vendored || exclude.some((re) => re.test(rel));

  if (config.cycles !== 'off') {
    for (const cycle of findCycles(files)) {
      if (cycle.every(isExcluded)) continue;
      const hit = accept.findIndex((a) => a.files && !a.metric && sameSet(a.files, cycle));
      if (hit >= 0) { used.add(hit); continue; }
      (config.cycles === 'warn' ? warnings : errors).push({ rule: 'cycles', files: cycle, message: `import cycle: ${cycle.join(' → ')} → ${cycle[0]}` });
    }
  }
  for (const [metric, max] of Object.entries(limits)) {
    if (typeof max !== 'number') continue;
    let seen = false;
    for (const [rel, f] of Object.entries(files)) {
      if (typeof f[metric] !== 'number') continue;
      seen = true;
      if (f[metric] <= max || isExcluded(rel)) continue;
      const hit = accept.findIndex((a) => a.metric === metric && a.file === rel);
      if (hit >= 0) {
        used.add(hit);
        if (typeof accept[hit].max === 'number' && f[metric] > accept[hit].max) {
          errors.push({ rule: metric, files: [rel], message: `${rel}: ${metric} ${f[metric]}, over its accepted ${accept[hit].max}` });
        }
        continue;
      }
      errors.push({ rule: metric, files: [rel], message: `${rel}: ${metric} ${f[metric]}, limit ${max}` });
    }
    if (!seen) warnings.push({ rule: metric, message: `no file has "${metric}" in codemap.json, so this limit checks nothing` });
  }
  accept.forEach((a, i) => {
    if (used.has(i)) return;
    const what = a.metric ? `${a.file} over the ${a.metric} limit` : `the cycle ${(a.files || []).join(', ')}`;
    warnings.push({ rule: 'accept', message: `accept entry ${i + 1} (${what}) matches nothing now; remove it` });
  });
  return { errors, warnings };
}

// Rules file with today's cycles and oversize files accepted.
export function initialConfig(json) {
  const config = { limits: { ...DEFAULT_LIMITS }, exclude: [...DEFAULT_EXCLUDE], cycles: 'error', accept: [] };
  const today = json.updated || '';
  for (const e of check(json, config).errors) {
    if (e.rule === 'cycles') config.accept.push({ files: e.files, reason: `existed when the gate started ${today}` });
    else config.accept.push({ file: e.files[0], metric: e.rule, max: json.files[e.files[0]][e.rule], reason: `existed when the gate started ${today}` });
  }
  return config;
}

function parseArgs(argv) {
  const args = { root: process.cwd(), refresh: true, json: false, init: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') args.root = resolve(argv[++i]);
    else if (a === '--no-refresh') args.refresh = false;
    else if (a === '--json') args.json = true;
    else if (a === '--init') args.init = true;
    else if (a === '-h' || a === '--help') { console.log('usage: node gate.mjs [--root <dir>] [--no-refresh] [--json] [--init]'); process.exit(0); }
    else { console.error(`unknown argument: ${a}`); process.exit(2); }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv);
  if (args.refresh) {
    const r = spawnSync(process.execPath, [join(here, 'codemap.mjs'), '--root', args.root, '--quiet'], { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
    if (r.status !== 0) { console.error(`codemap.mjs failed: ${(r.stderr || '').trim()}`); process.exit(2); }
  }
  const jsonPath = join(args.root, '.claude', 'codemap.json');
  if (!existsSync(jsonPath)) { console.error(`no ${jsonPath}; run codemap.mjs first or drop --no-refresh`); process.exit(2); }
  const json = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const configPath = join(args.root, CONFIG);
  if (args.init) {
    if (existsSync(configPath)) { console.error(`${CONFIG} exists; edit it instead`); process.exit(2); }
    const config = initialConfig(json);
    mkdirSync(dirname(configPath), { recursive: true });
    writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
    console.log(`wrote ${CONFIG}: ${config.accept.length} existing cycles and oversize files accepted`);
    return;
  }
  let config;
  try {
    // Windows PowerShell 5 writes a BOM, which JSON.parse rejects.
    config = existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8').replace(/^\uFEFF/, '')) : {};
  } catch (err) {
    console.error(`${CONFIG} is not valid JSON: ${err.message}`);
    process.exit(2);
  }
  const result = check(json, config);
  if (args.json) process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  else {
    for (const e of result.errors) console.log(`FAIL ${e.message}`);
    for (const w of result.warnings) console.log(`warn ${w.message}`);
    console.log(result.errors.length ? `${result.errors.length} failed, ${result.warnings.length} warnings` : `passed, ${result.warnings.length} warnings`);
    if (result.errors.length) console.log(`Fix the code. To allow one on purpose, add it to ${CONFIG} "accept" with a reason.`);
  }
  process.exit(result.errors.length ? 1 : 0);
}

const isMain = process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) main();
