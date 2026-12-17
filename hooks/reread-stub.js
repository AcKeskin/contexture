#!/usr/bin/env node
'use strict';

// Re-read stub: when Claude reads a file again and nothing changed, send a
// one-line note instead of the whole file again.
//
//   PostToolUse (Read)          same file, same lines, same content as a read
//                               earlier in this context: replace the result
//                               with a stub. The real read still ran, so Claude
//                               Code's read-before-edit check is satisfied.
//   PreCompact, SessionStart    compaction drops the earlier reads from context:
//   (compact)                   forget them all
//
// One stub per read: the stub says to read again for the full text, and the
// next read of that file passes whole. Keyed per session and per subagent
// (agent_id), since a subagent can't see the main thread's reads. Files under
// minChars pass, since a stub saves little on them. Only a read from the last
// maxAgeMinutes is stubbed: Claude Code can clear old tool results from context
// without a compaction ("[Old tool result content cleared]").
//
// Uses PostToolUse `updatedToolOutput` (Claude Code 2.1.250 or later).
// Bundle rereadStub (on by default). Options in ~/.claude/hook-config.json:
//   "rereadStub": { "minChars": 2000, "maxAgeMinutes": 5 }
// Idea from yvgude/lean-ctx read dedup (Apache-2.0, read 2026-12-14). Fails open.

const fs = require('fs');
const crypto = require('crypto');
const io = require('./lib/hook-io');

const DEFAULT_MIN_CHARS = 2000;
const DEFAULT_MAX_AGE_MINUTES = 5;

function minChars() {
  const v = io.hookConfig('rereadStub').minChars;
  return Number.isFinite(v) && v >= 0 ? v : DEFAULT_MIN_CHARS;
}

function maxAgeMs() {
  const v = io.hookConfig('rereadStub').maxAgeMinutes;
  return (Number.isFinite(v) && v >= 0 ? v : DEFAULT_MAX_AGE_MINUTES) * 60000;
}

function statePath(p) {
  return io.hookStateFile('reread-stub', io.sessionId(p));
}

function load(file) {
  const s = io.readJsonIfExists(file);
  return s && typeof s.reads === 'object' && s.reads ? s : { reads: {} };
}

function save(file, s) {
  io.writeFileAtomic(file, JSON.stringify(s));
}

function clock(ms) {
  const d = new Date(ms);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function readKey(p, f) {
  const input = p.tool_input || {};
  return [p.agent_id || 'main', io.normalise(String(f.filePath || input.file_path || '')), f.startLine || input.offset || 1, f.numLines || input.limit || ''].join('|');
}

function stubbed(f, at) {
  return {
    ...f,
    content: `[reread-stub] Unchanged since your Read of this file at ${clock(at)} (same lines, same content), so the text should be in your context above. If it is not there (cleared), or you need the full text here, Read it again.`,
    numLines: 1,
  };
}

async function main() {
  const p = await io.readPayload();
  const event = p.hook_event_name;
  if (event === 'PreCompact' || (event === 'SessionStart' && p.source === 'compact')) {
    const file = statePath(p);
    if (fs.existsSync(file)) save(file, { reads: {} });
    io.allow();
  }
  if (event !== 'PostToolUse' || p.tool_name !== 'Read') io.allow();
  const r = p.tool_response;
  const f = r && r.type === 'text' && r.file;
  if (!f || typeof f.content !== 'string' || f.content.length < minChars()) io.allow();

  const file = statePath(p);
  const s = load(file);
  const key = readKey(p, f);
  const hash = crypto.createHash('sha1').update(f.content).digest('hex');
  const prev = s.reads[key];
  const now = Date.now();
  if (prev && prev.hash === hash && !prev.stubbed && now - prev.at <= maxAgeMs()) {
    s.reads[key] = { ...prev, stubbed: true };
    save(file, s);
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', updatedToolOutput: { ...r, file: stubbed(f, prev.at) } } }) + '\n');
    process.exit(0);
  }
  s.reads[key] = { hash, at: now, stubbed: false };
  save(file, s);
  io.allow();
}

main().catch(() => io.allow());
