// node --test skills/rules/test/claude-md-lint.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lint, ruleLines } from '../claude-md-lint.mjs';

const CLI = fileURLToPath(new URL('../claude-md-lint.mjs', import.meta.url));

function project(files) {
  const root = mkdtempSync(join(tmpdir(), 'md-lint-'));
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(join(root, p, '..'), { recursive: true });
    writeFileSync(join(root, p), text);
  }
  return root;
}

test('stale paths, broken links and checkable rules', () => {
  const root = project({
    'src/app.ts': '',
    'docs/setup.md': '',
    'CLAUDE.md': [
      '# Project',
      'Entry point is `src/app.ts`, config in `src/config.ts`.',
      'See [setup](docs/setup.md#install) and [deploy](docs/deploy.md).',
      'Read `.claude/architecture.md` if present.',
      'Branches look like `feat/short-name`; the repo is `acme/shop`.',
      '- Always use `pnpm`, never `npm install`.',
      '- Keep functions small.',
      '```',
      'cat `src/missing.ts`',
      '```',
      'Links out: [docs](https://example.com/x).',
    ].join('\n'),
    'api/AGENTS.md': 'Handlers live in `./handlers/` and `src/app.ts`.',
  });
  try {
    const got = lint(root).map((f) => `${f.kind} ${f.file}:${f.n} ${f.kind === 'CHECKABLE' ? '' : f.detail}`.trim());
    assert.deepEqual(got.sort(), [
      'CHECKABLE CLAUDE.md:6',
      'LINK CLAUDE.md:3 docs/deploy.md',
      'STALE CLAUDE.md:2 src/config.ts',
      'STALE api/AGENTS.md:1 ./handlers/',
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('node_modules and .claude/CLAUDE.md', () => {
  const root = project({ 'node_modules/x/CLAUDE.md': '`a/b.js`', '.claude/CLAUDE.md': '`lib/gone.js`' });
  try {
    assert.deepEqual(lint(root).map((f) => f.file), [join('.claude', 'CLAUDE.md')]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a link with a bare % does not crash the run', () => {
  const root = project({ '50%off.md': '', 'CLAUDE.md': 'See [sale](50%off.md) and [old](100%gone.md).' });
  try {
    assert.deepEqual(lint(root).map((f) => `${f.kind} ${f.detail}`), ['LINK 100%gone.md']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('--rules lists bullets and order lines, not code or headings', () => {
  const root = project({ 'CLAUDE.md': ['# Rules', '- Keep functions small.', 'Never push to main.', 'Some prose here.', '```', '- not a rule', '```', '2. Run `npm test` first.', '- <!-- id: x --> Tagged.'].join('\n') });
  try {
    const got = ruleLines(join(root, 'CLAUDE.md'), root).map((r) => `${r.n} ${r.chars} ${r.detail}`);
    assert.deepEqual(got, ['2 21 Keep functions small.', '3 19 Never push to main.', '8 21 Run `npm test` first.', '9 7 Tagged.']);
    const out = execFileSync(process.execPath, [CLI, join(root, 'CLAUDE.md'), '--rules'], { encoding: 'utf8' });
    assert.match(out, /^CLAUDE\.md:2 \(21\) Keep functions small\./m);
    assert.match(out, /4 rule lines, 68 chars in 1 files/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
