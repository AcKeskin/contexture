// node --test skills/install-check/install-check.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { checkApiKeyBilling, checkDeps, checkoutVerdict, runChecks, checkHookConfig, checkHooks, checkNode, checkSavedPermissions, checkTranscriptRetention, hookScripts, installMode, latestTag, secretsInPermissions, updateVerdict } from './install-check.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'install-check-'));

test('node version gate', () => {
  assert.equal(checkNode('v22.1.0').status, 'PASS');
  assert.equal(checkNode('v16.20.0').status, 'FAIL');
});

test('install mode from the root path', () => {
  assert.equal(installMode('/h/.claude/plugins/cache/contexture/contexture', '/h'), 'plugin');
  assert.equal(installMode('/h/dev/contexture', '/h'), 'bootstrap');
  assert.equal(installMode('/h/.claude/plugins-old/x', '/h'), 'bootstrap');
});

test('hookScripts resolves the plugin root and the gated script', () => {
  const json = { hooks: { PreToolUse: [{ hooks: [
    { type: 'command', command: 'node "${CLAUDE_PLUGIN_ROOT}/hooks/plugin-gate.js" security rm-rf-blocker.js' },
    { type: 'command', command: 'node /abs/hooks/statusline.js' },
    { type: 'prompt', prompt: 'x' },
  ] }] } };
  assert.deepEqual(hookScripts(json, '/r').sort(), ['/abs/hooks/statusline.js', '/r/hooks/plugin-gate.js', '/r/hooks/rm-rf-blocker.js']);
});

test('checkHooks names missing and broken scripts', () => {
  const root = tmp();
  try {
    mkdirSync(join(root, 'hooks'));
    writeFileSync(join(root, 'hooks', 'plugin-gate.js'), 'module.exports = 1;\n');
    writeFileSync(join(root, 'hooks', 'good.js'), 'console.log(1);\n');
    writeFileSync(join(root, 'hooks', 'bad.js'), 'function (\n');
    const cmd = (s) => ({ type: 'command', command: `node "\${CLAUDE_PLUGIN_ROOT}/hooks/plugin-gate.js" b ${s}` });
    writeFileSync(join(root, 'hooks', 'hooks.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [cmd('good.js'), cmd('bad.js'), cmd('gone.js')] }] } }));
    const r = checkHooks(root);
    assert.equal(r.status, 'FAIL');
    assert.match(r.detail, /^2 of 4 hook scripts broken/);
    assert.match(r.detail, /bad\.js \(SyntaxError/);
    assert.match(r.detail, /gone\.js \(missing\)/);
    rmSync(join(root, 'hooks', 'bad.js'));
    writeFileSync(join(root, 'hooks', 'hooks.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [cmd('good.js')] }] } }));
    assert.equal(checkHooks(root).status, 'PASS');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('hook-config: missing is fine, bad JSON fails, off bundles listed', () => {
  const home = tmp();
  try {
    assert.equal(checkHookConfig(home).status, 'PASS');
    mkdirSync(join(home, '.claude'));
    writeFileSync(join(home, '.claude', 'hook-config.json'), '{ nope');
    assert.equal(checkHookConfig(home).status, 'FAIL');
    writeFileSync(join(home, '.claude', 'hook-config.json'), '{"enabled":{"hookBundles":{"proseLint":false,"security":true}}}\r\n');
    assert.equal(checkHookConfig(home).detail, 'bundles off: proseLint');
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('deps warn with an npm fix, and say a plugin update removes them', () => {
  const root = tmp();
  try {
    mkdirSync(join(root, 'skills', 'visual', 'node_modules', 'pngjs'), { recursive: true });
    const [codemap, visual] = checkDeps(root, 'plugin');
    assert.equal(codemap.status, 'WARN');
    assert.match(codemap.fix, /npm install --prefix ".*update-codemap" \(a plugin update removes it again\)/);
    assert.equal(visual.status, 'PASS');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('latest tag and update verdict', () => {
  const ls = 'a\trefs/tags/v0.5.10\nb\trefs/tags/v0.7.0\nc\trefs/tags/v0.6.1\nd\trefs/tags/nightly\n';
  assert.equal(latestTag(ls), '0.7.0');
  assert.equal(latestTag('x\trefs/tags/v0.5.9\ny\trefs/tags/v0.5.10'), '0.5.10');
  assert.equal(latestTag(''), null);
  assert.equal(updateVerdict('0.7.0', '0.7.0').status, 'PASS');
  const old = updateVerdict('0.6.1', '0.7.0');
  assert.equal(old.status, 'WARN');
  assert.match(old.fix, /\/plugin marketplace update contexture/);
});

test('secrets in saved permission rules are found and redacted', () => {
  const key = 'sk-ant-api03-abcdefghijklmnop';
  const found = secretsInPermissions({ permissions: { allow: [
    `Bash(curl -H "x-api-key: ${key}" https://api.anthropic.com)`,
    'Bash(GITHUB_TOKEN=ghp_abcdefghijklmnopqrstuvwxyz0123 gh api user)',
    'Bash(psql postgres://app:hunter22@db:5432/app)',
    'Bash(GITHUB_TOKEN=$GITHUB_TOKEN gh api user)',
    'Bash(npm test)',
    'Bash(MAX_TOKENS=409600000 node run.js)',
    'Bash(DB_PASSWORD=hunter2hunter2 ./migrate)',
  ] } }, 'x');
  assert.equal(found.length, 4);
  assert.ok(found.every((f) => !f.includes(key) && !f.includes('hunter22') && !f.includes('ghp_abcdefghijklmnop')));
  assert.match(found[0], /Anthropic key/);
  assert.equal(found[2], 'x allow: password in URL db');
  assert.equal(found[3], 'x allow: secret env value DB_PASSWORD');
  const url = secretsInPermissions({ permissions: { allow: ['Bash(git clone https://bob:hunter2@example.com/r)'] } }, 'x'); // share-readiness: WONT_FIX — fake credential for the secret check
  assert.deepEqual(url, ['x allow: password in URL example.com']);
  assert.deepEqual(secretsInPermissions({ permissions: { allow: ['Bash(OPENAI_KEY=sk-proj-abcdefghijklmnopqrstuvwx x)'] } }, 'x'), ['x allow: OpenAI-style key']);
});

test('saved-permissions reads user and project settings', () => {
  const home = tmp();
  const cwd = tmp();
  try {
    assert.equal(checkSavedPermissions(home, cwd).status, 'PASS');
    mkdirSync(join(cwd, '.claude'));
    writeFileSync(join(cwd, '.claude', 'settings.local.json'), JSON.stringify({ permissions: { allow: ['Bash(AWS_KEY=AKIAABCDEFGHIJKLMNOP aws s3 ls)'] } }));
    const r = checkSavedPermissions(home, cwd);
    assert.equal(r.status, 'WARN');
    assert.match(r.detail, /\.claude\/settings\.local\.json allow: AWS key id$/);
  } finally {
    rmSync(home, { recursive: true, force: true });
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('bootstrap update: pull only when behind origin', () => {
  const a = 'a'.repeat(40);
  const b = 'b'.repeat(40);
  assert.equal(checkoutVerdict('/r', a, a, false).status, 'PASS');
  const behind = checkoutVerdict('/r', a, b, true);
  assert.equal(behind.status, 'WARN');
  assert.match(behind.fix, /git -C "\/r" pull/);
  const other = checkoutVerdict('/r', a, b, false);
  assert.equal(other.status, 'INFO');
  assert.equal(other.fix, undefined);
});

test('bootstrap update against a real origin: behind warns, ahead does not', async () => {
  const dir = tmp();
  try {
    const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, '-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'core.hooksPath=/dev/null', ...a], { stdio: 'pipe' }).toString().trim();
    const origin = join(dir, 'origin');
    const clone = join(dir, 'clone');
    mkdirSync(origin);
    git(origin, 'init', '-q', '-b', 'main');
    git(origin, 'commit', '-q', '--allow-empty', '-m', 'one');
    execFileSync('git', ['clone', '-q', '-c', 'core.hooksPath=/dev/null', origin, clone], { stdio: 'pipe' });
    const update = async () => (await runChecks({ root: clone, home: dir, cwd: dir, offline: false })).find((r) => r.name === 'update');
    assert.equal((await update()).status, 'PASS');
    git(origin, 'commit', '-q', '--allow-empty', '-m', 'two');
    git(clone, 'fetch', '-q');
    assert.equal((await update()).status, 'WARN');
    git(clone, 'merge', '-q', '--ff-only', 'origin/main');
    git(clone, 'commit', '-q', '--allow-empty', '-m', 'local');
    const ahead = await update();
    assert.equal(ahead.status, 'INFO');
    assert.match(ahead.detail, /differs from origin/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('transcript retention: default is info, low is a warning, project beats user', () => {
  const home = tmp();
  const cwd = tmp();
  try {
    assert.equal(checkTranscriptRetention(home, cwd).status, 'INFO');
    mkdirSync(join(home, '.claude'));
    writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ cleanupPeriodDays: 365 }));
    assert.equal(checkTranscriptRetention(home, cwd).status, 'PASS');
    mkdirSync(join(cwd, '.claude'));
    writeFileSync(join(cwd, '.claude', 'settings.local.json'), JSON.stringify({ cleanupPeriodDays: 7 }));
    const low = checkTranscriptRetention(home, cwd);
    assert.equal(low.status, 'WARN');
    assert.match(low.detail, /^cleanupPeriodDays 7 in \.claude\/settings\.local\.json/);
    writeFileSync(join(cwd, '.claude', 'settings.local.json'), JSON.stringify({ cleanupPeriodDays: 0 }));
    assert.match(checkTranscriptRetention(home, cwd).detail, /at least 1$/);
    writeFileSync(join(cwd, '.claude', 'settings.local.json'), JSON.stringify({ cleanupPeriodDays: '90' }));
    assert.equal(checkTranscriptRetention(home, cwd).status, 'WARN');
  } finally {
    rmSync(home, { recursive: true, force: true });
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('api billing: env vars, settings env and apiKeyHelper warn by name only', () => {
  const home = tmp();
  const cwd = tmp();
  try {
    assert.equal(checkApiKeyBilling({}, home, cwd).status, 'PASS');
    const env = checkApiKeyBilling({ ANTHROPIC_API_KEY: 'sk-ant-secret' }, home, cwd);
    assert.equal(env.status, 'WARN');
    assert.match(env.detail, /ANTHROPIC_API_KEY in the environment/);
    assert.doesNotMatch(env.detail, /sk-ant-secret/);
    mkdirSync(join(home, '.claude'));
    writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ apiKeyHelper: '~/bin/key.sh' }));
    mkdirSync(join(cwd, '.claude'));
    writeFileSync(join(cwd, '.claude', 'settings.local.json'), JSON.stringify({ env: { ANTHROPIC_AUTH_TOKEN: 'tok' } }));
    const files = checkApiKeyBilling({}, home, cwd);
    assert.equal(files.status, 'WARN');
    assert.match(files.detail, /apiKeyHelper in ~\/\.claude\/settings\.json; ANTHROPIC_AUTH_TOKEN in \.claude\/settings\.local\.json env$/);
    assert.doesNotMatch(files.detail, /key\.sh|tok\b/);
  } finally {
    rmSync(home, { recursive: true, force: true });
    rmSync(cwd, { recursive: true, force: true });
  }
});
