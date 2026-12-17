#!/usr/bin/env node
// After merge and verify: check that every finding an angle agent returned
// landed somewhere, so merging never loses a real bug. From poshan0126/cnp-review
// passes.mjs cover (MIT, read 2026-12-13): "the passes found bugs that the final
// report then lost while merging".
//
//   node merge-cover.mjs <input.json | -> [--window N] [--json]
//
// Input: { "raw": [{ "angle", "file", "line", "title" }],      what the agents returned
//          "findings", "tensions", "needs_validation", "fine",  as in findings.json
//          "set_aside": [{ "file", "line", "why", "quote" }] }  dropped on purpose
// A raw finding is covered by a finding on the same file whose lines overlap
// (within --window, default 5) and whose `angles` include its angle; by a
// tension side of its angle there; or by a Needs validation, fine or set-aside
// entry on those lines. A set-aside entry needs `why` and a `quote` of the line
// that rules the finding out.
//
// Prints `lost <angle> <file>:<line> <title>` and `bad-set-aside <file>:<line>`,
// then what to do. Exit 1 when any; 2 when it could not run.

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// "42", "42-48" or 42 -> [42, 48]; anything else -> null.
function lineRange(line) {
  const m = String(line ?? '').match(/^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/);
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null;
}

function isNear(a, b, window) {
  if (a.file !== b.file) return false;
  const [ra, rb] = [lineRange(a.line), lineRange(b.line)];
  if (!ra || !rb) return !ra && !rb; // both whole-file
  return ra[0] - window <= rb[1] && rb[0] - window <= ra[1];
}

const isGoodSetAside = (s) => Boolean(String(s.why ?? '').trim() && String(s.quote ?? '').trim());

export function cover(input, window = 5) {
  const findings = input.findings ?? [];
  const tensions = input.tensions ?? [];
  const others = [...(input.needs_validation ?? []), ...(input.fine ?? [])];
  const setAside = input.set_aside ?? [];
  const isCovered = (c) =>
    findings.some((f) => isNear(c, f, window) && (f.angles ?? [f.category]).includes(c.angle)) ||
    tensions.some((t) => isNear(c, t, window) && (t.sides ?? []).some((s) => s.angle === c.angle)) ||
    others.some((o) => isNear(c, o, window)) ||
    setAside.some((s) => isGoodSetAside(s) && isNear(c, s, window));
  return {
    lost: (input.raw ?? []).filter((c) => !isCovered(c)),
    badSetAside: setAside.filter((s) => !isGoodSetAside(s)),
  };
}

function main(args) {
  const i = args.indexOf('--window');
  const window = i >= 0 ? Number(args.splice(i, 2)[1]) : 5;
  const isJson = args.includes('--json');
  const src = args.filter((a) => a !== '--json')[0];
  if (!src || !Number.isInteger(window) || window < 0) {
    console.error('usage: node merge-cover.mjs <input.json | -> [--window N] [--json]');
    process.exitCode = 2;
    return;
  }
  let input;
  try {
    input = JSON.parse(readFileSync(src === '-' ? 0 : src, 'utf8'));
    if (!Array.isArray(input.raw)) throw new Error('no raw array');
  } catch (e) {
    console.error(`merge-cover: cannot read input: ${e.message}`);
    process.exitCode = 2;
    return;
  }
  const { lost, badSetAside } = cover(input, window);
  if (isJson) console.log(JSON.stringify({ lost, badSetAside }));
  else {
    for (const c of lost) console.log(`lost ${c.angle} ${c.file}:${c.line ?? ''} ${c.title ?? ''}`.trimEnd());
    for (const s of badSetAside) console.log(`bad-set-aside ${s.file}:${s.line ?? ''}`);
    console.log(`${input.raw.length - lost.length} of ${input.raw.length} agent findings covered`);
    if (lost.length) console.log('lost: merge it into the finding it repeats (add its angle), list it, or set it aside with the quoted line that rules it out.');
    if (badSetAside.length) console.log('bad-set-aside: give the reason and quote the line that rules it out; "unlikely" is not a reason.');
  }
  if (lost.length || badSetAside.length) process.exitCode = 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
