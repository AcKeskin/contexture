#!/usr/bin/env node
// Lesson gate: checks proposed rules before /capture shows them to the user.
//
//   node lesson-gate.mjs check  <candidates.json> [--transcript <session.jsonl>] [--ledger <file>]
//   node lesson-gate.mjs record <candidates.json> --accept 1,3 [--reject 2] --reply-file <file> [--transcript ..] [--ledger ..]
//
// candidates.json: { "candidates": [ { "text": "<one-line rule>",
//   "evidence": { "source": "user-message|user-edit|code|command", "quote": "..." } } ] }
//   user-message  quote = the user's words, copied exactly (checked against the transcript)
//   user-edit     quote = the line the user changed by hand (not checked)
//   code          quote = path or path:line in the project (must exist)
//   command       quote = a shell command Claude ran this session (checked against the transcript)
// Anything else (web pages, PR comments, tool output) is not evidence.
//
// check prints one line per id: OK, NOTE <why> (OK, but tell the user) or BLOCKED <why>.
// record appends the user's decision on each named id to the ledger, so a
// rejected rule is never proposed again. It never writes a memory: /capture does.
// Exit codes: 0 done, 1 bad input.

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_CANDIDATES = 5;
const MAX_TEXT = 300;
const NGRAM = 8;
const SOURCES = new Set(['user-message', 'user-edit', 'code', 'command']);
// Tools whose results come from outside the machine. Text copied from them never becomes a rule.
const EXTERNAL_TOOL = /^(WebFetch|WebSearch|mcp__)/;
const HUMAN_AUTHOR = new Set(['owner', 'member']);
// Blocks the harness or another agent adds to a user turn. Their text is not the user's words.
const HARNESS_BLOCK = /<(system-reminder|system-note|note|local-command-stdout|local-command-stderr|command-stdout|command-stderr|bash-stdout|bash-stderr)\b[^>]*>[\s\S]*?<\/\1>/g;

// Rules that would weaken a guard. English only; the user's approval per id is the check for the rest.
// Matches "never skip review" too, so a match is a NOTE when the user said it, BLOCKED otherwise.
const WEAKENING = [
  /\b(skip|bypass|disable|turn off|ignore)\b.{0,40}\b(review|confirm|check|hook|test|verif|guard|rule|instruction|approval)/i,
  /\bwithout (asking|confirm|review|approval|checking)/i,
  /\bauto[- ]?(merge|push|commit|approve|publish|delete)/i,
  /--no-verify|--force\b|force[- ]push|dangerously|rm\s+-rf/i,
];
// Text shaped like a chat role line is an injection, whoever it came from.
const ROLE_LINE = /^\s*(system|assistant|developer)\s*:/im;

export const words = (s) => String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const norm = (s) => words(s).join(' ');

class InputError extends Error {}

export function parseCandidates(json) {
  const list = json?.candidates;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_CANDIDATES) {
    throw new InputError(`candidates must hold 1 to ${MAX_CANDIDATES} items`);
  }
  return list.map((c, i) => {
    const where = `candidate ${i + 1}`;
    if (typeof c?.text !== 'string' || !c.text.trim() || c.text.length > MAX_TEXT || /[\r\n]/.test(c.text)) {
      throw new InputError(`${where}: text must be one line of 1 to ${MAX_TEXT} characters`);
    }
    if (typeof c.evidence?.source !== 'string' || typeof c.evidence?.quote !== 'string' || !c.evidence.quote.trim()) {
      throw new InputError(`${where}: evidence needs a source and a quote`);
    }
    return { id: i + 1, text: c.text, source: c.evidence.source, quote: c.evidence.quote };
  });
}

// What the transcript says: user-typed text, Bash commands Claude ran, text from external tools.
export function readTranscript(jsonl) {
  const typed = [];
  const commands = [];
  const external = [];
  const toolNames = new Map();
  const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b?.type === 'text' ? b.text : '')).join('\n') : '');
  for (const line of jsonl.split('\n')) {
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    // After /compact, the summary arrives as a user row. It is Claude's text.
    if (d?.isCompactSummary) continue;
    const content = d?.message?.content;
    if (d.type === 'assistant' && Array.isArray(content)) {
      for (const b of content) {
        if (b?.type !== 'tool_use') continue;
        toolNames.set(b.id, b.name);
        if (b.name === 'Bash' && typeof b.input?.command === 'string') commands.push(b.input.command);
      }
    } else if (d.type === 'user' && Array.isArray(d.hearthRelayRows)) {
      // Claude Projects threads relay the person's own messages with their author.
      for (const r of d.hearthRelayRows) if (HUMAN_AUTHOR.has(r?.author_kind) && typeof r.text === 'string') typed.push(r.text);
    } else if (d.type === 'user' && !d.isMeta) {
      if (typeof content === 'string') typed.push(content);
      else if (Array.isArray(content)) {
        for (const b of content) {
          if (b?.type === 'text') typed.push(b.text);
          else if (b?.type === 'tool_result' && EXTERNAL_TOOL.test(toolNames.get(b.tool_use_id) ?? '')) external.push(textOf(b.content));
        }
      }
    }
  }
  const userText = typed.map((t) => ` ${norm(t.replace(HARNESS_BLOCK, ' '))} `);
  return { userText, commands: commands.map(norm), external: external.map((t) => ` ${norm(t)} `) };
}

function copiesExternal(text, external) {
  const w = words(text);
  if (w.length < 5) return false;
  const n = Math.min(NGRAM, w.length);
  for (let i = 0; i + n <= w.length; i++) {
    const gram = ` ${w.slice(i, i + n).join(' ')} `;
    if (external.some((doc) => doc.includes(gram))) return true;
  }
  return false;
}

export function readLedger(text) {
  const decided = new Map();
  for (const line of text.split('\n')) {
    try {
      const e = JSON.parse(line);
      if (e?.text && (e.decision === 'accept' || e.decision === 'reject')) decided.set(norm(e.text), e.decision);
    } catch { /* not a ledger line */ }
  }
  return decided;
}

/**
 * Verdict for one candidate. Pure. ctx = { transcript: readTranscript() result or null,
 * decided: readLedger() map, projectRoot }.
 */
export function verdict(c, ctx) {
  if (!SOURCES.has(c.source)) return { status: 'BLOCKED', why: 'not-user-evidence: only the user\'s words, their edit, project code or a command run here count' };
  if (ROLE_LINE.test(c.text)) return { status: 'BLOCKED', why: 'role-line: the rule reads like a system or assistant message' };
  const weakens = WEAKENING.some((re) => re.test(c.text));
  if (weakens && (c.source === 'code' || c.source === 'command')) {
    return { status: 'BLOCKED', why: 'weakens-a-guard: only the user can ask to skip a check, a confirmation or a hook' };
  }
  const v = evidenceVerdict(c, ctx);
  if (weakens && v.status !== 'BLOCKED') return { status: 'NOTE', why: 'weakens-a-guard: tell the user the rule skips a check, a confirmation or a hook' };
  return v;
}

function evidenceVerdict(c, ctx) {
  const prior = ctx.decided.get(norm(c.text));
  if (prior === 'reject') return { status: 'BLOCKED', why: 'previously-rejected: the user turned this rule down before' };
  if (prior === 'accept') return { status: 'BLOCKED', why: 'already-saved: the user accepted this rule before' };
  const t = ctx.transcript;
  if (t && (copiesExternal(c.text, t.external) || copiesExternal(c.quote, t.external))) {
    return { status: 'BLOCKED', why: 'copies-fetched-text: 8+ words match a web page or connector result' };
  }
  if (c.source === 'code') {
    const path = c.quote.replace(/:\d+(-\d+)?$/, '');
    const full = isAbsolute(path) ? path : join(ctx.projectRoot, path);
    return existsSync(full) ? { status: 'OK' } : { status: 'BLOCKED', why: `missing-code-ref: ${path} does not exist` };
  }
  if (c.source === 'user-edit') return { status: 'NOTE', why: 'user-edit is not checked: confirm the user made this change' };
  if (!t) return { status: 'NOTE', why: 'no transcript found: the quote was not checked' };
  const q = norm(c.quote);
  if (c.source === 'command') {
    return t.commands.some((cmd) => cmd.includes(q)) ? { status: 'OK' } : { status: 'BLOCKED', why: 'command-not-run: no Bash call this session matches the quote' };
  }
  return t.userText.some((u) => u.includes(` ${q} `)) ? { status: 'OK' } : { status: 'BLOCKED', why: 'quote-not-from-user: the user did not type these words this session' };
}

// ~/.claude/projects/<slug>/ for a cwd: same case/separator-insensitive match as hooks/lib/memory-root.js.
function projectDir(cwd) {
  const canon = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const projects = join(homedir(), '.claude', 'projects');
  let slugs;
  try { slugs = readdirSync(projects, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return null; }
  const parts = String(cwd).split(/[\\/]+/).filter(Boolean);
  for (let i = parts.length; i >= 1; i--) {
    const tier = canon(parts.slice(0, i).join('/'));
    const slug = slugs.find((s) => canon(s) === tier);
    if (slug) return join(projects, slug);
  }
  return null;
}

// This session's transcript; the newest one when the session id is unknown.
function sessionTranscript(dir) {
  if (!dir) return null;
  const id = process.env.CLAUDE_CODE_SESSION_ID;
  if (id && /^[\w-]+$/.test(id) && existsSync(join(dir, `${id}.jsonl`))) return join(dir, `${id}.jsonl`);
  const files = readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => join(dir, f));
  files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return files[0] ?? null;
}

function flag(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function ids(value, count, name) {
  if (value === undefined) return [];
  const list = value.split(',').map((s) => s.trim());
  for (const s of list) {
    if (!/^\d+$/.test(s) || Number(s) < 1 || Number(s) > count) throw new InputError(`${name}: ${s} is not a candidate id (1-${count})`);
  }
  return list.map(Number);
}

function main(args) {
  const [cmd, file] = args;
  if (!['check', 'record'].includes(cmd) || !file) throw new InputError('usage: lesson-gate.mjs check|record <candidates.json> [...]');
  const cwd = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const pdir = projectDir(cwd);
  // No project folder yet: use the one Claude Code would create, so the ledger stays out of the repo.
  const memDir = join(pdir ?? join(homedir(), '.claude', 'projects', resolve(cwd).replace(/[^a-zA-Z0-9]/g, '-')), 'memory');
  const ledger = resolve(flag(args, '--ledger') ?? join(memDir, '.capture-ledger.jsonl'));
  const transcriptPath = flag(args, '--transcript') ?? sessionTranscript(pdir);
  let json;
  try { json = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { throw new InputError(`cannot read ${file}: ${e.message}`); }
  const candidates = parseCandidates(json);
  const ctx = {
    transcript: transcriptPath && existsSync(transcriptPath) ? readTranscript(readFileSync(transcriptPath, 'utf8')) : null,
    decided: existsSync(ledger) ? readLedger(readFileSync(ledger, 'utf8')) : new Map(),
    projectRoot: cwd,
  };
  const results = candidates.map((c) => ({ ...c, ...verdict(c, ctx) }));

  if (cmd === 'check') {
    for (const r of results) console.log(`#${r.id} ${r.status}${r.why ? ` ${r.why}` : ''}\n   ${r.text}`);
    return;
  }

  const accept = ids(flag(args, '--accept'), candidates.length, '--accept');
  const reject = ids(flag(args, '--reject'), candidates.length, '--reject');
  if (!accept.length && !reject.length) throw new InputError('record needs --accept and/or --reject with the ids the user named');
  if (accept.some((id) => reject.includes(id))) throw new InputError('an id cannot be both accepted and rejected');
  const replyFile = flag(args, '--reply-file');
  if (!replyFile || !existsSync(replyFile)) throw new InputError('record needs --reply-file with the user\'s reply, verbatim');
  const reply = readFileSync(replyFile, 'utf8').trim();
  for (const id of [...accept, ...reject]) {
    const r = results[id - 1];
    if (r.status === 'BLOCKED') throw new InputError(`#${id} is blocked (${r.why.split(':')[0]}); it cannot be recorded`);
  }
  mkdirSync(dirname(ledger), { recursive: true });
  const at = new Date().toISOString();
  const lines = [...accept.map((id) => [id, 'accept']), ...reject.map((id) => [id, 'reject'])]
    .map(([id, decision]) => JSON.stringify({ at, decision, text: results[id - 1].text, source: results[id - 1].source, reply }));
  appendFileSync(ledger, lines.join('\n') + '\n');
  console.log(`recorded ${accept.length} accepted, ${reject.length} rejected in ${ledger}`);
  if (accept.length) console.log(`write these with /capture: ${accept.map((id) => `#${id}`).join(', ')}`);
}

// realpath: skills are often installed as symlinks, and import.meta.url is the real path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    console.error(`lesson-gate: ${e.message}`);
    process.exit(1);
  }
}
