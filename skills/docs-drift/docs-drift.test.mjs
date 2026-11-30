// node --test skills/docs-drift/docs-drift.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { findHits, mentions, parseLog } from './docs-drift.mjs';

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
