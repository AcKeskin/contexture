// node --test skills/execute/test/check-run.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { segments, masks, run, NOT_PROOF } from '../check-run.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'check-run.mjs');
const cli = (cmd) => spawnSync(process.execPath, [SCRIPT, '--', cmd], { encoding: 'utf8' });

test('segments split at top-level operators only', () => {
  assert.deepEqual(segments('npm test | tail -20').map((s) => s.op), ['|', null]);
  assert.deepEqual(segments('echo "a | b; c" && grep \'x||y\' f').map((s) => s.text), ['echo "a | b; c"', "grep 'x||y' f"]);
  assert.equal(segments('x=$(git diff | wc -l); test $x -gt 0').length, 2);
  assert.equal(segments('cmd 2>&1 | tee log').length, 2);
});

test('masks: || true, trailing no-op, set +e; real checks are clean', () => {
  assert.match(masks('npm test || true')[0], /\|\| true/);
  assert.match(masks('pytest -q || echo "flaky"')[0], /\|\| echo/);
  assert.match(masks('cargo test; exit 0')[0], /exit 0/);
  assert.match(masks('set +e; make test')[0], /set \+e/);
  assert.deepEqual(masks('npm test | tail -20'), [], 'a pipe is fixed by pipefail, not a mask');
  assert.deepEqual(masks('npm ci && npm test'), []);
  assert.deepEqual(masks('make build || make clean-build'), [], '|| with a real command is a fallback, not a mask');
});

test('masks inside ( ) or behind a comment; bare exit and quoted set +e are not masks', () => {
  for (const c of ['(npm test || true)', 'npm test || true # flaky', 'npm test || /bin/true', 'set +o pipefail; npm test | tail -1']) {
    assert.equal(masks(c).length, 1, c);
  }
  for (const c of ['npm test || exit', 'npm test; exit', 'echo "set +e" && npm test', 'npm test # all']) {
    assert.deepEqual(masks(c), [], c);
  }
});

test('a failure before a pipe fails the run (pipefail)', () => {
  const r = run('false | tail -1');
  assert.notEqual(r.status, 0);
  assert.equal(r.pipefail, true);
  assert.notEqual(cli('false | tail -1').status, 0);
});

test('a masked pass exits 3, NOT PROOF; a clean pass exits 0', () => {
  const masked = cli('false || true');
  assert.equal(masked.status, NOT_PROOF);
  assert.match(masked.stdout, /NOT PROOF/);
  const clean = cli('echo ok');
  assert.equal(clean.status, 0);
  assert.match(clean.stdout, /check-run: exit 0/);
  assert.equal(cli('exit 7').status, 7, 'own exit code passes through');
});

// --- test counts ---------------------------------------------------------------------------
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync as readFile } from 'node:fs';
import { tmpdir } from 'node:os';
import { testCounts, compareCounts } from '../check-run.mjs';

test('test counts are read from each runner summary', () => {
  const cases = {
    'node-test': ['# tests 12\n# suites 0\n# pass 10\n# fail 1\n# cancelled 0\n# skipped 1\n# todo 0', [10, 1, 1]],
    jest: ['Test Suites: 1 failed, 3 passed, 4 total\nTests:       2 failed, 1 skipped, 40 passed, 43 total\nSnapshots: 0 total', [40, 2, 1]],
    vitest: [' Test Files  3 passed (3)\n      Tests  40 passed | 2 skipped (42)\n   Start at  10:00:00', [40, 0, 2]],
    pytest: ['....\n======= 1 failed, 40 passed, 2 skipped, 1 xfailed in 1.20s =======', [40, 1, 3]],
    mocha: ['  40 passing (2s)\n  2 pending\n  1 failing', [40, 1, 2]],
    cargo: ['test result: ok. 30 passed; 0 failed; 1 ignored; 0 measured\ntest result: ok. 10 passed; 1 failed; 0 ignored;', [40, 1, 1]],
    go: ['=== RUN   TestA\n--- PASS: TestA (0.00s)\n--- FAIL: TestB (0.00s)\n--- SKIP: TestC (0.00s)', [1, 1, 1]],
    dotnet: ['Passed!  - Failed:     0, Passed:    40, Skipped:     1, Total:    41, Duration: 1 s', [40, 0, 1]],
  };
  for (const [runner, [out, [passed, failed, skipped]]] of Object.entries(cases)) {
    assert.deepEqual(testCounts(out), { runner, passed, failed, skipped }, runner);
  }
  assert.equal(testCounts('Build succeeded.\n0 Warning(s)'), null, 'no summary, no count');
});

test('node spec reporter and pytest errors are counted', () => {
  const spec = 'ℹ tests 3\nℹ suites 0\nℹ pass 2\nℹ fail 1\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 50';
  assert.deepEqual(testCounts(spec), { runner: 'node-test', passed: 2, failed: 1, skipped: 0 });
  assert.deepEqual(testCounts('==== 2 errors in 0.12s ===='), { runner: 'pytest', passed: 0, failed: 2, skipped: 0 });
  assert.deepEqual(testCounts('==== 3 passed, 1 error in 0.12s ===='), { runner: 'pytest', passed: 3, failed: 1, skipped: 0 });
});

test('counts compare with the last run of the same command, inside .git, and never judge', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-run-'));
  spawnSync('git', ['init', '-q'], { cwd: dir });
  const cmd = 'npm test';
  assert.match(compareCounts(cmd, { runner: 'jest', passed: 45, failed: 0, skipped: 0 }, dir), /first run of this command/);
  const line = compareCounts(cmd, { runner: 'jest', passed: 41, failed: 0, skipped: 2 }, dir);
  assert.match(line, /41 passed.*last run: 45 passed.*4 fewer ran, 2 more skipped/);
  assert.match(line, /on purpose; say which/);
  assert.match(compareCounts(cmd, { runner: 'jest', passed: 41, failed: 0, skipped: 2 }, dir), /\(same\)$/);
  assert.match(compareCounts('npm test -- -t auth', { runner: 'jest', passed: 3, failed: 0, skipped: 0 }, dir), /first run/, 'a scoped command is its own key');
  const ledger = JSON.parse(readFile(join(dir, '.git', 'contexture-test-counts.json'), 'utf8'));
  assert.equal(ledger['npm test'].passed, 41);
});

test('fewer tests never change the exit code', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-run-'));
  spawnSync('git', ['init', '-q'], { cwd: dir });
  const go = (n) => {
    writeFileSync(join(dir, 'out.txt'), `# pass ${n}\n# fail 0\n`);
    return spawnSync(process.execPath, [SCRIPT, '--cwd', dir, '--', 'cat out.txt'], { encoding: 'utf8' });
  };
  assert.equal(go(5).status, 0);
  const second = go(3);
  assert.equal(second.status, 0);
  assert.match(second.stdout, /2 fewer ran/);
});

test('a ledger that cannot be read or written never changes the exit code', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-run-'));
  spawnSync('git', ['init', '-q'], { cwd: dir });
  mkdirSync(join(dir, '.git', 'contexture-test-counts.json'));
  writeFileSync(join(dir, 'out.txt'), '# pass 5\n# fail 0\n');
  const go = (cmd) => spawnSync(process.execPath, [SCRIPT, '--cwd', dir, '--', cmd], { encoding: 'utf8' });
  const pass = go('cat out.txt');
  assert.equal(pass.status, 0, pass.stderr);
  assert.match(pass.stdout, /5 passed/);
  const masked = go('cat out.txt || true');
  assert.equal(masked.status, NOT_PROOF, masked.stderr);
  assert.match(masked.stdout, /NOT PROOF/);
});
