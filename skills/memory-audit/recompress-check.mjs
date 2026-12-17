#!/usr/bin/env node
// Check a recompressed memory file against the original before it is written.
//
//   node recompress-check.mjs <before.md> <after.md> [--json]
//
// FAIL (don't write): not smaller (chars/4 tokens), frontmatter changed, a
//   fenced code block changed, or an inline code span, URL, path (its basename
//   is enough) or number of the original is missing.
// WARN (show the user): a heading is gone, or fewer negations (not, never, no,
//   don't, without, ≠, ✗ ...): a dropped "not" flips a rule.
// A dropped **Why:** line is allowed (docs/memory-compression-spec.md).
// Exit codes: 0 pass (WARNs possible), 1 at least one FAIL, 2 usage or read error.
// From JuliusBrussee/caveman caveman-compress validate.py (Apache-2.0, read 2026-12-14).

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// CRLF -> LF first, so a line-ending change alone is not "smaller".
const est = (s) => Math.ceil(s.replace(/\r\n/g, '\n').length / 4);

function split(text) {
  const t = text.replace(/\r\n/g, '\n');
  const m = /^---\n[\s\S]*?\n---\n?/.exec(t);
  return m ? { fm: m[0].trim(), body: t.slice(m[0].length) } : { fm: '', body: t };
}

const fences = (t) => t.match(/^```[\s\S]*?^```/gm) || [];
const withoutFences = (t) => t.replace(/^```[\s\S]*?^```/gm, '');
const inlineCode = (t) => (withoutFences(t).match(/`[^`\n]+`/g) || []);
const urls = (t) => t.match(/https?:\/\/[^\s)>\]]+/g) || [];
const paths = (t) => (withoutFences(t).replace(/`[^`\n]+`/g, '').replace(/https?:\/\/\S+/g, '').match(/(?:~|\.{1,2}|[A-Za-z]:)?(?:[\w.-]+[\\/])+[\w.-]+|(?:[A-Za-z]:)?(?:\\[\w.-]+)+|\b[\w-]+\.(?:md|js|mjs|cjs|ts|tsx|json|ya?ml|py|cs|cpp|h|go|rs|sh|ps1|toml)\b/g) || []);
const numbers = (t) => (withoutFences(t).replace(/`[^`\n]+`/g, '').replace(/https?:\/\/\S+/g, '').match(/\b\d+(?:[.,:]\d+)*\b/g) || []);
const headings = (t) => (withoutFences(t).match(/^#{1,6}\s+.+$/gm) || []).map((h) => h.trim());
const NEGATION = /\b(not|never|no|none|nothing|nor|cannot|can't|don't|doesn't|didn't|won't|isn't|aren't|wasn't|shouldn't|mustn't|without|avoid|skip)\b|n't\b|≠|✗/gi;
const negations = (t) => (withoutFences(t).match(NEGATION) || []).length;

// Items of `before` missing from `after`, counting repeats (a multiset).
function missing(before, after) {
  const left = new Map();
  for (const x of after) left.set(x, (left.get(x) || 0) + 1);
  const out = [];
  for (const x of before) {
    const n = left.get(x) || 0;
    if (n) left.set(x, n - 1);
    else if (!out.includes(x)) out.push(x);
  }
  return out;
}

export function check(beforeText, afterText) {
  const b = split(beforeText);
  const a = split(afterText);
  const out = [];
  const fail = (name, detail) => out.push({ status: 'FAIL', name, detail });
  const warn = (name, detail) => out.push({ status: 'WARN', name, detail });
  const tb = est(beforeText);
  const ta = est(afterText);
  if (ta >= tb) fail('size', `not smaller: ${tb} -> ${ta} tokens (chars/4)`);
  if (b.fm !== a.fm) fail('frontmatter', 'frontmatter changed; compress the body only');
  const lostFence = missing(fences(b.body), fences(a.body));
  if (lostFence.length) fail('code-blocks', `${lostFence.length} fenced code block(s) changed or removed`);
  for (const [name, fn] of [['inline-code', inlineCode], ['urls', urls], ['paths', paths], ['numbers', numbers]]) {
    let lost = missing(fn(b.body), fn(a.body));
    // The spec shortens files to their basename.
    if (name === 'paths') lost = lost.filter((p) => !a.body.includes(p.split(/[\\/]/).pop()));
    if (lost.length) fail(name, `missing: ${lost.slice(0, 8).join(', ')}${lost.length > 8 ? ` (+${lost.length - 8})` : ''}`);
  }
  const lostHeadings = missing(headings(b.body), headings(a.body));
  if (lostHeadings.length) warn('headings', `gone: ${lostHeadings.join(' | ')}`);
  const nb = negations(b.body);
  const na = negations(a.body);
  if (na < nb) warn('negations', `${nb} -> ${na}: check no rule flipped`);
  return { ok: !out.some((r) => r.status === 'FAIL'), tokens: { before: tb, after: ta }, results: out };
}

function main(args) {
  const json = args.includes('--json');
  const files = args.filter((a) => a !== '--json');
  const stop = (code, message, hint) => {
    if (json) console.log(JSON.stringify({ ok: false, error: { code, message, hint } }, null, 2));
    else console.error(`${message}\n${hint}`);
    process.exit(2);
  };
  if (files.length !== 2) stop('usage', 'need two files', 'usage: recompress-check.mjs <before.md> <after.md> [--json]');
  let texts;
  try { texts = files.map((f) => readFileSync(f, 'utf8')); } catch (e) { stop('read', e.message, 'check the paths'); }
  const r = check(texts[0], texts[1]);
  if (json) console.log(JSON.stringify({ ok: true, data: r }, null, 2));
  else {
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.tokens.before} -> ${r.tokens.after} tokens (chars/4)`);
    for (const x of r.results) console.log(`${x.status} ${x.name}: ${x.detail}`);
  }
  if (!r.ok) process.exitCode = 1;
}

// realpath: skills are often installed as symlinks, and import.meta.url is the real path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
