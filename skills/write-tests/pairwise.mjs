#!/usr/bin/env node
// Pick test combinations that cover every pair of parameter values, instead of
// every combination. For a test plan with 3+ parameters that each change the result.
//
//   node pairwise.mjs <model.json> [--json]
//   model.json: { "params": { "role": ["admin", "guest"], "mfa": [true, false], ... },
//                 "exclude": [ { "role": "guest", "mfa": true } ] }
//
// exclude: combinations that can't happen; a row matching every key of an entry
// is never picked. Greedy, deterministic (same model, same rows). Prints a
// Markdown table, or {ok, data: {rows, pairs, full, missed}} with --json;
// missed lists pairs no valid row can hold.
// Exit codes: 0 rows printed, 2 usage or a bad model.
// Idea from omkamal/pypict-claude-skill (MIT, read 2026-12-14); no PICT needed.

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const key = (i, a, j, b) => `${i}:${JSON.stringify(a)}|${j}:${JSON.stringify(b)}`;

function excluded(row, names, exclude) {
  return exclude.some((e) => {
    const ks = Object.keys(e);
    return ks.length > 0 && ks.every((k) => names.includes(k) && row[names.indexOf(k)] !== undefined && JSON.stringify(row[names.indexOf(k)]) === JSON.stringify(e[k]));
  });
}

export function pairwise(params, exclude = []) {
  const names = Object.keys(params);
  const values = names.map((n) => params[n]);
  if (names.length < 2) throw new Error('need at least 2 parameters');
  for (const [i, v] of values.entries()) if (!Array.isArray(v) || !v.length) throw new Error(`parameter ${names[i]} needs a non-empty list of values`);

  // Every pair of values, minus pairs an exclude entry of two keys forbids.
  const todo = new Set();
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      for (const a of values[i]) {
        for (const b of values[j]) {
          const row = [];
          row[i] = a;
          row[j] = b;
          if (!excluded(row, names, exclude)) todo.add(key(i, a, j, b));
        }
      }
    }
  }
  const pairs = todo.size;
  const covers = (row) => {
    let n = 0;
    for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) if (todo.has(key(i, row[i], j, row[j]))) n++;
    return n;
  };

  // Any valid row that holds the set values of `row` (depth first), or null.
  const complete = (row, k = 0) => {
    if (k === names.length) return row;
    if (row[k] !== undefined) return complete(row, k + 1);
    for (const v of values[k]) {
      const trial = row.slice();
      trial[k] = v;
      if (excluded(trial, names, exclude)) continue;
      const done = complete(trial, k + 1);
      if (done) return done;
    }
    return null;
  };

  const rows = [];
  const missed = [];
  while (todo.size) {
    // Seed with the first uncovered pair, then fill each other parameter with
    // the value that covers the most new pairs (first value on a tie).
    const [first] = todo;
    let best = null;
    for (const a of values.keys()) {
      for (const b of values.keys()) {
        if (a >= b) continue;
        for (const va of values[a]) {
          for (const vb of values[b]) {
            if (key(a, va, b, vb) !== first) continue;
            const row = new Array(names.length);
            row[a] = va;
            row[b] = vb;
            for (let k = 0; k < names.length; k++) {
              if (row[k] !== undefined) continue;
              let pick;
              let score = -1;
              for (const v of values[k]) {
                const trial = row.slice();
                trial[k] = v;
                if (excluded(trial, names, exclude)) continue;
                const s = covers(trial);
                if (s > score) { score = s; pick = v; }
              }
              if (score < 0) { row.length = 0; break; }
              row[k] = pick;
            }
            // Greedy picks can block a later parameter; then take any valid row.
            if (row.length && !excluded(row, names, exclude)) best = row;
            else {
              const seed = new Array(names.length);
              seed[a] = va;
              seed[b] = vb;
              best = complete(seed);
              if (!best) missed.push({ [names[a]]: va, [names[b]]: vb });
            }
          }
        }
      }
    }
    if (!best) { todo.delete(first); continue; } // no valid row holds this pair: in missed
    for (let i = 0; i < best.length; i++) for (let j = i + 1; j < best.length; j++) todo.delete(key(i, best[i], j, best[j]));
    rows.push(Object.fromEntries(names.map((n, i) => [n, best[i]])));
  }
  const full = values.reduce((n, v) => n * v.length, 1);
  return { rows, pairs, full, missed };
}

export function table(rows) {
  const names = Object.keys(rows[0] || {});
  const cell = (v) => (typeof v === 'string' ? v : JSON.stringify(v)).replace(/\|/g, '\\|');
  return [`| # | ${names.join(' | ')} |`, `| --- | ${names.map(() => '---').join(' | ')} |`, ...rows.map((r, i) => `| ${i + 1} | ${names.map((n) => cell(r[n])).join(' | ')} |`)].join('\n');
}

function main(args) {
  const json = args.includes('--json');
  const files = args.filter((a) => a !== '--json');
  const stop = (code, message) => {
    const hint = 'usage: pairwise.mjs <model.json> [--json]; model: {"params": {"name": [values]}, "exclude": [{...}]}';
    if (json) console.log(JSON.stringify({ ok: false, error: { code, message, hint } }, null, 2));
    else console.error(`${message}\n${hint}`);
    process.exit(2);
  };
  if (files.length !== 1) stop('usage', 'need one model file');
  let model;
  try { model = JSON.parse(readFileSync(files[0], 'utf8')); } catch (e) { stop('read', e.message); }
  let r;
  try { r = pairwise(model.params || {}, Array.isArray(model.exclude) ? model.exclude : []); } catch (e) { stop('model', e.message); }
  if (json) console.log(JSON.stringify({ ok: true, data: r }, null, 2));
  else {
    const covered = r.pairs - r.missed.length;
    console.log(`${table(r.rows)}\n\n${r.rows.length} rows cover ${covered === r.pairs ? 'all ' : ''}${covered}${covered === r.pairs ? '' : ` of ${r.pairs}`} value pairs (all combinations: ${r.full}).`);
    if (r.missed.length) console.log(`No valid row holds these pairs (exclude rules): ${r.missed.map((m) => JSON.stringify(m)).join(', ')}`);
  }
}

// realpath: skills are often installed as symlinks, and import.meta.url is the real path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
