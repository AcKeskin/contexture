// node --test skills/rules/test/claude-md-lint.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { lint } from '../claude-md-lint.mjs';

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
