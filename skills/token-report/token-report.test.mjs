// node --test skills/token-report/token-report.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { installedSkills, projectSlug, render, report, shapeOf } from './token-report.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'token-report-'));
const SCRIPT = fileURLToPath(new URL('./token-report.mjs', import.meta.url));

const asst = (id, usage, content) => JSON.stringify({ type: 'assistant', message: { id, usage, content } });
const user = (content) => JSON.stringify({ type: 'user', message: { content } });
const use = (id, name, input) => ({ type: 'tool_use', id, name, input });
const result = (id, text) => ({ type: 'tool_result', tool_use_id: id, content: text });

function fixture() {
  const home = tmp();
  const project = join(home, 'work', 'app');
  mkdirSync(project, { recursive: true });
  const dir = join(home, '.claude', 'projects', projectSlug(project));
  mkdirSync(join(dir, 's1', 'subagents'), { recursive: true });
  const u1 = { input_tokens: 5, cache_creation_input_tokens: 30000, cache_read_input_tokens: 10000, output_tokens: 50 };
  const u2 = { input_tokens: 1, cache_creation_input_tokens: 500, cache_read_input_tokens: 40000, output_tokens: 80 };
  writeFileSync(join(dir, 's1.jsonl'), [
    user('<command-name>/review</command-name> go'),
    asst('m1', u1, [use('t1', 'Bash', { command: 'cd api && npm test -- --watch=false' })]),
    asst('m1', u1, [use('t2', 'Read', { file_path: '/p/a.ts' })]),
    user([result('t1', 'x'.repeat(4000)), result('t2', 'y'.repeat(800))]),
    asst('m2', u2, [use('t3', 'Read', { file_path: '/p/a.ts' }), use('t4', 'Skill', { skill: 'contexture:capture' })]),
    user([result('t3', 'y'.repeat(800)), result('t4', 'ok')]),
    'not json',
  ].join('\n'));
  writeFileSync(join(dir, 's2.jsonl'), [
    asst('m3', { input_tokens: 2, cache_creation_input_tokens: 20000, cache_read_input_tokens: 30000, output_tokens: 10 }, [use('t5', 'mcp__memory__memory_read', {})]),
    user([result('t5', [{ type: 'text', text: 'z'.repeat(400) }, { type: 'image' }])]),
  ].join('\n'));
  writeFileSync(join(dir, 's1', 'subagents', 'agent-1.jsonl'), asst('m4', { input_tokens: 1, cache_creation_input_tokens: 9000, cache_read_input_tokens: 0, output_tokens: 5 }, [use('t6', 'Read', { file_path: 'C:\\Users\\a\\.claude\\skills\\tdd\\SKILL.md' })]));
  const skills = join(home, 'skills');
  for (const [name, fm] of [['review', ''], ['capture', ''], ['spec', ''], ['tdd', ''], ['rules', 'disable-model-invocation: true\n']]) {
    mkdirSync(join(skills, name), { recursive: true });
    writeFileSync(join(skills, name, 'SKILL.md'), `---\nname: ${name}\ndescription: "Does ${name} things."\n${fm}---\n# ${name}\n`);
  }
  writeFileSync(join(project, 'CLAUDE.md'), 'c'.repeat(2000));
  return { home, project, skills };
}

test('shape of a call', () => {
  assert.equal(shapeOf('Bash', { command: 'cd api && npm test -- -x' }), 'Bash: npm test');
  assert.equal(shapeOf('Bash', { command: 'FOO=1 git diff HEAD' }), 'Bash: git diff');
  assert.equal(shapeOf('Bash', { command: '/usr/bin/grep -rn x .' }), 'Bash: grep');
  assert.equal(shapeOf('Bash', { command: 'npm --version' }), 'Bash: npm');
  assert.equal(shapeOf('Read', { file_path: '/a/b.test.ts' }), 'Read: *.ts');
  assert.equal(shapeOf('Read', { file_path: '/a/Makefile' }), 'Read: *(no ext)');
  assert.equal(shapeOf('mcp__x__y', {}), 'mcp__x__y');
});

test('project slug matches Claude Code folder names', () => {
  assert.equal(projectSlug('/tmp/claude-0/cc-test'), '-tmp-claude-0-cc-test');
});

test('report: usage once per message, start-up, tool shapes, rereads, skills, CLAUDE.md', () => {
  const f = fixture();
  const r = report({ project: f.project, home: f.home, env: {}, days: 14, top: 10, skillDirs: [f.skills] });
  const d = r.data;
  assert.equal(d.sessions, 2);
  assert.equal(d.subagentRuns, 1);
  assert.deepEqual(d.usage, { input: 9, cacheWrite: 59500, cacheRead: 80000, output: 145, requests: 4 });
  assert.deepEqual(d.startup, { sessions: 2, median: 50002, max: 50002 });
  assert.equal(d.tools[0].shape, 'Bash: npm test');
  assert.equal(d.tools[0].tokens, 1000);
  assert.deepEqual(d.tools.find((t) => t.shape === 'Read: *.ts'), { shape: 'Read: *.ts', calls: 2, tokens: 400, max: 200 });
  assert.equal(d.tools.find((t) => t.shape === 'mcp__memory__memory_read').tokens, 100);
  assert.deepEqual(d.rereads, [{ file: '/p/a.ts', reads: 2, tokens: 400 }]);
  assert.deepEqual(d.skills.used, ['capture', 'review', 'tdd']);
  assert.deepEqual(d.skills.unused.map((k) => [k.name, k.visible]), [['spec', true], ['rules', false]]);
  assert.equal(d.skills.unusedListingChars, 'spec'.length + 'Does spec things.'.length);
  assert.deepEqual(d.always, [{ file: 'CLAUDE.md', tokens: 500 }]);
  const text = render(d);
  assert.match(text, /50,002 tokens \(median/);
  assert.match(text, /Never used, not in the listing \(no listing cost\): rules/);
});

test('no transcripts is an error with a hint', () => {
  const home = tmp();
  const r = report({ project: join(home, 'x'), home, env: {}, days: 14, top: 10, skillDirs: [] });
  assert.equal(r.error.code, 'no-transcripts');
});

test('CLAUDE_CONFIG_DIR is used for the transcripts', () => {
  const f = fixture();
  const r = report({ project: f.project, home: '/nowhere', env: { CLAUDE_CONFIG_DIR: join(f.home, '.claude') }, days: 14, top: 10, skillDirs: [] });
  assert.equal(r.data.sessions, 2);
});

test('installedSkills: first dir wins on a name clash', () => {
  const f = fixture();
  const other = tmp();
  mkdirSync(join(other, 'spec'), { recursive: true });
  writeFileSync(join(other, 'spec', 'SKILL.md'), '---\nname: spec\ndescription: "other"\ndisable-model-invocation: true\n---\n');
  const s = installedSkills([f.skills, other]);
  assert.equal(s.find((k) => k.name === 'spec').visible, true);
});

test('CLI: --json reply and usage error', () => {
  const f = fixture();
  const env = { ...process.env, HOME: f.home, USERPROFILE: f.home, CLAUDE_CONFIG_DIR: '' };
  const ok = JSON.parse(execFileSync(process.execPath, [SCRIPT, '--project', f.project, '--json'], { env, encoding: 'utf8' }));
  assert.equal(ok.ok, true);
  assert.equal(ok.data.sessions, 2);
  let bad;
  try { execFileSync(process.execPath, [SCRIPT, '--days', 'x', '--json'], { env, encoding: 'utf8' }); } catch (e) { bad = e; }
  assert.equal(bad.status, 2);
  assert.equal(JSON.parse(bad.stdout).error.code, 'usage');
});

test('research: sessions with web calls, subagents counted with their parent', () => {
  const home = tmp();
  const project = join(home, 'app');
  mkdirSync(project, { recursive: true });
  const dir = join(home, '.claude', 'projects', projectSlug(project));
  mkdirSync(join(dir, 'r1', 'subagents'), { recursive: true });
  const u = (n) => ({ input_tokens: n, cache_creation_input_tokens: 0, cache_read_input_tokens: n, output_tokens: 0 });
  writeFileSync(join(dir, 'r1.jsonl'), [
    asst('a1', u(1000), [use('w0', 'Skill', { skill: 'anthropic-skills:deep-research' }), use('w1', 'WebSearch', { query: 'x' })]),
    user([result('w0', 'ok'), result('w1', 'r'.repeat(400))]),
  ].join('\n'));
  writeFileSync(join(dir, 'r1', 'subagents', 'agent-a.jsonl'), [
    asst('a2', u(500), [use('w2', 'WebFetch', { url: 'https://x' })]),
    user([result('w2', 'p'.repeat(800))]),
  ].join('\n'));
  writeFileSync(join(dir, 'plain.jsonl'), asst('a3', u(50), [use('b1', 'Bash', { command: 'ls' })]));
  const d = report({ project, home, env: {}, days: 14, top: 10, skillDirs: [] }).data;
  assert.equal(d.research.sessions, 1);
  assert.equal(d.research.searches, 1);
  assert.equal(d.research.fetches, 1);
  assert.equal(d.research.webTokens, 300);
  assert.deepEqual(d.research.runs[0], { session: 'r1', tokens: 3000, searches: 1, fetches: 1, webTokens: 300, subagents: 1, skills: ['deep-research'] });
  assert.match(render(d), /Web research: 1 of 2 sessions searched/);
});
