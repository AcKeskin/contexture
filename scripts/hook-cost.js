#!/usr/bin/env node
'use strict';
// What contexture's hooks cost per tool call. Each hook is its own process.
// Claude Code starts the matching hooks of one event in parallel, so a call
// waits about the slowest PreToolUse hook before it runs and the slowest
// PostToolUse hook after (`wait`); `cpu` is the sum, what the machine spends.
//
//   node scripts/hook-cost.js [--runs 5] [--json] [hooks.json]
//
// Runs every hook that matches each tool (and UserPromptSubmit) on a sample
// payload, in a temp project with a temp HOME, so nothing real is touched.
// Bundles that are off by default still cost a process start (plugin-gate.js).
// The `node` row is the floor: an empty node process. From abhaymettu/hookc
// (MIT, read 2026-12-07), which measured ~45 ms per Node hook call.

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TOOLS = ['Bash', 'Edit', 'Write', 'Read', 'Grep', 'Agent'];

// Which tool names a hooks.json matcher covers: empty and "*" cover all.
function matches(matcher, tool) {
  if (!matcher || matcher === '*') return true;
  return new RegExp(`^(?:${matcher})$`).test(tool);
}

// The command hooks one event runs for one tool (tool null: no matcher test).
function hooksFor(config, event, tool) {
  return (config.hooks[event] || [])
    .filter((m) => tool === null || matches(m.matcher, tool))
    .flatMap((m) => m.hooks.filter((h) => h.type === 'command').map((h) => h.command));
}

function payload(event, tool, dir) {
  const base = { session_id: 'hook-cost', transcript_path: path.join(dir, 'none.jsonl'), cwd: dir, hook_event_name: event };
  if (!tool) return { ...base, prompt: 'hello' };
  const file = path.join(dir, 'src', 'a.js');
  const input = {
    Bash: { command: 'ls' },
    Edit: { file_path: file, old_string: 'a', new_string: 'b' },
    Write: { file_path: file, content: 'const a = 1;\n' },
    Read: { file_path: file },
    Grep: { pattern: 'a', path: dir },
    Agent: { description: 'x', prompt: 'x', subagent_type: 'general-purpose' },
  }[tool];
  return { ...base, tool_name: tool, tool_input: input, ...(event === 'PostToolUse' ? { tool_response: {} } : {}) };
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

// Median wall ms of `runs` runs of one command on one payload.
function time(command, input, env, cwd, runs) {
  const ms = [];
  for (let i = 0; i < runs; i++) {
    const t = process.hrtime.bigint();
    spawnSync(command, { shell: true, input: JSON.stringify(input), env, cwd, stdio: ['pipe', 'ignore', 'ignore'], timeout: 60000 });
    ms.push(Number(process.hrtime.bigint() - t) / 1e6);
  }
  return median(ms);
}

// cmd.exe does not expand ${VAR}, so put the plugin root in before running.
const expand = (command, root) => command.replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, root);

function measure(config, runs, root = ROOT) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-cost-'));
  const home = path.join(dir, 'home');
  const project = path.join(dir, 'project');
  fs.mkdirSync(path.join(project, 'src'), { recursive: true });
  fs.mkdirSync(home);
  fs.writeFileSync(path.join(project, 'src', 'a.js'), 'const a = 1;\n');
  const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_PROJECT_DIR: project, CLAUDE_PLUGIN_ROOT: root };
  try {
    const floor = time(`"${process.execPath}" -e ""`, {}, env, project, runs);
    const row = (name, parts) => {
      const hooks = parts.flatMap(([event, tool]) => hooksFor(config, event, tool).map((c) => ({ event, command: c, ms: time(expand(c, root), payload(event, tool, project), env, project, runs) })));
      const slowest = (event) => Math.max(0, ...hooks.filter((h) => h.event === event).map((h) => h.ms));
      const wait = parts.reduce((n, [event]) => n + slowest(event), 0);
      return { name, count: hooks.length, wait, cpu: hooks.reduce((n, h) => n + h.ms, 0), hooks };
    };
    const rows = TOOLS.map((t) => row(t, [['PreToolUse', t], ['PostToolUse', t]]));
    rows.push(row('prompt', [['UserPromptSubmit', null]]));
    return { floor, rows };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const short = (command) => command.replace(/^node "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/plugin-gate\.js" /, '').replace(/"\$\{CLAUDE_PLUGIN_ROOT\}\//g, '');

function report({ floor, rows }, runs) {
  const out = [`Hook time per call in ms, median of ${runs} runs. An empty node process takes ${floor.toFixed(0)} ms here.`];
  out.push('wait: slowest hook per event (they run in parallel). cpu: all hooks added up.', '');
  out.push('call'.padEnd(8) + 'hooks'.padStart(6) + 'wait'.padStart(7) + 'cpu'.padStart(7));
  for (const r of rows) out.push(r.name.padEnd(8) + String(r.count).padStart(6) + r.wait.toFixed(0).padStart(7) + r.cpu.toFixed(0).padStart(7));
  const slow = rows.flatMap((r) => r.hooks.map((h) => ({ ...h, call: r.name }))).sort((a, b) => b.ms - a.ms).slice(0, 5);
  if (slow.length) {
    out.push('', 'Slowest:');
    for (const h of slow) out.push(`  ${h.ms.toFixed(0).padStart(5)} ms  ${h.call} ${h.event}  ${short(h.command)}`);
  }
  return out.join('\n');
}

function main(argv) {
  const i = argv.indexOf('--runs');
  const runs = i >= 0 && Number(argv[i + 1]) > 0 ? Number(argv[i + 1]) : 5;
  const file = argv.find((a, n) => !a.startsWith('--') && argv[n - 1] !== '--runs') || path.join(ROOT, 'hooks', 'hooks.json');
  const result = measure(JSON.parse(fs.readFileSync(file, 'utf8')), runs);
  if (argv.includes('--json')) console.log(JSON.stringify({ runs, ...result }, null, 2));
  else console.log(report(result, runs));
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { matches, hooksFor, payload, measure, report };
