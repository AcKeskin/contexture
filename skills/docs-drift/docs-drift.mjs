#!/usr/bin/env node
// Find docs that still name something the code no longer has. Read-only.
//
//   node docs-drift.mjs [--since <git date, default 14.days>] [--json]
//
// From the commits in the window it collects what was removed from non-Markdown
// files: CLI flags (--name), exported names, env var names read by code, and
// deleted or renamed files. A token counts as gone only when no tracked
// non-Markdown file has it any more. Then it lists every tracked Markdown line
// (not CHANGELOG), and every line of the project's memory notes, that still
// names a gone token, with the commit that removed it (and the new path for a rename).
// Exit codes: 0 done (hits or not), 1 not a git repo or bad input.

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FLAG = /(?<![\w-])--[a-z][a-z0-9]*(?:-[a-z0-9]+)+|(?<![\w-])--[a-z][a-z0-9]{3,}/g;
const EXPORT = /\bexport\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]{3,})|\bexports\.([A-Za-z_$][\w$]{3,})\s*=/g;
// Env var reads: process.env.X / ['X'], os.environ['X'] / .get('X'), os.getenv, getenv,
// env::var, Environment.GetEnvironmentVariable, PowerShell $env:X.
const ENV = /\bprocess\.env(?:\.([A-Z][A-Z0-9_]{2,})\b|\[\s*['"`]([A-Z][A-Z0-9_]{2,})['"`]\s*\])|(?:\bos\.environ(?:\.get)?|\bos\.getenv|\bgetenv|\benv::var|\bEnvironment\.GetEnvironmentVariable)\s*[([]\s*['"]([A-Z][A-Z0-9_]{2,})['"]|\$env:([A-Z][A-Z0-9_]{2,})\b/g;
// Flags every CLI has; a doc naming them is not drift.
const COMMON_FLAGS = new Set(['--help', '--version', '--json', '--verbose', '--quiet', '--force', '--dry-run']);
const MAX_TOKENS = 400;
// History files record old names on purpose.
const HISTORY = ['CHANGELOG', 'HISTORY', 'RELEASES'].flatMap((n) => [`:!${n}*`, `:!*/${n}*`]);
// Tokens come only from code; data files and reports name flags of other tools.
const CODE = /\.(m?[jt]sx?|cjs|py|sh|bash|ps1|go|rs|rb|java|kt|cs|cpp|cc|c|h|hpp|swift|php)$/i;

/**
 * Parse `git log -p --format=@@%h` output into removed tokens and file moves.
 * Pure. Returns { removed: Map<token, sha>, moves: [{ from, to, sha }], env: Set<token> }.
 */
export function parseLog(log) {
  const removed = new Map();
  const env = new Set();
  const moves = [];
  let sha = null;
  let file = null;
  let deleted = false;
  let skip = true;
  let from = null;
  // Inside a hunk, "--- x" is a removed line "-- x", not a file header.
  let inHunk = false;
  for (const line of log.split('\n')) {
    if (line.startsWith('@@') && /^@@[0-9a-f]{4,}$/.test(line)) { sha = line.slice(2); continue; }
    if (line.startsWith('diff --git ')) { file = null; from = null; deleted = false; inHunk = false; continue; }
    if (line.startsWith('@@ ')) { inHunk = true; continue; }
    if (line.startsWith('rename from ')) { from = line.slice(12); continue; }
    if (line.startsWith('rename to ')) { if (from) moves.push({ from, to: line.slice(10), sha }); continue; }
    if (line.startsWith('deleted file mode')) { deleted = true; continue; }
    if (!inHunk && line.startsWith('--- ')) {
      file = line.slice(4).replace(/^a\//, '');
      if (deleted && file !== '/dev/null') moves.push({ from: file, to: null, sha });
      // A deleted file is reported as a path; its lines are not read for tokens.
      skip = deleted || !CODE.test(file);
      continue;
    }
    if (!inHunk && line.startsWith('+++ ')) continue;
    if (!line.startsWith('-') || skip || !file) continue;
    const text = line.slice(1);
    for (const m of text.matchAll(FLAG)) if (!COMMON_FLAGS.has(m[0]) && !removed.has(m[0])) removed.set(m[0], sha);
    for (const m of text.matchAll(EXPORT)) {
      const name = m[1] ?? m[2];
      if (!removed.has(name)) removed.set(name, sha);
    }
    for (const m of text.matchAll(ENV)) {
      const name = m[1] ?? m[2] ?? m[3] ?? m[4];
      env.add(name);
      if (!removed.has(name)) removed.set(name, sha);
    }
  }
  return { removed, moves, env };
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Word-bounded: --foo does not match --foo-bar, Name does not match NameX.
export const mentions = (line, token) => new RegExp(`(?<![\\w$-])${escape(token)}(?![\\w$-])`).test(line);

/**
 * Pure: docs lines ({ file, line, text }) that name a gone token or a moved path.
 * A bare file name counts only when no tracked file still has it (trackedNames),
 * so SKILL.md or a file moved under the same name never matches.
 */
export function findHits(docLines, gone, moves, trackedNames = new Set(), env = new Set()) {
  const kindOf = (t) => (t.startsWith('--') ? 'flag' : env.has(t) ? 'env' : 'export');
  const hits = [];
  for (const d of docLines) {
    for (const [token, sha] of gone) if (mentions(d.text, token)) hits.push({ ...d, token, sha, kind: kindOf(token) });
    for (const mv of moves) {
      const name = basename(mv.from);
      const byName = name.includes('.') && !trackedNames.has(name) && mentions(d.text, name);
      if (mentions(d.text, mv.from) || byName) {
        hits.push({ ...d, token: mv.from, sha: mv.sha, kind: mv.to ? 'renamed' : 'deleted', to: mv.to });
      }
    }
  }
  return hits;
}

// ~/.claude/projects/<slug>/memory for a repo root: same case/separator-insensitive match as hooks/lib/memory-root.js.
export function memoryDir(root, home = homedir()) {
  const canon = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const projects = join(home, '.claude', 'projects');
  let slugs;
  try { slugs = readdirSync(projects, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return null; }
  const parts = String(root).split(/[\\/]+/).filter(Boolean);
  for (let i = parts.length; i >= 1; i--) {
    const tier = canon(parts.slice(0, i).join('/'));
    const slug = slugs.find((s) => canon(s) === tier);
    if (slug) return join(projects, slug, 'memory');
  }
  return null;
}

// Memory note lines ({ file: memory/<rel>, line, text }) holding any needle. Missing folder: none.
export function memoryLines(dir, needles) {
  if (!dir || !needles.length) return [];
  let files;
  try { files = readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('.md')); } catch { return []; }
  const out = [];
  for (const f of files) {
    const rel = String(f).split(/[\\/]/).join('/');
    let lines;
    try { lines = readFileSync(join(dir, rel), 'utf8').split(/\r?\n/); } catch { continue; }
    lines.forEach((text, i) => { if (needles.some((n) => text.includes(n))) out.push({ file: `memory/${rel}`, line: i + 1, text }); });
  }
  return out;
}

function git(args, opts = {}) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}

// git grep exits 1 when nothing matches.
function gitGrep(args) {
  try {
    return git(['grep', ...args]);
  } catch (e) {
    if (e.status === 1) return '';
    throw e;
  }
}

function patternArgs(tokens) {
  return tokens.flatMap((t) => ['-e', t]);
}

function main(args) {
  const i = args.indexOf('--since');
  const since = i >= 0 ? args[i + 1] : '14.days';
  if (!since) throw new Error('--since needs a value');
  try { git(['rev-parse', '--is-inside-work-tree']); } catch { console.error('docs-drift: not a git repository'); process.exit(1); }

  const log = git(['log', `--since=${since}`, '-p', '-M', '--format=@@%h', '--no-color', '--', '.']);
  const { removed, moves, env } = parseLog(log);
  const tokens = [...removed.keys()].slice(0, MAX_TOKENS);

  // Still present in a tracked non-Markdown file means not gone.
  const present = new Set(tokens.length
    ? gitGrep(['-F', '-o', '-h', '--no-color', ...patternArgs(tokens), '--', '.', ':!*.md', ':!*.mdx']).split('\n').map((s) => s.trim())
    : []);
  const gone = new Map(tokens.filter((t) => !present.has(t)).map((t) => [t, removed.get(t)]));
  const tracked = git(['ls-files']).split('\n').filter(Boolean);
  const trackedPaths = new Set(tracked);
  const trackedNames = new Set(tracked.map((f) => basename(f)));
  // A path that exists again at HEAD is not gone.
  const live = moves.filter((m) => !trackedPaths.has(m.from));

  const needles = [...gone.keys(), ...live.flatMap((m) => [m.from, basename(m.from)])];
  const docLines = needles.length
    ? gitGrep(['-F', '-n', '--no-color', ...patternArgs(needles), '--', '*.md', '*.mdx', ...HISTORY]).split('\n').filter(Boolean).map((l) => {
      const m = l.replace(/\r$/, '').match(/^(.*?):(\d+):(.*)$/);
      return m && { file: m[1], line: Number(m[2]), text: m[3] };
    }).filter(Boolean)
    : [];
  const root = git(['rev-parse', '--show-toplevel']).trim();
  docLines.push(...memoryLines(memoryDir(root), needles));
  const hits = findHits(docLines, gone, live, trackedNames, env);

  if (args.includes('--json')) { console.log(JSON.stringify({ since, hits }, null, 2)); return; }
  console.log(`docs-drift since ${since}: ${removed.size} removed tokens, ${gone.size} gone, ${live.length} files moved or deleted, ${hits.length} doc lines to check`);
  if (removed.size > MAX_TOKENS) console.log(`(only the first ${MAX_TOKENS} removed tokens checked; narrow --since)`);
  let last = null;
  for (const h of hits) {
    if (h.file !== last) { console.log(`\n${h.file}`); last = h.file; }
    const what = h.kind === 'renamed' ? `${h.token} -> ${h.to}` : `${h.token} (${h.kind})`;
    console.log(`  ${h.line}: ${what}, removed in ${h.sha}\n      ${h.text.trim().slice(0, 160)}`);
  }
}

// realpath: skills are often installed as symlinks, and import.meta.url is the real path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
