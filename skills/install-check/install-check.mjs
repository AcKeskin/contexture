#!/usr/bin/env node
// Install health check for contexture. Read-only: it never installs, updates or edits anything.
//
//   node install-check.mjs [--offline] [--json]
//
// Prints one line per check: PASS, WARN, FAIL or INFO (not a check), and a fix line under each WARN/FAIL.
// --offline skips the update check (git ls-remote, the only network call).
// Exit codes: 0 no FAIL, 1 at least one FAIL.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIN_NODE = 18;
// Optional npm deps per skill. Without them the skill falls back or stops; this only reports.
const DEPS = [
  { dir: 'skills/update-codemap', probe: 'web-tree-sitter', why: 'codemap uses the regex fallback (TS/C#/C++ only)' },
  { dir: 'skills/visual', probe: 'pngjs', why: '/visual cannot diff screenshots' },
];

const pass = (name, detail) => ({ name, status: 'PASS', detail });
const warn = (name, detail, fix) => ({ name, status: 'WARN', detail, fix });
const fail = (name, detail, fix) => ({ name, status: 'FAIL', detail, fix });
const info = (name, detail) => ({ name, status: 'INFO', detail });
// No credential prompt: a check must not hang on a private or moved remote.
const GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0' };

export function checkNode(version) {
  const major = Number(String(version).replace(/^v/, '').split('.')[0]);
  return major >= MIN_NODE
    ? pass('node', `node ${version}`)
    : fail('node', `node ${version} is older than ${MIN_NODE}`, `install Node.js ${MIN_NODE} or newer`);
}

// plugin: Claude Code's copy under ~/.claude/plugins (replaced on every update). bootstrap: a checkout linked into ~/.claude.
export function installMode(root, home) {
  const plugins = join(home, '.claude', 'plugins') + sep;
  return (root + sep).startsWith(plugins) ? 'plugin' : 'bootstrap';
}

export function readJson(file) {
  try {
    return { value: JSON.parse(readFileSync(file, 'utf8')) };
  } catch (e) {
    return { error: e.code === 'ENOENT' ? 'missing' : e.message };
  }
}

// Script paths a hooks.json command runs, with ${CLAUDE_PLUGIN_ROOT} resolved.
export function hookScripts(hooksJson, root) {
  const out = new Set();
  for (const groups of Object.values(hooksJson?.hooks ?? {})) {
    for (const group of groups ?? []) {
      for (const h of group?.hooks ?? []) {
        if (h?.type !== 'command' || typeof h.command !== 'string') continue;
        const cmd = h.command.replaceAll('${CLAUDE_PLUGIN_ROOT}', root);
        const m = cmd.match(/^node\s+"([^"]+)"\s*(.*)$/) ?? cmd.match(/^node\s+(\S+)\s*(.*)$/);
        if (!m) continue;
        out.add(m[1]);
        // plugin-gate.js <bundle> <script>: the gated script sits next to it.
        const gated = m[1].endsWith('plugin-gate.js') && m[2].split(/\s+/)[1];
        if (gated) out.add(join(dirname(m[1]), gated));
      }
    }
  }
  return [...out];
}

export function checkHooks(root) {
  const name = 'hooks';
  const file = join(root, 'hooks', 'hooks.json');
  const parsed = readJson(file);
  if (parsed.error) return fail(name, `hooks/hooks.json: ${parsed.error}`, 'reinstall the plugin or re-run bootstrap');
  const broken = [];
  const scripts = hookScripts(parsed.value, root);
  for (const s of scripts) {
    if (!existsSync(s)) { broken.push(`${s} (missing)`); continue; }
    try {
      execFileSync(process.execPath, ['--check', s], { stdio: 'pipe' });
    } catch (e) {
      broken.push(`${s} (${String(e.stderr).split('\n').find((l) => /Error/.test(l)) ?? 'syntax error'})`);
    }
  }
  return broken.length
    ? fail(name, `${broken.length} of ${scripts.length} hook scripts broken: ${broken.join('; ')}`, 'reinstall the plugin or re-run bootstrap')
    : pass(name, `${scripts.length} hook scripts load`);
}

export function checkHookConfig(home) {
  const file = join(home, '.claude', 'hook-config.json');
  const parsed = readJson(file);
  if (parsed.error === 'missing') return pass('hook-config', 'no ~/.claude/hook-config.json (defaults apply)');
  if (parsed.error) return fail('hook-config', `~/.claude/hook-config.json does not parse: ${parsed.error}`, 'fix the JSON; hooks that read it fall back to defaults until then');
  const off = Object.entries(parsed.value?.enabled?.hookBundles ?? {}).filter(([, on]) => on === false).map(([k]) => k);
  return pass('hook-config', off.length ? `bundles off: ${off.join(', ')}` : 'parses');
}

export function checkMcp(root) {
  const file = join(root, 'mcps', 'project-memory', 'dist', 'project-memory.cjs');
  return existsSync(file)
    ? pass('project-memory', 'MCP server build present')
    : fail('project-memory', 'mcps/project-memory/dist/project-memory.cjs missing', 'reinstall the plugin, or in a checkout: npm run build --prefix mcps/project-memory');
}

export function checkDeps(root, mode) {
  return DEPS.map(({ dir, probe, why }) => {
    const name = `deps:${dir.split('/').pop()}`;
    if (existsSync(join(root, dir, 'node_modules', probe))) return pass(name, `${probe} installed`);
    const note = mode === 'plugin' ? ' (a plugin update removes it again)' : '';
    return warn(name, `${probe} not installed: ${why}`, `npm install --prefix "${join(root, dir)}"${note}`);
  });
}

// Secrets that end up in saved permission rules when "always allow" is clicked on a command that had one inline.
// Group 1, when present, is the host or variable name to print. No secret characters are printed.
const SECRET_SHAPES = [
  ['Anthropic key', /sk-ant-[\w-]{10,}/],
  ['OpenAI-style key', /\bsk-(?:proj-)?[A-Za-z0-9]{20,}/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,})/],
  ['AWS key id', /\bAKIA[0-9A-Z]{16}\b/],
  ['Google API key', /\bAIza[\w-]{35}/],
  ['Slack token', /\bxox[abposr]-[\w-]{10,}/],
  ['Bearer token', /Bearer\s+[\w.~+/-]{16,}/],
  ['password in URL', /:\/\/[^\s:/@]+:[^\s@$]{3,}@([^\s:/?#@"')]+)/],
  ['secret env value', /\b(\w*(?:TOKEN(?!S)|SECRET|PASSWORD|API_?KEY)\w*)=["']?[^\s"'$]{8,}/i],
];

// Saved permission rules (allow / ask / deny) that hold a secret, from one parsed settings file.
export function secretsInPermissions(settings, label) {
  const found = [];
  for (const list of ['allow', 'ask', 'deny']) {
    for (const rule of settings?.permissions?.[list] ?? []) {
      if (typeof rule !== 'string') continue;
      for (const [kind, re] of SECRET_SHAPES) {
        const m = rule.match(re);
        if (m) { found.push(`${label} ${list}: ${kind}${m[1] ? ` ${m[1]}` : ''}`); break; }
      }
    }
  }
  return found;
}

export function checkSavedPermissions(home, cwd) {
  const files = [
    [join(home, '.claude', 'settings.json'), '~/.claude/settings.json'],
    [join(home, '.claude', 'settings.local.json'), '~/.claude/settings.local.json'],
    [join(cwd, '.claude', 'settings.json'), '.claude/settings.json'],
    [join(cwd, '.claude', 'settings.local.json'), '.claude/settings.local.json'],
  ];
  const found = [];
  for (const [file, label] of files) {
    const parsed = readJson(file);
    if (parsed.value) found.push(...secretsInPermissions(parsed.value, label));
  }
  return found.length
    ? warn('saved-permissions', `${found.length} saved permission rules hold a secret: ${found.join('; ')}`,
      'delete those rules (or edit them to a wildcard), then rotate the keys: they sit in plain text and .claude/settings.json is usually committed')
    : pass('saved-permissions', 'no secrets in saved permission rules');
}

// Claude Code deletes session transcripts older than `cleanupPeriodDays` (default 30)
// at startup. ClauDeck's thread history, the contexture-ui Agents tab and session
// search read those files. From dwisiswant0/cluede (read 2026-12-07).
export const TRANSCRIPT_DAYS_DEFAULT = 30;
export function checkTranscriptRetention(home, cwd) {
  const files = [
    [join(cwd, '.claude', 'settings.local.json'), '.claude/settings.local.json'],
    [join(cwd, '.claude', 'settings.json'), '.claude/settings.json'],
    [join(home, '.claude', 'settings.json'), '~/.claude/settings.json'],
  ];
  const fix = 'set "cleanupPeriodDays" in ~/.claude/settings.json, for example 365';
  for (const [file, label] of files) {
    const days = readJson(file).value?.cleanupPeriodDays;
    if (days === undefined) continue;
    if (typeof days !== 'number' || days < 1) return warn('transcripts', `cleanupPeriodDays in ${label} is ${JSON.stringify(days)}; Claude Code wants a number of days, at least 1`, fix);
    if (days < TRANSCRIPT_DAYS_DEFAULT) return warn('transcripts', `cleanupPeriodDays ${days} in ${label}: transcripts older than ${days} days are deleted`, fix);
    return pass('transcripts', `kept ${days} days (cleanupPeriodDays in ${label})`);
  }
  return info('transcripts', `kept ${TRANSCRIPT_DAYS_DEFAULT} days, the default; older sessions are deleted at startup. To keep them longer, ${fix}.`);
}

// An API key or token in the environment, or an apiKeyHelper, makes Claude Code bill
// that key instead of the Pro/Max plan the user signed in with. Names only, never values.
// From KsiazeKochel/mac-agent-guards (api-key-guard, read 2026-12-08).
export const BILLING_VARS = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN'];
export function checkApiKeyBilling(env, home, cwd) {
  const found = BILLING_VARS.filter((v) => env[v]).map((v) => `${v} in the environment`);
  const files = [
    [join(home, '.claude', 'settings.json'), '~/.claude/settings.json'],
    [join(home, '.claude', 'settings.local.json'), '~/.claude/settings.local.json'],
    [join(cwd, '.claude', 'settings.json'), '.claude/settings.json'],
    [join(cwd, '.claude', 'settings.local.json'), '.claude/settings.local.json'],
  ];
  for (const [file, label] of files) {
    const settings = readJson(file).value;
    if (!settings) continue;
    for (const v of BILLING_VARS) if (settings.env?.[v]) found.push(`${v} in ${label} env`);
    if (settings.apiKeyHelper) found.push(`apiKeyHelper in ${label}`);
  }
  return found.length
    ? warn('api-billing', `requests may bill an API key, not your plan: ${found.join('; ')}`,
      'if you mean to use your Pro/Max plan, remove it and run /login; if you pay by API key, ignore this')
    : pass('api-billing', 'no API key or apiKeyHelper set; requests use the signed-in account');
}

export function compareVersions(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number);
  const pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

export function updateVerdict(installed, latest) {
  const name = 'update';
  if (!installed) return warn(name, `no version in plugin.json; latest release is ${latest}`, 'compare by hand in /plugin');
  if (compareVersions(installed, latest) >= 0) return pass(name, `${installed} is the latest release`);
  return warn(name, `${installed} installed, ${latest} released`,
    '/plugin marketplace update contexture, then update the plugin in /plugin (or turn on auto-update for the marketplace)');
}

// Bootstrap checkout vs origin HEAD. Pull only when HEAD is behind it; ahead or on another branch is not stale.
export function checkoutVerdict(root, head, remote, behind) {
  const name = 'update';
  if (remote === head) return pass(name, 'checkout matches origin');
  if (behind) return warn(name, `checkout ${head.slice(0, 7)} is behind origin ${remote.slice(0, 7)}`, `git -C "${root}" pull, then node bootstrap/bootstrap.js`);
  return info(name, `checkout ${head.slice(0, 7)} differs from origin ${remote.slice(0, 7)} (ahead, another branch, or not fetched)`);
}

async function checkUpdate(root, mode, offline) {
  const name = 'update';
  if (offline) return pass(name, 'skipped (--offline)');
  if (mode === 'bootstrap') {
    try {
      const git = (...a) => execFileSync('git', ['-C', root, ...a], { stdio: 'pipe', timeout: 10000, env: GIT_ENV }).toString().trim();
      const head = git('rev-parse', 'HEAD');
      const remote = git('ls-remote', 'origin', 'HEAD').split(/\s/)[0];
      if (!remote) return warn(name, 'origin has no HEAD', 'check the remote with git remote -v');
      let behind = false;
      // Fails when origin's commit is not fetched: then we cannot tell, and say it differs.
      try { git('merge-base', '--is-ancestor', head, remote); behind = true; } catch { /* not an ancestor */ }
      return checkoutVerdict(root, head, remote, behind);
    } catch (e) {
      return warn(name, `git check failed: ${String(e.stderr || e.message).trim().split('\n')[0]}`, 'run with --offline to skip');
    }
  }
  const manifest = readJson(join(root, '.claude-plugin', 'plugin.json')).value ?? {};
  const repo = String(manifest.repository ?? '').match(/github\.com\/([^/]+\/[^/.]+)/)?.[1];
  if (!repo) return warn(name, 'plugin.json has no GitHub repository', 'check for updates in /plugin');
  try {
    const tags = execFileSync('git', ['ls-remote', '--tags', '--refs', `https://github.com/${repo}`], { stdio: 'pipe', timeout: 15000, env: GIT_ENV }).toString();
    const latest = latestTag(tags);
    if (!latest) return warn(name, `no release tags on ${repo}`, 'check for updates in /plugin');
    return updateVerdict(manifest.version, latest);
  } catch (e) {
    return warn(name, `cannot reach GitHub: ${String(e.stderr || e.message).trim().split('\n')[0]}`, 'run with --offline to skip');
  }
}

// Highest vX.Y.Z tag in git ls-remote output.
export function latestTag(lsRemote) {
  const versions = [...String(lsRemote).matchAll(/refs\/tags\/v?(\d+\.\d+\.\d+)$/gm)].map((m) => m[1]);
  return versions.sort(compareVersions).pop() ?? null;
}

export async function runChecks({ root, home, cwd, offline, env = process.env }) {
  const mode = installMode(root, home);
  const version = readJson(join(root, '.claude-plugin', 'plugin.json')).value?.version;
  const results = [
    pass('install', `${mode} at ${root}${version ? `, version ${version}` : ''}`),
    checkNode(process.version),
    checkHooks(root),
    checkHookConfig(home),
    checkMcp(root),
    checkSavedPermissions(home, cwd),
    checkTranscriptRetention(home, cwd),
    checkApiKeyBilling(env, home, cwd),
    ...checkDeps(root, mode),
    await checkUpdate(root, mode, offline),
  ];
  if (mode === 'bootstrap') results.push(info('links', `run node "${join(root, 'bootstrap', 'bootstrap.js')}" --verify for the ~/.claude links`));
  return results;
}

async function main(args) {
  const root = join(dirname(realpathSync(fileURLToPath(import.meta.url))), '..', '..');
  const results = await runChecks({ root: realpathSync(root), home: homedir(), cwd: process.cwd(), offline: args.includes('--offline') });
  // --json reply (docs/reference.md): {ok: true, data} or {ok: false, error: {code, message, hint}}.
  if (args.includes('--json')) console.log(JSON.stringify({ ok: true, data: results }, null, 2));
  else {
    for (const r of results) {
      console.log(`${r.status.padEnd(4)} ${r.name}: ${r.detail}`);
      if (r.fix) console.log(`     fix: ${r.fix}`);
    }
  }
  if (results.some((r) => r.status === 'FAIL')) process.exitCode = 1;
}

// realpath: skills are often installed as symlinks, and import.meta.url is the real path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  main(args).catch((e) => {
    if (args.includes('--json')) console.log(JSON.stringify({ ok: false, error: { code: 'run', message: e.message, hint: 'run without --json for the full error' } }, null, 2));
    else console.error(e);
    process.exit(2);
  });
}
