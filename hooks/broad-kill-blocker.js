#!/usr/bin/env node
'use strict';

// Block process kills that hit more than the caller meant. Other sessions,
// editors, dev servers and Claude Code itself run under the same user:
//   - pkill / killall with a generic program name (node, python, bun,
//     java, ...): `pkill node` stops every Node process
//   - pkill -f with a pattern shorter than 3 characters
//   - kill -1 / kill -- -1 (every process the user owns)
//   - taskkill /IM <generic>.exe, or /IM with a wildcard
//   - Stop-Process -Name <generic> (PowerShell)
// A pid, or a pattern that names the script (`pkill -f "node server.js"`),
// stays allowed. From KsiazeKochel/mac-agent-guards (pkill-guard).
//
// Bundle killGuard (on by default). Names you do mean to kill by name go in
// ~/.claude/hook-config.json: "killGuard": { "allow": ["chrome", "unity"] }.
//
// Fails open (allow) on malformed payload.

const io = require('./lib/hook-io');

const GENERIC = new Set([
  'node', 'nodejs', 'npm', 'npx', 'pnpm', 'yarn', 'bun', 'deno', 'tsx', 'python', 'python3', 'py',
  'pip', 'java', 'javaw', 'dotnet', 'ruby', 'go', 'cargo', 'rustc', 'php', 'perl', 'git', 'ssh',
  'bash', 'sh', 'zsh', 'fish', 'cmd', 'powershell', 'pwsh', 'conhost', 'explorer', 'code',
  'electron', 'chrome', 'chromium', 'msedge', 'firefox', 'claude', 'unity', 'godot', 'docker',
]);
for (const name of [].concat(io.hookConfig('killGuard').allow || [])) {
  if (typeof name === 'string') GENERIC.delete(programName(name));
}

async function main() {
  const payload = await io.readPayload();
  if (payload.tool_name !== 'Bash' && payload.tool_name !== 'PowerShell') return io.allow();
  const command = (payload.tool_input && payload.tool_input.command) || '';
  if (!/\b(pkill|killall|kill|taskkill|stop-process|spps)\b/i.test(command)) return io.allow();

  for (const statement of command.split(/[;&\r\n`()]+/)) {
    const parts = statement.split('|').map(tokenize);
    for (let k = 0; k < parts.length; k++) {
      const reason = check(parts[k]) || (k > 0 && isPipedKill(parts[k]) ? checkLister(parts[k - 1]) : null);
      if (reason) return io.block(`Blocked: ${reason} Kill by pid (or a pattern that names the script). If the broad kill is really needed, ask the user to run it.`);
    }
  }
  io.allow();
}

// Whitespace split that keeps a quoted pattern ("node server.js") as one word.
function tokenize(segment) {
  return (segment.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((t) => t.replace(/["']/g, '')).filter(Boolean);
}

// node.exe, /usr/bin/node, C:\...\node.exe -> node
function programName(word) {
  return word.replace(/^.*[\\/]/, '').replace(/\.exe$/i, '').toLowerCase();
}

function check(tokens) {
  // Skip sudo/doas and VAR=value prefixes.
  const i = tokens.findIndex((t) => !/^(sudo|doas)$/.test(t) && !/^[A-Za-z_][A-Za-z0-9_]*=/.test(t));
  if (i === -1) return null;
  const cmd = programName(tokens[i]);
  const args = tokens.slice(i + 1);
  if (cmd === 'pkill' || cmd === 'killall') return checkPkill(cmd, args);
  if (cmd === 'kill') return checkKill(args);
  if (cmd === 'taskkill') return checkTaskkill(args);
  if (cmd === 'stop-process' || cmd === 'spps') return checkStopProcess(args);
  return null;
}

// `kill -9 -1` and `kill -- -1` signal every process the user owns.
// A leading `-1` alone is signal 1 (HUP), not a target.
function checkKill(args) {
  let rest = args;
  if (rest[0] === '-s' || rest[0] === '-n') rest = rest.slice(2);
  else if (rest[0] && rest[0].startsWith('-') && rest[0] !== '--') rest = rest.slice(1);
  if (rest[0] === '--') rest = rest.slice(1);
  return rest.includes('-1') ? 'kill -1 signals every process you own.' : null;
}

// -f matches the full command line. Options like `-u user` take a value.
const VALUE_OPTION = /^(-[ugtPsGUnO]|--(signal|uid|euid|group|session|parent|terminal|older))$/;
function checkPkill(cmd, args) {
  const full = args.some((a) => /^-[a-zA-Z]*f[a-zA-Z]*$/.test(a) || a === '--full');
  const pats = [];
  for (let k = 0; k < args.length; k++) {
    if (VALUE_OPTION.test(args[k])) k++;
    else if (!args[k].startsWith('-')) pats.push(args[k]);
  }
  for (const p of pats) {
    const name = programName(p);
    if (GENERIC.has(name)) return `${cmd} '${p}' stops every ${name} process, including other sessions and editors.`;
    if (full && p.length < 3) return `${cmd} -f '${p}' matches almost any command line.`;
  }
  return null;
}

// taskkill /IM node.exe, /IM *, /F /IM python*
function checkTaskkill(args) {
  for (let k = 0; k < args.length; k++) {
    if (!/^[/-]im$/i.test(args[k])) continue;
    const image = args[k + 1] || '';
    if (/[*?]/.test(image)) return `taskkill /IM '${image}' uses a wildcard.`;
    if (GENERIC.has(programName(image))) return `taskkill /IM '${image}' stops every ${programName(image)} process, including other sessions and editors.`;
  }
  return null;
}

// `... | Stop-Process` or `... | xargs kill`: the kill takes its targets from the pipe.
function isPipedKill(tokens) {
  const cmd = programName(tokens[0] || '');
  return cmd === 'stop-process' || cmd === 'spps' || (cmd === 'xargs' && tokens.slice(1).some((t) => programName(t) === 'kill'));
}

// What feeds a piped kill: `pgrep node` (pkill's options) or `Get-Process node`.
function checkLister(tokens) {
  const cmd = programName(tokens[0] || '');
  if (cmd === 'pgrep') return checkPkill('pgrep', tokens.slice(1));
  if (cmd !== 'get-process' && cmd !== 'gps' && cmd !== 'ps') return null;
  const args = tokens.slice(1);
  const names = args.filter((a, k) => !a.startsWith('-') && (k === 0 || !args[k - 1].startsWith('-') || /^-(name|processname)$/i.test(args[k - 1])));
  for (const n of names.flatMap((a) => a.split(','))) {
    if (/[*?]/.test(n)) return `Get-Process '${n}' piped to a kill uses a wildcard.`;
    if (GENERIC.has(programName(n))) return `Get-Process '${n}' piped to a kill stops every ${programName(n)} process, including other sessions and editors.`;
  }
  return null;
}

// Stop-Process -Name node
function checkStopProcess(args) {
  for (let k = 0; k < args.length; k++) {
    if (!/^-(name|processname)$/i.test(args[k])) continue;
    for (const n of (args[k + 1] || '').split(',')) {
      if (/[*?]/.test(n)) return `Stop-Process -Name '${n}' uses a wildcard.`;
      if (GENERIC.has(programName(n))) return `Stop-Process -Name '${n}' stops every ${programName(n)} process, including other sessions and editors.`;
    }
  }
  return null;
}

main().catch(() => io.allow());
