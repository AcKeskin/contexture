// node --test skills/memory-audit/recompress-check.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from './recompress-check.mjs';

const SCRIPT = fileURLToPath(new URL('./recompress-check.mjs', import.meta.url));
const FM = '---\nname: repro-first\ndescription: Instrument a failing seam before guessing at the cause\ntype: feedback\n---\n';
const BEFORE = FM + `
## Rule

When a bug reproduces but static reading says the code is correct, you should add a
targeted log at the failing seam and measure what the live code does. Do not restart
the server more than 2 times before that. See \`hooks/loop-guard.js\` and
skills/review/checks.md, and https://example.com/postmortem for the incident on 2026-11-18.

\`\`\`sh
node hooks/loop-guard.js --dry-run
\`\`\`

**Why:** It turned out that we sent the user on restarts that could not help.
`;
const GOOD = FM + `
## Rule

Bug reproduces, code reads correct → log at failing seam, measure live. Don't restart server >2 times first. See \`hooks/loop-guard.js\`, checks.md, https://example.com/postmortem (2026-11-18).

\`\`\`sh
node hooks/loop-guard.js --dry-run
\`\`\`
`;

const names = (r, status) => r.results.filter((x) => x.status === status).map((x) => x.name);

test('a good recompression passes', () => {
  const r = check(BEFORE, GOOD);
  assert.equal(r.ok, true, JSON.stringify(r.results));
  assert.ok(r.tokens.after < r.tokens.before);
  assert.deepEqual(names(r, 'FAIL'), []);
});

test('not smaller fails', () => {
  assert.deepEqual(names(check(GOOD, GOOD + ' '), 'FAIL'), ['size']);
});

test('frontmatter change fails', () => {
  assert.ok(names(check(BEFORE, GOOD.replace('Instrument a failing seam', 'instr seam')), 'FAIL').includes('frontmatter'));
});

test('changed code block, missing inline code, url, path, number fail', () => {
  assert.ok(names(check(BEFORE, GOOD.replace('--dry-run\n```', '--dry\n```')), 'FAIL').includes('code-blocks'));
  assert.ok(names(check(BEFORE, GOOD.replace('`hooks/loop-guard.js`', 'loop guard')), 'FAIL').includes('inline-code'));
  assert.ok(names(check(BEFORE, GOOD.replace('https://example.com/postmortem', 'the postmortem')), 'FAIL').includes('urls'));
  assert.ok(names(check(BEFORE, GOOD.replace('checks.md', 'the checks')), 'FAIL').includes('paths'));
  const r = check(BEFORE, GOOD.replace('>2 times', 'often'));
  assert.ok(names(r, 'FAIL').includes('numbers'));
  assert.match(r.results.find((x) => x.name === 'numbers').detail, /missing: 2\b/);
});

test('a basename keeps a path', () => {
  assert.ok(!names(check(BEFORE, GOOD), 'FAIL').includes('paths'));
});

test('lost heading and lost negation warn, not fail', () => {
  const r = check(BEFORE, GOOD.replace('## Rule\n', '').replace("Don't restart", 'Restart'));
  assert.equal(r.ok, true);
  assert.deepEqual(names(r, 'WARN').sort(), ['headings', 'negations']);
});

test('CLI: exit codes and --json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'recompress-'));
  const [b, g, bad] = ['b.md', 'g.md', 'bad.md'].map((f) => join(dir, f));
  writeFileSync(b, BEFORE);
  writeFileSync(g, GOOD);
  writeFileSync(bad, GOOD.replace('https://example.com/postmortem', ''));
  assert.match(execFileSync(process.execPath, [SCRIPT, b, g], { encoding: 'utf8' }), /^PASS/);
  let e;
  try { execFileSync(process.execPath, [SCRIPT, b, bad], { encoding: 'utf8' }); } catch (x) { e = x; }
  assert.equal(e.status, 1);
  assert.match(e.stdout, /FAIL urls/);
  const j = JSON.parse(execFileSync(process.execPath, [SCRIPT, b, g, '--json'], { encoding: 'utf8' }));
  assert.equal(j.ok, true);
  assert.equal(j.data.ok, true);
  try { execFileSync(process.execPath, [SCRIPT, b, '--json'], { encoding: 'utf8' }); } catch (x) { e = x; }
  assert.equal(e.status, 2);
  assert.equal(JSON.parse(e.stdout).error.code, 'usage');
});

test('CRLF to LF alone is not smaller', () => {
  assert.deepEqual(names(check(BEFORE.replace(/\n/g, '\r\n'), BEFORE), 'FAIL'), ['size']);
});

test('a lost Windows path fails', () => {
  const before = FM + 'Resume lives in D:\\Personal\\CV and C:\\tools\\x.md, read it first.\n';
  const r = check(before, FM + 'CV in D:\\Personal\\CV, read first.\n');
  assert.deepEqual(names(r, 'FAIL'), ['paths']);
  assert.match(r.results[0].detail, /C:\\tools\\x\.md/);
});
