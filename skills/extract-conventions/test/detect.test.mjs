// Tests for detect.mjs recent shifts. Run: node --test skills/extract-conventions/test/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { recentShifts } from '../detect.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'detect.mjs');
const OLD = (i) => `public class Old${i}\n{\n    private int m_count;\n    private int m_total;\n}\n`;
const NEW = (i) => `public class New${i}\n{\n    private int _count;\n    private int _total;\n}\n`;

function write(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'detect-'));
  for (const [rel, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, rel), text);
  return dir;
}

test('a style only the recently changed files use is reported as a shift', () => {
  const files = {};
  for (let i = 0; i < 6; i++) files[`Old${i}.cs`] = OLD(i);
  for (let i = 0; i < 3; i++) files[`New${i}.cs`] = NEW(i);
  const dir = write(files);
  const all = Object.keys(files).map((f) => path.join(dir, f));
  const recent = new Set(all.filter((f) => path.basename(f).startsWith('New')));
  const shifts = recentShifts(all, recent);
  assert.deepEqual(shifts.map((s) => [s.axis, s.dominant, s.recent]), [['prefix:fields', 'm_', '_']]);
  assert.equal(shifts[0].recentFiles, 3);
});

test('no shift when too few files changed recently or they match the whole', () => {
  const files = {};
  for (let i = 0; i < 6; i++) files[`Old${i}.cs`] = OLD(i);
  files['New0.cs'] = NEW(0);
  const dir = write(files);
  const all = Object.keys(files).map((f) => path.join(dir, f));
  assert.deepEqual(recentShifts(all, new Set([path.join(dir, 'New0.cs')])), []);
  assert.deepEqual(recentShifts(all, new Set(all.slice(0, 4))), []);
});

test('the CLI runs through a symlink and checks git history with --recent-days', () => {
  const files = {};
  for (let i = 0; i < 6; i++) files[`Old${i}.cs`] = OLD(i);
  const dir = write(files);
  const env = { ...process.env, GIT_AUTHOR_NAME: 'A', GIT_AUTHOR_EMAIL: 'a@x', GIT_COMMITTER_NAME: 'A', GIT_COMMITTER_EMAIL: 'a@x' };
  const git = (extra, ...a) => assert.equal(spawnSync('git', ['-C', dir, ...a], { env: { ...env, ...extra } }).status, 0);
  const old = new Date(Date.now() - 400 * 86400000).toISOString();
  git({}, 'init', '-q');
  git({}, 'add', '.');
  git({ GIT_AUTHOR_DATE: old, GIT_COMMITTER_DATE: old }, 'commit', '-qm', 'old');
  for (let i = 0; i < 3; i++) fs.writeFileSync(path.join(dir, `New${i}.cs`), NEW(i));
  git({}, 'add', '.');
  git({}, 'commit', '-qm', 'new');
  const link = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'detect-link-')), 'detect.mjs');
  fs.symlinkSync(SCRIPT, link);
  const r = spawnSync(process.execPath, [link, '--recent-days', '30', '--dir', dir], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.deepEqual(report.recentShifts.map((s) => [s.axis, s.recent]), [['prefix:fields', '_']]);
});
