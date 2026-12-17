'use strict';
// node --test scripts/cli-json.test.js
// Every script with --json answers {ok: true, data} or {ok: false, error: {code, message, hint}} (docs/reference.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const run = (script, args, cwd = ROOT) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, script), ...args], { encoding: 'utf8', cwd });
  return { status: r.status, body: JSON.parse(r.stdout) };
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cli-json-'));

test('gate-scan: data on a diff, usage and read errors', () => {
  const dir = tmp();
  const diff = path.join(dir, 'a.diff');
  fs.writeFileSync(diff, 'diff --git a/a.test.js b/a.test.js\n--- a/a.test.js\n+++ b/a.test.js\n@@ -1 +1 @@\n-it("a", () => {})\n+it.skip("a", () => {})\n');
  const ok = run('skills/review/gate-scan.mjs', ['--file', diff, '--json'], dir);
  assert.equal(ok.status, 0);
  assert.equal(ok.body.ok, true);
  assert.equal(ok.body.data.summary.tagged, ok.body.data.tags.length);
  assert.ok(ok.body.data.tags.some((t) => t.tag === 'test-skipped'));
  const usage = run('skills/review/gate-scan.mjs', ['--json']);
  assert.equal(usage.status, 2);
  assert.equal(usage.body.error.code, 'usage');
  assert.match(usage.body.error.hint, /^usage:/);
  const missing = run('skills/review/gate-scan.mjs', ['--file', path.join(dir, 'none.diff'), '--json']);
  assert.deepEqual([missing.status, missing.body.ok, missing.body.error.code], [2, false, 'read']);
});

test('align: findings keep exit 1, a bad file is ok:false', () => {
  const dir = tmp();
  const boxes = path.join(dir, 'boxes.json');
  fs.writeFileSync(boxes, JSON.stringify([{ id: 'a', x: 0, y: 0, w: 10, h: 10 }, { id: 'b', x: 2, y: 40, w: 10, h: 10 }]));
  const r = run('skills/visual/align.mjs', ['--json', boxes]);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.data.boxes, 2);
  assert.equal(r.status, r.body.data.nearMisses.length ? 1 : 0);
  fs.writeFileSync(boxes, '{ nope');
  const bad = run('skills/visual/align.mjs', [boxes, '--json']);
  assert.deepEqual([bad.status, bad.body.ok, bad.body.error.code], [2, false, 'run']);
  assert.equal(run('skills/visual/align.mjs', ['--json']).body.error.code, 'usage');
});

test('claude-md-lint: findings in data, missing folder is ok:false', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), 'Entry point is `src/gone.ts`.\n');
  const r = run('skills/rules/claude-md-lint.mjs', [dir, '--json']);
  assert.equal(r.status, 1);
  assert.deepEqual(r.body.data.files, ['CLAUDE.md']);
  assert.equal(r.body.data.findings[0].kind, 'STALE');
  const gone = run('skills/rules/claude-md-lint.mjs', [path.join(dir, 'nope'), '--json']);
  assert.deepEqual([gone.status, gone.body.error.code], [2, 'read']);
});

test('as-of-check: usage and read errors are ok:false with exit 2', () => {
  const usage = run('skills/memory-audit/as-of-check.mjs', ['--json']);
  assert.deepEqual([usage.status, usage.body.ok, usage.body.error.code], [2, false, 'usage']);
  const missing = run('skills/memory-audit/as-of-check.mjs', [path.join(tmp(), 'none'), '--json']);
  assert.deepEqual([missing.status, missing.body.ok, missing.body.error.code], [2, false, 'read']);
});

test('recompress-check: usage error is ok:false with exit 2', () => {
  const r = run('skills/memory-audit/recompress-check.mjs', ['--json']);
  assert.deepEqual([r.status, r.body.ok, r.body.error.code], [2, false, 'usage']);
});

test('install-check: results array under data', () => {
  const r = run('skills/install-check/install-check.mjs', ['--offline', '--json']);
  assert.equal(r.body.ok, true);
  assert.ok(Array.isArray(r.body.data));
  assert.ok(r.body.data.every((c) => c.status && c.name));
});

test('token-report: no transcripts is ok:false with exit 2', () => {
  const r = run('skills/token-report/token-report.mjs', ['--project', tmp(), '--days', '1', '--json']);
  assert.deepEqual([r.status, r.body.ok, r.body.error.code], [2, false, 'no-transcripts']);
});

test('mcp-tool-cost: usage error is ok:false with exit 2', () => {
  const r = run('scripts/mcp-tool-cost.js', ['--json']);
  assert.deepEqual([r.status, r.body.ok, r.body.error.code], [2, false, 'usage']);
});
