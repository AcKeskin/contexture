// codemap.json (spec §9), the size cap (§6a) and the unchanged-write path (§7),
// end to end on a small fixture project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENGINE = path.join(HERE, '..', 'codemap.mjs');
const HAS_AST = fs.existsSync(path.join(HERE, '..', 'node_modules', 'web-tree-sitter'));

function project(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codemap-json-'));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}

function run(root, ...args) {
  const r = spawnSync(process.execPath, [ENGINE, '--root', root, ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

const FILES = {
  'src/util.ts': '// Math helpers\n\nexport function add(a: number, b: number): number {\n  return a + b;\n}\n\nexport class Counter {\n  count = 0;\n}\n',
  'src/main.ts': "// Entry\nimport { add } from './util';\n\nexport function main(): number {\n  return add(1, 2);\n}\n",
  'test/util.test.ts': "import { add } from '../src/util';\nadd(1, 1);\n",
};

test('codemap.json lists symbols with lines, importers and the tests that reach a file', () => {
  const root = project(FILES);
  run(root);
  const json = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8'));
  const util = json.files['src/util.ts'];
  assert.equal(util.lang, 'ts');
  assert.equal(util.lines, 9);
  assert.match(util.hash, /^[0-9a-f]{16}$/);
  assert.equal(util.purpose, 'Math helpers');
  const add = util.symbols.find((s) => s.name === 'add');
  assert.equal(add.line, 3);
  assert.equal(add.exported, true);
  assert.equal(util.symbols.find((s) => s.name === 'Counter').line, 7);
  assert.deepEqual(util.importedBy, ['src/main.ts', 'test/util.test.ts']);
  assert.deepEqual(util.tests, ['test/util.test.ts']);
  assert.deepEqual(json.files['src/main.ts'].imports, ['src/util.ts']);
  assert.equal(json.files['test/util.test.ts'].isTest, true);
  if (HAS_AST) {
    assert.equal(add.endLine, 5);
    assert.ok(json.calls.some((c) => c.file === 'src/main.ts' && c.caller === 'main' && c.callee === 'add'));
  }
});

// Tokens (chars / 4) of the uncapped codemap.md without the given sections.
function fixedTokens(root, headings) {
  run(root, '--map-tokens', '0');
  const md = fs.readFileSync(path.join(root, '.claude', 'codemap.md'), 'utf8');
  const kept = md.split(/\n(?=## )/).filter((p) => !headings.some((h) => p.startsWith(h + '\n')));
  return Math.ceil(kept.reduce((n, p) => n + p.length + 1, 0) / 4);
}

test('the size cap trims the class graph first and says so', () => {
  const root = project(FILES);
  const budget = fixedTokens(root, ['## Class graph', '## Call sequence', '## Symbol index']);
  const out = run(root, '--map-tokens', String(budget));
  assert.match(out, /trimmed 1 from Class graph/);
  const md = fs.readFileSync(path.join(root, '.claude', 'codemap.md'), 'utf8');
  assert.match(md, /_1 least-imported classes left out to fit the size cap/);
  assert.doesNotMatch(md, /- class: `Counter`/);
  const json = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8'));
  assert.ok(json.classes.some((c) => c.name === 'Counter'));
});

test('a cap smaller than the overview thins everything else and the JSON keeps every file', () => {
  const root = project(FILES);
  const out = run(root, '--map-tokens', '1');
  assert.match(out, /from file listings \(files\)/);
  assert.match(out, /still ~\d+ tokens after trimming everything trimmable/);
  const md = fs.readFileSync(path.join(root, '.claude', 'codemap.md'), 'utf8');
  assert.match(md, /^## Overview$/m);
  assert.doesNotMatch(md, /- class: `Counter`/);
  assert.match(md, /files left out to fit the size cap; \.claude\/codemap\.json lists all/);
  const json = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8'));
  assert.equal(Object.keys(json.files).length, 3);
  // The next run's diff comes from codemap.json, so thinned listings don't count as removed files.
  const again = run(root, '--map-tokens', '1');
  assert.match(again, /- 0 files removed/);
});

test('a nested sub-project is its own module, with its manifest and entry point', () => {
  const root = project({
    ...FILES,
    'tools/cli/package.json': JSON.stringify({ name: 'cli', description: 'Command line front end', main: 'build/index.js' }),
    'tools/cli/tsconfig.json': JSON.stringify({ compilerOptions: { outDir: 'build', rootDir: 'src' } }),
    'tools/cli/src/index.ts': "// CLI entry\nimport { main } from '../../../src/main';\nmain();\n",
    'tools/notes.md': '# Notes\n',
  });
  const out = run(root, '--map-tokens', '0');
  assert.match(out, /modules: 1 nested module folders, sub-projects found by their manifests/);
  const md = fs.readFileSync(path.join(root, '.claude', 'codemap.md'), 'utf8');
  assert.match(md, /### tools\/cli\/\n\*\*Role:\*\* Command line front end\n\*\*Manifest:\*\* `tools\/cli\/package\.json`/);
  assert.match(md, /- `tools\/cli\/src\/index\.ts` — tools\/cli\/package\.json main/);
  assert.match(md, /^## tools\/$/m);
  const json = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8'));
  assert.equal(json.files['tools/cli/src/index.ts'].module, 'tools/cli/');
  assert.equal(json.files['tools/notes.md'].module, 'tools/');
  assert.equal(json.modules['tools/cli/'].manifest, 'tools/cli/package.json');
  assert.deepEqual(json.modules['tools/cli/'].dependsOn, { 'src/': 1 });
});

test('a run with nothing new leaves both files as they were', () => {
  const root = project(FILES);
  run(root);
  const before = fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8');
  assert.match(run(root), /unchanged \.claude\/codemap\.md/);
  assert.equal(fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8'), before);
});

test('a project big enough for parallel parsing gets the same per-file data', () => {
  const files = {};
  for (let i = 0; i < 80; i++) files[`src/m${i}.ts`] = `// Module ${i}\n\nexport function f${i}(): number {\n  return ${i};\n}\n`;
  const root = project(files);
  run(root, '--no-cache');
  const json = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8'));
  for (let i = 0; i < 80; i++) {
    const f = json.files[`src/m${i}.ts`];
    assert.equal(f.purpose, `Module ${i}`);
    assert.deepEqual(f.symbols.map((s) => [s.name, s.line, s.exported]), [[`f${i}`, 3, true]]);
  }
});

test('C++ types carry signatures, enums, interfaces, namespaces and member ownership', { skip: !HAS_AST }, () => {
  const root = project({
    'codec/IEncoder.hpp': [
      'namespace flow::codec {',
      'enum class Preset { Fast, Quality };',
      'class FLOW_API IEncoder {',
      'public:',
      '  virtual ~IEncoder() = default;',
      '  virtual Result<int> configure(const Config& config, int width) = 0;',
      '};',
      'class NvencEncoder : public IEncoder {',
      'public:',
      '  Result<int> configure(const Config& config, int width) override;',
      'private:',
      '  void open();',
      '  int session = 0, retries;',
      '};',
      '}',
    ].join('\n'),
    'stream/StreamHost.hpp': [
      '#include "../codec/IEncoder.hpp"',
      'class RateController;',
      'MACRO_NAMESPACE_BEGIN',
      'enum class Mode {',
      '  LIVE,',
      '  REPLAY',
      '};',
      'class StreamHost : public std::enable_shared_from_this<StreamHost> {',
      '  std::unique_ptr<codec::IEncoder> encoder;',
      '  std::vector<Picture> pool;',
      '  RateController* rate;',
      '  std::shared_ptr<Device> device;',
      '};',
    ].join('\n'),
  });
  run(root);
  const { classes } = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8'));
  const byName = (n) => classes.filter((c) => c.name === n);
  const [iface] = byName('IEncoder');
  assert.equal(iface.kind, 'interface');
  assert.equal(iface.namespace, 'flow::codec');
  assert.deepEqual(iface.signatures, [{ name: 'configure', params: [{ name: 'config', type: 'Config&' }, { name: 'width', type: 'int' }], returns: 'Result<int>', access: 'public', abstract: true }]);
  const [nvenc] = byName('NvencEncoder');
  assert.deepEqual(nvenc.extends, []);
  assert.deepEqual(nvenc.implements, ['IEncoder']);
  assert.deepEqual(nvenc.methods, ['configure']);
  assert.equal(nvenc.signatures.find((s) => s.name === 'open').access, 'private');
  assert.deepEqual(nvenc.fields.map((f) => f.name), ['session', 'retries']);
  assert.deepEqual(byName('Preset')[0].values, ['Fast', 'Quality']);
  assert.deepEqual(byName('Mode')[0].values, ['LIVE', 'REPLAY'], 'last enum value on its own line is not a macro');
  assert.equal(byName('RateController').length, 0, 'a forward declaration is not a type');
  const [host] = byName('StreamHost');
  assert.deepEqual(host.extends, ['enable_shared_from_this']);
  const field = (n) => host.fields.find((f) => f.name === n);
  assert.deepEqual([field('encoder').types, field('encoder').owns], [['IEncoder'], true]);
  assert.deepEqual([field('pool').types, field('pool').owns], [['Picture'], true]);
  assert.deepEqual([field('rate').types, field('rate').owns], [['RateController'], false]);
  assert.deepEqual([field('device').types, field('device').owns], [['Device'], false]);
});

function git(root, args, date) {
  const env = { ...process.env, GIT_AUTHOR_NAME: 'A', GIT_AUTHOR_EMAIL: 'a@x', GIT_COMMITTER_NAME: 'A', GIT_COMMITTER_EMAIL: 'a@x' };
  if (date) Object.assign(env, { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stderr);
}

test('codemap.json carries churn, fix commits, authors and the files that change together', () => {
  const root = project({ 'src/a.ts': 'export const a = 0;\n', 'src/b.ts': 'export const b = 0;\n', 'src/c.ts': 'export const c = 0;\n' });
  git(root, ['init', '-q']);
  const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
  git(root, ['add', '.']);
  git(root, ['commit', '-qm', 'start'], day(200));
  for (let i = 1; i <= 4; i++) {
    fs.appendFileSync(path.join(root, 'src/a.ts'), `export const a${i} = ${i};\n`);
    fs.appendFileSync(path.join(root, 'src/b.ts'), `export const b${i} = ${i};\n`);
    if (i === 1) fs.appendFileSync(path.join(root, 'src/c.ts'), 'export const c1 = 1;\n');
    git(root, ['commit', '-qam', i === 2 ? 'fix: off by one' : `step ${i}`], day(20 - i));
  }
  run(root);
  const json = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8'));
  assert.deepEqual(json.git, { activityDays: 90, historyDays: 365 });
  const a = json.files['src/a.ts'];
  assert.equal(a.commits, 4); // the 200-day-old commit is outside the 90-day window
  assert.equal(a.churn, 5);
  assert.equal(a.fixCommits, 1);
  assert.equal(a.authors, 1);
  assert.deepEqual(a.changesWith, [{ file: 'src/b.ts', together: 5, share: 1 }]);
  assert.equal(json.files['src/c.ts'].changesWith, undefined); // shares 2 commits with a.ts, under the minimum of 3
});

test('an include that matches two files equally gets no edge and is counted', () => {
  const root = project({
    'engine/render/config.h': '#pragma once\nint render_cfg();\n',
    'engine/audio/config.h': '#pragma once\nint audio_cfg();\n',
    'engine/render/draw.cpp': '#include "config.h"\nint draw() { return render_cfg(); }\n',
    'tools/main.cpp': '#include "config.h"\nint main() { return 0; }\n',
  });
  run(root);
  const json = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8'));
  assert.deepEqual(json.files['engine/render/draw.cpp'].imports, ['engine/render/config.h']); // nearest folder wins
  assert.deepEqual(json.files['tools/main.cpp'].imports, []);
  assert.equal(json.ambiguousImports.count, 1);
  assert.deepEqual(json.ambiguousImports.examples[0], { from: 'tools/main.cpp', target: 'config.h', candidates: ['engine/audio/config.h', 'engine/render/config.h'] });
});

test('modules list what changes with them, look-alikes they do not touch, and outside users', () => {
  const root = project({
    'api/server.ts': "import { check } from '../auth/check';\nexport const serve = () => check();\n",
    'auth/check.ts': 'export const check = () => true;\n',
    'oauth/token.ts': 'export const token = () => 1;\n',
    'billing/run.ts': 'export const run = () => 0;\n',
    '.claude/codemap.config.md': '# Codemap config\n\n## Outside consumers\n\n- `billing/run.ts` — Task Scheduler runs it nightly\n- `gone/x.ts` — old cron\n',
  });
  git(root, ['init', '-q']);
  git(root, ['add', '.']);
  git(root, ['commit', '-qm', 'start']);
  for (let i = 1; i <= 3; i++) {
    fs.appendFileSync(path.join(root, 'api/server.ts'), `export const s${i} = ${i};\n`);
    fs.appendFileSync(path.join(root, 'billing/run.ts'), `export const r${i} = ${i};\n`);
    git(root, ['commit', '-qam', `step ${i}`]);
  }
  const log = run(root);
  assert.match(log, /outside consumers not in the map \(## Outside consumers\): gone\/x\.ts/);
  const md = fs.readFileSync(path.join(root, '.claude', 'codemap.md'), 'utf8');
  const block = (m) => md.split(/^### /m).find((b) => b.startsWith(m)) || '';
  assert.match(block('api'), /\*\*Changes with:\*\* billing\/? \(1 file\) — same commits/);
  assert.match(block('billing'), /\*\*Changes with:\*\* api\/? \(1 file\)/);
  assert.match(block('billing'), /\*\*Used from outside:\*\* `billing\/run\.ts` \(Task Scheduler runs it nightly\)/);
  assert.match(block('auth'), /\*\*Not linked to:\*\* oauth\/? — similar name/);
  assert.doesNotMatch(block('api'), /Not linked to/);
  const json = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'codemap.json'), 'utf8'));
  const mod = (name) => json.modules[Object.keys(json.modules).find((k) => k.replace(/\/$/, '') === name)];
  assert.deepEqual(mod('auth').lookAlike.map((m) => m.replace(/\/$/, '')), ['oauth']);
  assert.equal(mod('billing').usedFromOutside[0].who, 'Task Scheduler runs it nightly');
  assert.equal(mod('auth').changesWith, undefined);
});
