#!/usr/bin/env node
'use strict';

// Output trim: shorten long Bash output before Claude reads it.
//
//   PostToolUse (Bash)   stdout past the limits: keep the first lines, every
//                        error/warning line (plus the line after it) and the
//                        last lines; fold the rest. The full text stays on disk
//                        and the kept text names the file.
//
// Two cases:
//   - Claude Code already saved the output (past ~30,000 chars) and shows only
//     the first 2 KB: we replace that preview with start + errors + end, under
//     2 KB, and point at Claude Code's own file.
//   - Output between minChars and that limit: we save it next to Claude Code's
//     tool-results and keep up to maxChars.
// Commands that print files or diffs (cat, head, sed, git diff, ...) are left
// alone: their text is the content. A failed command (non-zero exit) can't be
// replaced by a hook, so failure output always arrives whole.
//
// Uses PostToolUse `updatedToolOutput` (Claude Code 2.1.250 or later).
// Bundle outputTrim (on by default). Options in ~/.claude/hook-config.json:
//   "outputTrim": { "minChars": 6000, "minLines": 120, "maxChars": 3000,
//                   "keepHead": 8, "keepTail": 25, "keep": ["regex"], "skip": ["regex"] }
// Idea from JuliusBrussee/caveman "read less" and yvgude/lean-ctx (Apache-2.0,
// read 2026-12-14). Fails open: on any error the output passes unchanged.

const fs = require('fs');
const path = require('path');
const io = require('./lib/hook-io');

const DEFAULTS = { minChars: 6000, minLines: 120, maxChars: 3000, keepHead: 8, keepTail: 25 };
const PREVIEW_CHARS = 1900; // Claude Code shows the first 2 KB of a saved output
const SIGNAL = /\b(error|errors|fail|failed|failing|failure|fatal|panic|exception|traceback|warn|warning|denied|not ok|assert\w*|cannot|unable)\b|✗|✘|×/i;
// Checked on each statement, so `cd x && cat f` and `git -C x diff` count too.
const READS_CONTENT = /^\s*(?:sudo\s+)?(cat|bat|less|more|head|tail|sed|awk|nl|type|jq|yq|diff|Get-Content|gc)\b|^\s*git\b[^\n]*?\s(diff|show|blame|cat-file)\b/i;
const readsContent = (cmd) => cmd.split(/[;&|\n]+/).some((part) => READS_CONTENT.test(part));

function options() {
  const cfg = io.hookConfig('outputTrim');
  const out = { ...DEFAULTS, keep: [], skip: [] };
  for (const k of Object.keys(DEFAULTS)) if (Number.isFinite(cfg[k]) && cfg[k] >= 0) out[k] = cfg[k];
  for (const k of ['keep', 'skip']) {
    for (const src of Array.isArray(cfg[k]) ? cfg[k] : []) {
      try { out[k].push(new RegExp(src, 'i')); } catch {}
    }
  }
  return out;
}

// Pick lines by priority (error lines, start, end) until the budget is used,
// then print them in order with a fold marker over each gap.
function trim(text, opts, budget) {
  const lines = text.replace(/\n$/, '').split('\n');
  const n = lines.length;
  const keepSet = new Set();
  let used = 0;
  const take = (i) => {
    if (i < 0 || i >= n || keepSet.has(i)) return true;
    const cost = Math.min(lines[i].length, 400) + 1;
    if (used + cost > budget) return false;
    keepSet.add(i);
    used += cost;
    return true;
  };
  const isSignal = (l) => SIGNAL.test(l) || opts.keep.some((re) => re.test(l));
  const signals = () => {
    for (let i = 0; i < n; i++) {
      if (!isSignal(lines[i])) continue;
      if (!take(i)) return;
      take(i + 1);
    }
  };
  // Error lines first, but only up to 40% of the budget, then the start, so
  // both always get room; the end takes what is left, then more error lines.
  const full = budget;
  budget = Math.floor(full * 0.4);
  signals();
  budget = full;
  for (let i = 0; i < Math.min(n, opts.keepHead); i++) if (!take(i)) break;
  for (let i = n - 1; i >= Math.max(0, n - opts.keepTail); i--) if (!take(i)) break;
  signals();
  const out = [];
  let gap = 0;
  for (let i = 0; i < n; i++) {
    if (!keepSet.has(i)) { gap++; continue; }
    if (gap) out.push(`[… ${gap} lines folded …]`);
    gap = 0;
    out.push(lines[i].length > 400 ? lines[i].slice(0, 400) + ' […]' : lines[i]);
  }
  if (gap) out.push(`[… ${gap} lines folded …]`);
  return { text: out.join('\n'), kept: keepSet.size, total: n };
}

// Next to Claude Code's own saved outputs, so it is cleaned up with the transcript.
function saveFull(p, text) {
  const base = p.transcript_path
    ? path.join(path.dirname(p.transcript_path), String(p.session_id || 'session'), 'tool-results')
    : path.join(io.homeClaude(), 'hook-state', 'output-trim');
  fs.mkdirSync(base, { recursive: true });
  const file = path.join(base, String(p.tool_use_id || Date.now()).replace(/[^\w-]/g, '_') + '-full.txt');
  fs.writeFileSync(file, text);
  return file;
}

function decide(p, opts) {
  if (p.hook_event_name !== 'PostToolUse' || p.tool_name !== 'Bash') return null;
  const r = p.tool_response;
  if (!r || typeof r !== 'object' || r.isImage || typeof r.stdout !== 'string') return null;
  const cmd = String((p.tool_input && p.tool_input.command) || '');
  if (readsContent(cmd) || opts.skip.some((re) => re.test(cmd))) return null;

  let full;
  let file;
  let budget;
  if (r.persistedOutputPath) {
    try { full = fs.readFileSync(r.persistedOutputPath, 'utf8'); } catch { return null; }
    file = r.persistedOutputPath;
    budget = PREVIEW_CHARS - 150 - file.length;
  } else {
    if (r.stdout.length < opts.minChars) return null;
    full = r.stdout;
    budget = opts.maxChars;
  }
  const lineCount = full.split('\n').length;
  if (lineCount < opts.minLines) return null;
  const t = trim(full, opts, budget);
  if (t.text.length >= full.length * 0.8) return null;
  if (!file) file = saveFull(p, full);
  const head = `[output-trim] Kept ${t.kept} of ${t.total} lines (start, error and warning lines, end). Full output: ${file} . Read that file for the rest.`;
  return { ...r, stdout: head + '\n' + t.text };
}

async function main() {
  const p = await io.readPayload();
  let updated = null;
  try { updated = decide(p, options()); } catch { updated = null; }
  if (!updated) io.allow();
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', updatedToolOutput: updated } }) + '\n');
  process.exit(0);
}

main().catch(() => io.allow());
