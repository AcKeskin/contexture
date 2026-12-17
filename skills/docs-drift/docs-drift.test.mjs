// node --test skills/docs-drift/docs-drift.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { findHits, memoryDir, memoryLines, mentions, parseLog } from './docs-drift.mjs';

const SCRIPT = fileURLToPath(new URL('./docs-drift.mjs', import.meta.url));

const LOG = [
  '@@abc1234',
  'diff --git a/cli.mjs b/cli.mjs',
  '--- a/cli.mjs',
  '+++ b/cli.mjs',
  "-  if (args.includes('--old-flag')) run();",
  "-export function oldHelper() {}",
  "+  if (args.includes('--new-flag')) run();",
  '-  console.log("--help --json");',
  'diff --git a/README.md b/README.md',
  '--- a/README.md',
  '+++ b/README.md',
  '-Use --doc-only-flag here.',
  '@@def5678',
  'diff --git a/a.js b/b.js',
  'similarity index 90%',
  'rename from lib/a.js',
  'rename to lib/b.js',
  'diff --git a/gone.py b/gone.py',
  'deleted file mode 100644',
  '--- a/tools/gone.py',
  '+++ /dev/null',
  '-parser.add_argument("--in-deleted-file")',
  'diff --git a/data.json b/data.json',
  '--- a/data.json',
  '+++ b/data.json',
  '-  "cmd": "x --in-data-file"',
].join('\n');

test('parseLog: tokens from removed code lines only, plus renames and deletes', () => {
  const { removed, moves } = parseLog(LOG);
  assert.deepEqual([...removed.entries()], [['--old-flag', 'abc1234'], ['oldHelper', 'abc1234']]);
  assert.deepEqual(moves, [{ from: 'lib/a.js', to: 'lib/b.js', sha: 'def5678' }, { from: 'tools/gone.py', to: null, sha: 'def5678' }]);
});

test('mentions is word-bounded', () => {
  assert.ok(mentions('run `tool --old-flag x`', '--old-flag'));
  assert.ok(!mentions('run --old-flag-two', '--old-flag'));
  assert.ok(!mentions('call oldHelperX()', 'oldHelper'));
  assert.ok(mentions('see lib/a.js.', 'lib/a.js'));
});

test('findHits: bare names only when no tracked file keeps that name', () => {
  const docs = [
    { file: 'README.md', line: 3, text: 'Pass --old-flag to skip.' },
    { file: 'docs/x.md', line: 9, text: 'Open a.js or SKILL.md.' },
  ];
  const moves = [{ from: 'lib/a.js', to: 'lib/b.js', sha: 's1' }, { from: 'skills/x/SKILL.md', to: null, sha: 's2' }];
  const hits = findHits(docs, new Map([['--old-flag', 'abc']]), moves, new Set(['SKILL.md']));
  assert.deepEqual(hits.map((h) => [h.file, h.token, h.kind]), [['README.md', '--old-flag', 'flag'], ['docs/x.md', 'lib/a.js', 'renamed']]);
});

test('CLI on a real repo: flag removed from code, still in docs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-drift-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, stdio: 'pipe' }).toString();
  try {
    git('init', '-q');
    mkdirSync(join(dir, 'lib'));
    writeFileSync(join(dir, 'cli.mjs'), "if (process.argv.includes('--fast-mode')) go();\nif (process.argv.includes('--keep-me')) go();\n");
    writeFileSync(join(dir, 'lib', 'parse-args.js'), 'module.exports = 1;\n');
    writeFileSync(join(dir, 'README.md'), 'Run with --fast-mode or --keep-me.\r\nSee lib/parse-args.js.\r\n');
    writeFileSync(join(dir, 'CHANGELOG.md'), '- added --fast-mode\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'one');
    writeFileSync(join(dir, 'cli.mjs'), "if (process.argv.includes('--keep-me')) go();\n");
    git('mv', 'lib/parse-args.js', 'lib/args.js');
    git('add', '-A');
    git('commit', '-q', '-m', 'two');
    const out = execFileSync(process.execPath, [SCRIPT, '--since', '1.year'], { cwd: dir }).toString();
    assert.match(out, /1 gone/);
    assert.match(out, /README\.md\n  1: --fast-mode \(flag\), removed in [0-9a-f]+/);
    assert.match(out, /2: lib\/parse-args\.js -> lib\/args\.js/);
    assert.doesNotMatch(out, /--keep-me \(flag\)/);
    assert.doesNotMatch(out, /CHANGELOG/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parseLog: a removed "-- " line inside a hunk is not a file header', () => {
  const { removed } = parseLog([
    '@@abc1234',
    'diff --git a/db.sql.sh b/db.sql.sh',
    '--- a/db.sql.sh',
    '+++ b/db.sql.sh',
    '@@ -1,3 +0,0 @@',
    '--- old comment',
    '-run --after-comment',
    '-run --last-flag',
  ].join('\n'));
  assert.deepEqual([...removed.keys()], ['--after-comment', '--last-flag']);
});

test('parseLog: env var names read by code', () => {
  const { removed, env } = parseLog([
    '@@abc1234',
    'diff --git a/a.js b/a.js',
    '--- a/a.js',
    '+++ b/a.js',
    '@@ -1,8 +0,0 @@',
    '-const a = process.env.API_TOKEN;',
    "-const b = process.env['OLD_HOST'];",
    "-x = os.environ.get('PY_FLAG')",
    '-y = os.getenv("PY_OTHER")',
    '-let z = env::var("RUST_KEY");',
    '-var w = Environment.GetEnvironmentVariable("CS_KEY");',
    '-$v = $env:PS_KEY',
    '-const lower = process.env.path;',
  ].join('\n'));
  assert.deepEqual([...env], ['API_TOKEN', 'OLD_HOST', 'PY_FLAG', 'PY_OTHER', 'RUST_KEY', 'CS_KEY', 'PS_KEY']);
  assert.ok(removed.has('API_TOKEN'));
  const hits = findHits([{ file: 'README.md', line: 1, text: 'Set API_TOKEN first.' }], new Map([['API_TOKEN', 'abc']]), [], new Set(), env);
  assert.equal(hits[0].kind, 'env');
});

test('memoryDir + memoryLines: finds the project memory folder and its lines', () => {
  const home = mkdtempSync(join(tmpdir(), 'docs-drift-home-'));
  try {
    const mem = join(home, '.claude', 'projects', '-Work-My-Repo', 'memory');
    mkdirSync(join(mem, 'lessons'), { recursive: true });
    writeFileSync(join(mem, 'lessons', 'x.md'), 'a\r\nset OLD_HOST before run\n');
    writeFileSync(join(mem, 'y.txt'), 'OLD_HOST\n');
    assert.equal(memoryDir('/work/my-repo', home), mem);
    assert.equal(memoryDir('/elsewhere', home), null);
    assert.deepEqual(memoryLines(mem, ['OLD_HOST']), [{ file: 'memory/lessons/x.md', line: 2, text: 'set OLD_HOST before run' }]);
    assert.deepEqual(memoryLines(null, ['OLD_HOST']), []);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('CLI: removed env var still in docs and memory; one kept in .env.example is not gone', () => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-drift-'));
  const home = mkdtempSync(join(tmpdir(), 'docs-drift-home-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, stdio: 'pipe' }).toString();
  try {
    git('init', '-q');
    writeFileSync(join(dir, 'app.js'), 'const a = process.env.OLD_HOST;\nconst b = process.env.KEPT_KEY;\n');
    writeFileSync(join(dir, '.env.example'), 'KEPT_KEY=\n');
    writeFileSync(join(dir, 'README.md'), 'Set OLD_HOST and KEPT_KEY.\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'one');
    writeFileSync(join(dir, 'app.js'), 'const a = 1;\n');
    git('commit', '-q', '-am', 'two');
    const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: dir }).toString().trim();
    const mem = join(home, '.claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'), 'memory');
    mkdirSync(mem, { recursive: true });
    writeFileSync(join(mem, 'deploy.md'), '---\nname: deploy\n---\nExport OLD_HOST first.\n');
    const out = execFileSync(process.execPath, [SCRIPT, '--since', '1.year'], { cwd: dir, env: { ...process.env, HOME: home, USERPROFILE: home } }).toString();
    assert.match(out, /README\.md\n  1: OLD_HOST \(env\)/);
    assert.match(out, /memory\/deploy\.md\n  4: OLD_HOST \(env\)/);
    assert.doesNotMatch(out, /KEPT_KEY \(env\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  }
});
