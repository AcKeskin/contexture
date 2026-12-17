// node --test skills/memory-audit/as-of-check.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { asOf, namedPaths } from './as-of-check.mjs';

const SCRIPT = fileURLToPath(new URL('./as-of-check.mjs', import.meta.url));

test('asOf reads the frontmatter sha only', () => {
  assert.equal(asOf('---\r\nname: x\r\nas_of: "abc1234"\r\n---\nbody'), 'abc1234');
  assert.equal(asOf('---\nname: x\n---\nas_of: abc1234'), null);
  assert.equal(asOf('no frontmatter'), null);
});

test('namedPaths matches whole paths only', () => {
  const tracked = ['src/a.js', 'src/a.json', 'lib/b.md'];
  assert.deepEqual(namedPaths('See `src/a.js`. Not lib/b.mdx or xsrc/a.json.', tracked), ['src/a.js']);
  assert.deepEqual(namedPaths('end with lib/b.md.', tracked), ['lib/b.md']);
});

test('CLI: flags a memory whose named file changed, not one whose files did not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'as-of-'));
  const mem = mkdtempSync(join(tmpdir(), 'as-of-mem-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, stdio: 'pipe' }).toString().trim();
  try {
    git('init', '-q');
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'pay.js'), 'v1\n');
    writeFileSync(join(dir, 'src', 'keep.js'), 'v1\n');
    writeFileSync(join(dir, 'src', 'old.js'), 'v1\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'one');
    const sha = git('rev-parse', '--short', 'HEAD');
    writeFileSync(join(dir, 'src', 'pay.js'), 'v2\n');
    git('rm', '-q', 'src/old.js');
    git('commit', '-q', '-am', 'two');
    mkdirSync(join(mem, 'lessons'));
    writeFileSync(join(mem, 'lessons', 'pay.md'), `---\nname: pay\nas_of: ${sha}\n---\nRetry lives in src/pay.js; src/old.js and src/keep.js too.\n`);
    writeFileSync(join(mem, 'keep.md'), `---\nname: keep\nas_of: ${sha}\n---\nsrc/keep.js is fine.\n`);
    writeFileSync(join(mem, 'none.md'), '---\nname: none\n---\nsrc/pay.js\n');
    writeFileSync(join(mem, 'other.md'), '---\nname: other\nas_of: deadbeef\n---\nsrc/pay.js\n');
    const { ok, data: out } = JSON.parse(execFileSync(process.execPath, [SCRIPT, mem, '--json'], { cwd: dir }).toString());
    assert.equal(ok, true);
    assert.deepEqual(out.results, [{ file: 'lessons/pay.md', as_of: sha, commits: 1, changed: [{ path: 'src/old.js', status: 'deleted' }, { path: 'src/pay.js', status: 'changed' }] }]);
    assert.deepEqual(out.skipped, [{ file: 'other.md', as_of: 'deadbeef' }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(mem, { recursive: true, force: true });
  }
});
