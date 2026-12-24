#!/usr/bin/env node
'use strict';

// Generate the plugin files every tool reads from this repo:
//   Claude Code  hooks/hooks.json, .claude-plugin/plugin.json (userConfig, MCP)
//   Copilot CLI  .github/plugin/plugin.json, copilot/agents/*.agent.md
//   Codex CLI    .codex-plugin/plugin.json, skills/*/agents/openai.yaml
//   Cursor       cursor/hooks.json, cursor/mcp.json
// Hook bundles come from settings/settings.template.json. userConfig defaults
// come from bootstrap's DEFAULT_ENABLED, so a plugin install starts with the
// same bundles on as a bootstrap install. Also checks the project-memory MCP
// bundle is current.
//
// Also prints the plugin's always-on tokens from `claude plugin details`
// (skipped when claude is not installed; never fails the build).
//
// Usage:
//   node scripts/build-plugin.js           # write the files
//   node scripts/build-plugin.js --check   # exit 1 if any is stale

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { DEFAULT_ENABLED } = require('../bootstrap/lib/enablement');
const { parseDetails, modelVisible } = require('./lib/plugin-details');

const ROOT = path.join(__dirname, '..');
const TEMPLATE = path.join(ROOT, 'settings', 'settings.template.json');
const HOOKS_OUT = path.join(ROOT, 'hooks', 'hooks.json');
const MANIFEST = path.join(ROOT, '.claude-plugin', 'plugin.json');
const COPILOT_MANIFEST = path.join(ROOT, '.github', 'plugin', 'plugin.json');
const CODEX_MANIFEST = path.join(ROOT, '.codex-plugin', 'plugin.json');
const AGENTS = path.join(ROOT, 'agents');
const SKILLS = path.join(ROOT, 'skills');
const COPILOT_AGENTS = path.join(ROOT, 'copilot', 'agents');
const CURSOR_HOOKS = path.join(ROOT, 'cursor', 'hooks.json');
const CURSOR_MCP = path.join(ROOT, 'cursor', 'mcp.json');
const MCP_BUNDLE_CHECK = path.join(ROOT, 'mcps', 'project-memory', 'scripts', 'bundle.mjs');

// bootstrapDrift checks bootstrap's ~/.claude links, which a plugin install has none of.
const BOOTSTRAP_ONLY = new Set(['bootstrapDrift']);

const BUNDLE_INFO = {
  security: ['Security hooks', 'Block rm -rf on top-level paths, .env writes, and writes outside the project.'],
  killGuard: ['Kill guard', 'Block pkill, killall, taskkill and Stop-Process on generic names like node or python, which stop other sessions and editors too. Allow names under killGuard.allow in ~/.claude/hook-config.json.'],
  searchGuard: ['Search guard', 'Block recursive grep, rg, find and Grep/Glob from /, a drive root, your home folder or ~/.claude transcripts. Allow paths under searchGuard.allow in ~/.claude/hook-config.json.'],
  searchBudget: ['Search budget', 'When one agent passes 15 web searches or page reads, or 40 code searches, in a turn, tell it once to answer with what it has or name the gap; again at twice that. web and code under searchBudget in ~/.claude/hook-config.json (0 turns one off).'],
  outgoingText: ['Outgoing text check', 'Hold a commit message or a gh PR, issue, comment or release text once when it has a placeholder ([Your name], INSERT_URL_HERE) or a chatbot leftover (I hope this helps); the same command repeated goes through. skip and extra under outgoingText in ~/.claude/hook-config.json.'],
  outputTrim: ['Output trim', 'Shorten long Bash output before Claude reads it: keep the start, error and warning lines, and the end; the full output stays in a file Claude can read. Limits under outputTrim in ~/.claude/hook-config.json.'],
  rereadStub: ['Re-read stub', 'When Claude reads a file again and nothing changed, send a one-line note instead of the whole file; the next read gets the full text. Only reads from the last 5 minutes, forgotten at compaction. minChars and maxAgeMinutes under rereadStub in ~/.claude/hook-config.json.'],
  gitDiscipline: ['Git discipline hooks', 'Block force-push to main, global git config edits, and hook-skip flags.'],
  cloneGate: ['Clone gate', 'Before git clone, pull, merge, rebase or checkout, read the agent config it brings in (Claude hooks, statusLine, apiKeyHelper, MCP servers, skill hooks, VS Code folder-open tasks) and warn. block and allow (file hashes) under cloneGate in ~/.claude/hook-config.json. Off by default: it fetches before each such command.'],
  sessionGuard: ['Session guard', 'After /clear or compact, suggest /recap when decisions may not have been saved.'],
  wrapTerminus: ['Wrap recovery', 'After /clear or compact, suggest /wrap when a ship was never wrapped up.'],
  coordinateAuto: ['Coordinate auto-register', 'At session start, suggest registering on the shared coordinate board.'],
  agentOutputContracts: ['Agent output contracts', 'After a subagent finishes, flag output that breaks its contract.'],
  codemapDirty: ['Codemap dirty marker', 'Mark the codemap stale when files change in opted-in projects.'],
  rulePrime: ['Rule priming', 'Load matching architectural rules at session start and per prompt.'],
  fileHistory: ['File history check', 'Before the first edit of a file, show warning and lesson memories that name it; before a command, those whose commands: globs match it. After a command fails, files change and it passes, suggest /capture once.'],
  compactSnapshot: ['Compaction snapshot', 'Save the last request, todos, edited files and errors before compaction; restore after.'],
  editChecks: ['Edit checks', 'Run trusted checks from .claude/edit-checks.json after edits; report only new problems.'],
  subagentRules: ['Subagent rules', 'Give each subagent the change-discipline rule (minimal change, no unrequested scope).'],
  codemapNudge: ['Codemap nudge', 'Where .claude/codemap.md exists: a short project layout at session start, and a pointer for subagents and the first search.'],
  loopGuard: ['Loop guard', 'When a turn keeps hitting the same failure, suggest a different approach once, then tell you how to interrupt.'],
  inbox: ['Inbox', 'At session start, list open requests queued in .claude/inbox.md and ask which to do.'],
  commandFacts: ['Command facts', 'When a command is not found but another spelling works, track it; after 3 sessions, offer to save it as a memory.'],
  proseLint: ['Prose check', 'After an edit to a README or docs/ page, point out dense AI-style words and long sentences.'],
  skillTrace: ['Skill trace', 'Record each tool call in .claude/trace/ so /flow-check can check skills ran as designed.'],
  testsFresh: ['Tests fresh', 'When a turn ends with code edited after the last test run, ask Claude once to run the tests again or say why not.'],
  sessionTitle: ['Session title', 'Name each session after its active slug (or project) and git branch, e.g. "checkout-flow · feat/checkout". Never renames a session someone else renamed. Pattern under sessionTitle.format in ~/.claude/hook-config.json.'],
  diskGuard: ['Low-disk guard', 'Below 10 GB free (or your limit), run only commands that look, delete or clean.'],
  codemapRefresh: ['Codemap refresh', 'Refresh an out-of-date codemap in the background (untracked codemaps by default), or say it is out of date.'],
};

const SCRIPT_RE = /\/hooks\/([\w.-]+\.js)$/;

// Cursor has no generic tool events: shell commands and file edits only.
// hooks/lib/hook-io.js turns these payloads back into Claude ones.
const CURSOR_EVENTS = [
  ['PreToolUse', /\bBash\b/, 'beforeShellExecution'],
  ['PostToolUse', /\b(Write|Edit)\b/, 'afterFileEdit'],
];
// Bundles that need an event Cursor lacks. editChecks needs a pre-edit baseline;
// loopGuard and commandFacts need tool-failure events; testsFresh needs Stop.
const CURSOR_SKIP = new Set(['editChecks', 'loopGuard', 'commandFacts', 'testsFresh']);

const MCP_SCRIPT = 'mcps/project-memory/dist/project-memory.cjs';

function mcpServers(rootVar) {
  return { 'project-memory': { command: 'node', args: [`\${${rootVar}}/${MCP_SCRIPT}`] } };
}

function snake(name) {
  return name.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
}

function scriptOf(hook) {
  const match = SCRIPT_RE.exec(hook.command.replace(/\\/g, '/'));
  if (!match) throw new Error(`cannot find the hook script in: ${hook.command}`);
  return match[1];
}

function gateCommand(rootVar, bundle, hook) {
  return `node "\${${rootVar}}/hooks/plugin-gate.js" ${bundle} ${scriptOf(hook)}`;
}

function pluginBundles(template) {
  return Object.entries(template.hookBundles || {}).filter(([bundle]) => !BOOTSTRAP_ONLY.has(bundle));
}

function buildHooks(template) {
  const hooks = {};
  for (const [bundle, events] of pluginBundles(template)) {
    for (const [event, matchers] of Object.entries(events)) {
      for (const m of matchers) {
        const entry = {
          ...m,
          hooks: m.hooks.map((h) => ({ ...h, command: gateCommand('CLAUDE_PLUGIN_ROOT', bundle, h) })),
        };
        (hooks[event] = hooks[event] || []).push(entry);
      }
    }
  }
  return { hooks };
}

function buildCursorHooks(template) {
  const hooks = {};
  for (const [bundle, events] of pluginBundles(template)) {
    if (CURSOR_SKIP.has(bundle)) continue;
    for (const [event, matchers] of Object.entries(events)) {
      for (const m of matchers) {
        const target = CURSOR_EVENTS.find(([e, re]) => e === event && re.test(m.matcher || ''));
        if (!target) continue;
        for (const h of m.hooks) {
          (hooks[target[2]] = hooks[target[2]] || []).push({ command: gateCommand('CURSOR_PLUGIN_ROOT', bundle, h) });
        }
      }
    }
  }
  return { version: 1, hooks };
}

function buildUserConfig(template) {
  const out = {};
  for (const [bundle] of pluginBundles(template)) {
    const info = BUNDLE_INFO[bundle];
    if (!info) throw new Error(`add a title and description for bundle "${bundle}" to BUNDLE_INFO`);
    out[snake(bundle)] = {
      type: 'boolean',
      title: info[0],
      description: info[1],
      default: DEFAULT_ENABLED.hookBundles[bundle] !== false,
    };
  }
  return out;
}

// Copilot reads .github/plugin/plugin.json before .claude-plugin/plugin.json.
// It only loads agents named *.agent.md, and expands ${PLUGIN_ROOT} (not
// ${CLAUDE_PLUGIN_ROOT}) in MCP args.
function buildCopilotManifest(manifest) {
  const { name, description, author, homepage, repository, license, keywords } = manifest;
  return {
    name,
    description,
    author,
    homepage,
    repository,
    license,
    keywords,
    skills: './skills/',
    agents: './copilot/agents/',
    hooks: './hooks/hooks.json',
    mcpServers: mcpServers('PLUGIN_ROOT'),
  };
}

// Codex reads .codex-plugin/plugin.json before .claude-plugin/plugin.json. It
// expands no root variable in MCP args and runs servers from the user's
// directory, so the MCP is left out; README has the `codex mcp add` line.
function buildCodexManifest(manifest) {
  const { name, description, author, homepage, repository, license, keywords } = manifest;
  return { name, description, author, homepage, repository, license, keywords, skills: './skills/', commands: manifest.commands };
}

// Codex ignores `disable-model-invocation`; its switch is
// `policy.allow_implicit_invocation: false` in the skill's agents/openai.yaml.
function codexPolicyPath(skill) {
  return path.join(SKILLS, skill, 'agents', 'openai.yaml');
}

function userOnlySkills() {
  return fs
    .readdirSync(SKILLS)
    .filter((s) => fs.existsSync(path.join(SKILLS, s, 'SKILL.md')))
    .sort()
    .filter((s) => {
      const text = fs.readFileSync(path.join(SKILLS, s, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
      const front = text.startsWith('---\n') ? text.slice(4, text.indexOf('\n---', 4)) : '';
      return /^disable-model-invocation:\s*["']?true["']?\s*(#.*)?$/im.test(front);
    });
}

const CODEX_POLICY = 'policy:\n  allow_implicit_invocation: false\n';

// A hand-written openai.yaml is kept if it already sets the policy.
function buildCodexPolicies() {
  return userOnlySkills()
    .map((s) => codexPolicyPath(s))
    .filter((f) => !(fs.existsSync(f) && /allow_implicit_invocation:\s*false/.test(fs.readFileSync(f, 'utf8'))))
    .map((f) => [f, CODEX_POLICY]);
}

// Same agents without `model:` (a Claude model alias) or `omitClaudeMd:` (Claude Code only).
function buildCopilotAgents() {
  return fs
    .readdirSync(AGENTS)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => {
      const text = fs.readFileSync(path.join(AGENTS, f), 'utf8').replace(/\r\n/g, '\n');
      const end = text.indexOf('\n---', 4);
      const head = text.slice(0, end + 1).replace(/^model:.*\n/m, '').replace(/^omitClaudeMd:.*\n/m, '');
      const body = head + text.slice(end + 1);
      return [path.join(COPILOT_AGENTS, f.replace(/\.md$/, '.agent.md')), body];
    });
}

// Model-visible always-on tokens were ~3,970 on 2026-12-20; warn when they grow past this.
const ALWAYS_ON_BUDGET = 4500;

function reportAlwaysOn(name) {
  let text;
  try {
    text = execFileSync('claude', ['--plugin-dir', ROOT, 'plugin', 'details', name], { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    console.log(`always-on tokens: skipped (${err.code === 'ENOENT' ? 'claude not found' : 'claude plugin details failed'})`);
    return;
  }
  const details = parseDetails(text);
  if (details.alwaysOn == null) {
    console.log('always-on tokens: skipped (no Always-on line in claude plugin details)');
    return;
  }
  const userOnly = userOnlySkills();
  const visible = modelVisible(details, userOnly);
  console.log(`always-on tokens: ~${visible} (claude plugin details says ~${details.alwaysOn}; it also counts the ${userOnly.length} user-only skills, which are not in the model's skill list)`);
  if (visible > ALWAYS_ON_BUDGET) console.warn(`warning: always-on tokens over ${ALWAYS_ON_BUDGET}: shorten skill or agent descriptions, or make a skill user-only`);
}

function json(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

function main() {
  const check = process.argv.includes('--check');
  const template = JSON.parse(fs.readFileSync(TEMPLATE, 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));

  const claudeManifest = {
    ...manifest,
    userConfig: buildUserConfig(template),
    mcpServers: mcpServers('CLAUDE_PLUGIN_ROOT'),
  };
  const outputs = [
    [HOOKS_OUT, json(buildHooks(template))],
    [MANIFEST, json(claudeManifest)],
    [COPILOT_MANIFEST, json(buildCopilotManifest(claudeManifest))],
    ...buildCopilotAgents(),
    [CODEX_MANIFEST, json(buildCodexManifest(claudeManifest))],
    ...buildCodexPolicies(),
    [CURSOR_HOOKS, json(buildCursorHooks(template))],
    [CURSOR_MCP, json({ mcpServers: mcpServers('CURSOR_PLUGIN_ROOT') })],
  ];

  let stale = false;
  const expected = new Set(outputs.map(([file]) => file));
  for (const f of fs.existsSync(COPILOT_AGENTS) ? fs.readdirSync(COPILOT_AGENTS) : []) {
    const file = path.join(COPILOT_AGENTS, f);
    if (expected.has(file)) continue;
    stale = true;
    if (check) console.error(`stale: ${path.relative(ROOT, file)}`);
    else fs.rmSync(file);
  }
  // Remove only a generated policy file whose skill is no longer user-only.
  const userOnly = new Set(userOnlySkills());
  for (const s of fs.readdirSync(SKILLS)) {
    const file = codexPolicyPath(s);
    if (userOnly.has(s) || !fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== CODEX_POLICY) continue;
    stale = true;
    if (check) console.error(`stale: ${path.relative(ROOT, file)}`);
    else {
      fs.rmSync(file);
      if (!fs.readdirSync(path.dirname(file)).length) fs.rmdirSync(path.dirname(file));
    }
  }
  for (const [file, content] of outputs) {
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (current === content) continue;
    stale = true;
    if (check) console.error(`stale: ${path.relative(ROOT, file)}`);
    else {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
    }
  }
  if (check && stale) console.error('run: node scripts/build-plugin.js');

  // The MCP bundle needs npm ci + esbuild to rebuild, so only check it here.
  let bundleOk = true;
  try {
    execFileSync(process.execPath, [MCP_BUNDLE_CHECK, '--check'], { stdio: 'inherit' });
  } catch {
    bundleOk = false;
  }
  reportAlwaysOn(manifest.name);
  if ((check && stale) || !bundleOk) process.exit(1);
}

main();
