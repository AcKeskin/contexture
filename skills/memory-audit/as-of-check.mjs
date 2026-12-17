#!/usr/bin/env node
// List memories whose named repo files changed since the commit in their `as_of:` frontmatter.
//
//   node as-of-check.mjs <memory-root> [--json]
//
// Run from inside the repo the memories describe. A memory counts when its
// frontmatter has `as_of: <sha>` and its body names a path tracked at that sha or
// at HEAD. Reports the named paths changed or deleted since. Read-only.
// --json: { ok: true, data: { results, skipped } } or { ok: false, error } (docs/reference.md).
// Exit codes: 0 done (findings or not), 2 usage error, bad folder or not a git repo.

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Pure: the as_of sha in a memory's frontmatter, or null. */
export function asOf(text) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const m = fm && /^as_of:\s*["']?([0-9a-f]{7,40})["']?\s*$/m.exec(fm[1]);
  return m ? m[1] : null;
}

/** Pure: tracked paths the body names, whole-path match (not a longer path or name). */
export function namedPaths(body, tracked) {
  const out = [];
  for (const p of tracked) {
    let i = body.indexOf(p);
    while (i >= 0) {
      const before = body[i - 1];
      const after = body[i + p.length];
      if (!/[\w.-]/.test(before ?? '') && !/[\w-]/.test(after ?? '') && !(after === '.' && /\w/.test(body[i + p.length + 1] ?? ''))) { out.push(p); break; }
      i = body.indexOf(p, i + 1);
    }
  }
  return out;
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

function memoryFiles(root) {
  return readdirSync(root, { recursive: true })
    .map((f) => String(f).split(/[\\/]/).join('/'))
    .filter((f) => f.endsWith('.md') && f !== 'MEMORY.md' && !f.split('/').some((s) => s.startsWith('_') || s.startsWith('.')));
}

function main(args) {
  const json = args.includes('--json');
  const stop = (code, message, hint) => {
    if (json) console.log(JSON.stringify({ ok: false, error: { code, message, hint } }, null, 2));
    else console.error(`${message}\n${hint}`);
    process.exit(2);
  };
  const root = args.find((a) => !a.startsWith('--'));
  if (!root) stop('usage', 'need the memory folder', 'usage: as-of-check.mjs <memory-root> [--json]');
  try { git(['rev-parse', '--is-inside-work-tree']); } catch { stop('repo', 'not a git repository', 'run it from inside the repo the memories describe'); }
  let files;
  try { files = memoryFiles(root); } catch (e) { stop('read', e.message, 'check the memory folder path'); }
  const head = git(['ls-files']).split('\n').filter(Boolean);
  const results = [];
  const skipped = [];
  for (const rel of files) {
    const text = readFileSync(join(root, rel), 'utf8');
    const sha = asOf(text);
    if (!sha) continue;
    let then;
    try { then = git(['ls-tree', '-r', '--name-only', `${sha}^{commit}`]).split('\n').filter(Boolean); } catch { skipped.push({ file: rel, as_of: sha }); continue; }
    const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---/, '');
    const named = namedPaths(body, [...new Set([...then, ...head])]);
    if (!named.length) continue;
    const changed = git(['diff', '--name-status', '--no-renames', sha, 'HEAD', '--', ...named]).split('\n').filter(Boolean).map((l) => {
      const [status, path] = l.split('\t');
      return { path, status: status === 'D' ? 'deleted' : status === 'A' ? 'added' : 'changed' };
    });
    if (changed.length) results.push({ file: rel, as_of: sha, commits: Number(git(['rev-list', '--count', `${sha}..HEAD`]).trim()), changed });
  }
  if (json) { console.log(JSON.stringify({ ok: true, data: { results, skipped } }, null, 2)); return; }
  console.log(`as-of-check: ${results.length} memories name files changed since their as_of`);
  for (const r of results) {
    console.log(`\n${r.file} (as_of ${r.as_of}, ${r.commits} commits since)`);
    for (const c of r.changed) console.log(`  ${c.status}: ${c.path}`);
  }
  if (skipped.length) console.log(`\nskipped ${skipped.length} (as_of not in this repo): ${skipped.map((s) => s.file).join(', ')}`);
}

// realpath: skills are often installed as symlinks, and import.meta.url is the real path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
