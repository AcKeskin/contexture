// node --test skills/review/finding-check.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkFinding, checkAll, lineRange } from './finding-check.mjs';

const CODE = ['function sum(xs) {', '  let total = 0;', '  for (let i = 0; i <= xs.length; i++) {', '    total += xs[i];', '  }', '  return total;', '}'].join('\n');

test('line ranges', () => {
  assert.deepStrictEqual(lineRange('42'), [42, 42]);
  assert.deepStrictEqual(lineRange('42-48'), [42, 48]);
  assert.deepStrictEqual(lineRange(7), [7, 7]);
  assert.strictEqual(lineRange('n/a'), null);
});

test('ok when every quote line sits near the cited line, spaces ignored', () => {
  const f = { quote: 'for (let i = 0;  i <= xs.length; i++) {\n    total += xs[i];', line: '3-4' };
  assert.deepStrictEqual(checkFinding(f, CODE), { status: 'ok' });
});

test('moved when the code is there but far from the cited line', () => {
  const f = { quote: 'return total;', line: '40' };
  assert.deepStrictEqual(checkFinding(f, CODE), { status: 'moved', found: 6 });
});

test('missing names the quote line not in the file', () => {
  const f = { quote: 'total += xs[i];\nreturn total + 1;', line: '4' };
  assert.deepStrictEqual(checkFinding(f, CODE), { status: 'missing', lost: 'return total + 1;' });
});

test('no-quote and no-file', () => {
  assert.deepStrictEqual(checkFinding({ quote: '  \n', line: '1' }, CODE), { status: 'no-quote' });
  assert.deepStrictEqual(checkFinding({ quote: 'x', line: '1' }, null), { status: 'no-file' });
});

test('reads a file at a git ref', () => {
  const dir = mkdtempSync(join(tmpdir(), 'finding-check-'));
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: 'ignore' });
  git('init', '-q');
  writeFileSync(join(dir, 'sum.js'), CODE);
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'one');
  writeFileSync(join(dir, 'sum.js'), 'changed\n');
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    const [atHead] = checkAll([{ id: 'F1', file: 'sum.js', line: '6', quote: 'return total;' }], { ref: 'HEAD' });
    const [onDisk] = checkAll([{ id: 'F1', file: 'sum.js', line: '6', quote: 'return total;' }]);
    assert.strictEqual(atHead.status, 'ok');
    assert.strictEqual(onDisk.status, 'missing');
  } finally {
    process.chdir(cwd);
  }
});
