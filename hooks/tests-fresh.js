#!/usr/bin/env node
'use strict';

// Tests fresh: don't let a turn end with code edited after the last test run.
//
//   PostToolUse (Write, Edit, ...)    a code file changed: note it
//   PostToolUse / Failure (Bash)      a test command ran: note it
//   Stop                              code changed since the last test run: ask
//                                     Claude once to run it again or say why not
//
// Only fires after a test command ran in this session, so it knows the project
// has tests and how they run. Docs and .claude/ edits don't count. Asks once per
// new edit: after Claude answers, later stops pass until code changes again.
// Off by default (testsFresh bundle). From itsthecsguy/ratchet (MIT, read 2026-11-30), which asks for a
// passing run; here a failing run counts, so Claude can stop to report it. Fails open.

const fs = require('fs');
const io = require('./lib/hook-io');

const EDIT_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const NOT_CODE = /\.(md|mdx|markdown|txt|rst|adoc|png|jpe?g|gif|svg|webp|ico|pdf|lock)$|(^|[\\/])\.claude[\\/]|(^|[\\/])(LICENSE|CHANGELOG|README)[^\\/]*$/i;
const TEST_CMD = /\b(npm|pnpm|yarn|bun)\s+(run\s+)?test\b|\bnode\s+--test\b|\bnpx\s+(jest|vitest|mocha|playwright\s+test)\b|(^\s*|[;&|(]\s*|\b(uv|poetry|pipenv|bundle\s+exec)\s+(run\s+)?)(pytest|jest|vitest|mocha|rspec|phpunit|ctest)\b|\bpython\d?(\.\d+)?\s+-m\s+(pytest|unittest)\b|\b(cargo|go|dotnet|mix|swift|deno|flutter)\s+test\b|\b(gradlew?|mvn)\b[^|;&]*\btest\b|\bmake\s+(test|check)\b/;

function statePath(p) {
  return io.hookStateFile('tests-fresh', io.sessionId(p));
}

function load(file) {
  const s = io.readJsonIfExists(file);
  return s && typeof s.seq === 'number' ? s : { seq: 0 };
}

function save(file, s) {
  try {
    io.writeFileAtomic(file, JSON.stringify(s) + '\n');
  } catch {
    // Not fatal: at worst the next Stop misses one edit.
  }
}

// Returns the next state, or null when the event changes nothing.
function record(p, s) {
  const input = p.tool_input || {};
  if (EDIT_TOOLS.has(p.tool_name)) {
    const file = String(input.file_path || input.notebook_path || '');
    if (!file || NOT_CODE.test(file)) return null;
    return { ...s, seq: s.seq + 1, editedAt: s.seq + 1, editedFile: file };
  }
  if (p.tool_name === 'Bash' && TEST_CMD.test(String(input.command || ''))) {
    return { ...s, seq: s.seq + 1, testedAt: s.seq + 1, testCmd: String(input.command).slice(0, 120) };
  }
  return null;
}

function staleReason(s) {
  if (!s.testCmd || !(s.editedAt > s.testedAt) || !(s.editedAt > (s.askedAt || 0))) return null;
  return `Code changed after the last test run (last edit: ${s.editedFile}). ` +
    `Run the tests again (\`${s.testCmd}\`) before you finish, or tell the user why not.`;
}

async function main() {
  const p = await io.readPayload();
  const event = p.hook_event_name;
  const file = statePath(p);
  if (event === 'PostToolUse' || event === 'PostToolUseFailure') {
    const next = record(p, load(file));
    if (next) save(file, next);
    return;
  }
  if (event !== 'Stop' || p.stop_hook_active || !fs.existsSync(file)) return;
  const s = load(file);
  const reason = staleReason(s);
  if (!reason) return;
  // Asked about this edit: don't ask again until a newer one.
  save(file, { ...s, askedAt: s.editedAt });
  process.stdout.write(JSON.stringify({ decision: 'block', reason }) + '\n');
}

main()
  .catch(() => {})
  .finally(() => process.exit(0));
