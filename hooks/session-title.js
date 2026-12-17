#!/usr/bin/env node
'use strict';

// SessionStart (startup) and UserPromptSubmit: name the session after its work,
// e.g. "checkout-flow · feat/checkout", so a list of sessions reads at a glance.
// No model call. The name is the active slug of .claude/plans/INDEX.md (else
// specs/INDEX.md), else the project folder, plus the git branch.
//
// At startup it always sets the title. On a prompt it sets it only when the
// name changed since it last set one (a branch switch, a new slug), and never
// after the title was changed by anyone else: the transcript's last
// custom-title record must still be the one this hook wrote.
//
// ~/.claude/hook-config.json `sessionTitle.format` overrides the pattern; it
// may use {name}, {slug}, {project}, {branch}. Default "{name} · {branch}".
// From unisong/agent-title-sync (MIT, read 2026-12-13). Fails open.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const io = require('./lib/hook-io');

const DEFAULT_FORMAT = '{name} · {branch}';
const MAX_TITLE = 80;
const TAIL_BYTES = 256 * 1024;

// The single active slug of an INDEX.md table (`| slug | v2 | active |`), or
// `default` when it is active; null when none or several are.
function activeSlug(md) {
  const active = [];
  for (const line of String(md).split(/\r?\n/)) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells[1] && /^v\d+$/.test(cells[2] || '') && (cells[3] || '').toLowerCase() === 'active') active.push(cells[1]);
  }
  if (active.includes('default')) return 'default';
  return active.length === 1 ? active[0] : null;
}

function readSlug(root) {
  for (const rel of ['.claude/plans/INDEX.md', '.claude/specs/INDEX.md']) {
    try {
      const slug = activeSlug(fs.readFileSync(path.join(root, rel), 'utf8'));
      if (slug) return slug;
    } catch {
      // no index here
    }
  }
  return '';
}

function readBranch(root) {
  try {
    const out = execFileSync('git', ['-C', root, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000 }).trim();
    return out === 'HEAD' ? '' : out;
  } catch {
    return '';
  }
}

function makeTitle(format, parts) {
  const name = parts.slug || parts.project;
  const filled = String(format).replace(/\{(name|slug|project|branch)\}/g, (_, k) => (k === 'name' ? name : parts[k] || ''));
  // Drop separators left dangling by an empty part (no git, no slug).
  const title = filled.replace(/^[\s·|:/-]+|[\s·|:/-]+$/g, '').replace(/\s{2,}/g, ' ');
  return title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1)}…` : title;
}

// The last custom-title in the transcript's tail, or null when none is there.
function lastCustomTitle(transcriptPath) {
  try {
    const fd = fs.openSync(transcriptPath, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const start = Math.max(0, size - TAIL_BYTES);
      const buf = Buffer.alloc(size - start);
      fs.readSync(fd, buf, 0, buf.length, start);
      const lines = buf.toString('utf8').split('\n').filter((l) => l.includes('"custom-title"'));
      for (let i = lines.length - 1; i >= 0; i--) {
        try {
          const rec = JSON.parse(lines[i]);
          if (rec.type === 'custom-title') return rec.customTitle;
        } catch {
          // first line of the tail may be cut
        }
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    // no transcript yet
  }
  return null;
}

function setTitle(event, title) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, sessionTitle: title } }) + '\n');
  process.exit(0);
}

async function main() {
  const payload = (await io.readPayload()) || {};
  const event = payload.hook_event_name || payload.hookEventName || '';
  if (event !== 'SessionStart' && event !== 'UserPromptSubmit') return io.allow();
  const root = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
  const format = io.hookConfig('sessionTitle').format || DEFAULT_FORMAT;
  const title = makeTitle(format, { slug: readSlug(root), project: path.basename(path.resolve(root)), branch: readBranch(root) });
  if (!title) return io.allow();

  const stateFile = io.hookStateFile('session-title', io.sessionId(payload));
  let state = {};
  try {
    state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  } catch {
    // first call this session
  }
  if (event === 'UserPromptSubmit') {
    if (!state.title || state.title === title) return io.allow();
    const current = lastCustomTitle(payload.transcript_path || '');
    if (current !== null && current !== state.title) return io.allow();
  }
  try {
    io.writeFileAtomic(stateFile, JSON.stringify({ title }));
  } catch {
    // no state: a later prompt won't retitle, which is the safe side
  }
  setTitle(event, title);
}

// Called on load: plugin installs run this file through plugin-gate.js's require.
main().catch(() => io.allow());
