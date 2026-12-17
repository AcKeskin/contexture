#!/usr/bin/env node
'use strict';

// Notice a lesson learned the hard way: a command failed, files were edited,
// then the same command passed. Ask Claude once per session to offer /capture
// with a `commands:` trigger, so file-history-precheck shows it before that
// command next time.
//
//   PostToolUseFailure (Bash, PowerShell)   remember the failed command
//   PostToolUse (Bash, PowerShell)          the same command passed and the
//                                           transcript has an edit after the
//                                           failure: one advisory line
//
// Read-only commands (ls, cat, grep, git status...) are ignored, and so is a
// rerun with no edit in between (flaky, not fixed). It never writes a memory.
// From NHTanvir/agent-lessons-memory's Stop suggestion (MIT, read 2026-12-16).
// Advisory only. Fails open.

const fs = require('fs');
const io = require('./lib/hook-io');

const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);
const EDIT_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const READ_ONLY = /^(cd|ls|dir|cat|type|head|tail|less|echo|pwd|which|where|grep|rg|find|wc|stat|tree|git (status|log|diff|show|branch|fetch|remote))\b/;
const MAX_FAILED = 20;
const MAX_TRANSCRIPT = 8 * 1024 * 1024;

function normal(command) {
  return String(command).trim().replace(/\s+/g, ' ');
}

function load(file) {
  const s = io.readJsonIfExists(file);
  return s && Array.isArray(s.failed) ? s : { failed: [], nudged: false };
}

function save(file, state) {
  try { io.writeFileAtomic(file, JSON.stringify(state)); } catch {}
}

// True when the transcript shows an edit tool call at or after `since` (ms).
function editedSince(transcriptPath, since) {
  if (!transcriptPath) return false;
  let text;
  try {
    const stat = fs.statSync(transcriptPath);
    const fd = fs.openSync(transcriptPath, 'r');
    const size = Math.min(stat.size, MAX_TRANSCRIPT);
    const buf = Buffer.alloc(size);
    fs.readSync(fd, buf, 0, size, stat.size - size);
    fs.closeSync(fd);
    text = buf.toString('utf8');
  } catch {
    return false;
  }
  for (const line of text.split('\n')) {
    if (!line.includes('"tool_use"')) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    const at = Date.parse(entry.timestamp || '');
    if (!(at >= since)) continue;
    const content = entry.message && Array.isArray(entry.message.content) ? entry.message.content : [];
    if (content.some((c) => c && c.type === 'tool_use' && EDIT_TOOLS.has(c.name))) return true;
  }
  return false;
}

async function main() {
  const payload = await io.readPayload();
  if (!SHELL_TOOLS.has(payload.tool_name)) return io.allow();
  const raw = payload.tool_input && payload.tool_input.command;
  if (typeof raw !== 'string') return io.allow();
  const command = normal(raw);
  if (READ_ONLY.test(command)) return io.allow();

  const file = io.hookStateFile('fix-lesson', io.sessionId(payload));
  const state = load(file);
  if (state.nudged) return io.allow();

  if (payload.hook_event_name === 'PostToolUseFailure') {
    state.failed = [...state.failed.filter((f) => f.command !== command), { command, at: Date.now() }].slice(-MAX_FAILED);
    save(file, state);
    return io.allow();
  }

  const failed = state.failed.find((f) => f.command === command);
  if (!failed) return io.allow();
  state.failed = state.failed.filter((f) => f !== failed);
  if (!editedSince(payload.transcript_path, failed.at)) {
    save(file, state);
    return io.allow();
  }
  state.nudged = true;
  save(file, state);
  const glob = command.split(/\s+/).slice(0, 2).join(' ') + '*';
  io.advise(
    `\`${command.slice(0, 120)}\` failed earlier this session and passes after your edits. ` +
    'If the cause is not obvious from the code (an environment quirk, an order of steps, a flag), offer the user /capture as a lesson ' +
    `with \`commands: ["${glob}"]\` in its front matter, so it shows before this command next time. Skip it if the fix speaks for itself. Once per session.`
  );
}

main().catch(() => io.allow());
