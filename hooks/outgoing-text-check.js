#!/usr/bin/env node
'use strict';

// Hold text that leaves the machine once when it carries a placeholder or a
// chatbot leftover: commit messages and GitHub PR, issue, review, comment and
// release text.
//
//   PreToolUse (Bash, PowerShell)   git commit -m/-F, gh pr|issue|release
//                                   create|edit|comment|review, gh api with a
//                                   body, title or notes field
//
// The command text is scanned (heredocs included), plus any file it sends
// (-F, --file, --body-file, --notes-file, --input, field=@file). A hit blocks
// once with what was found; the same command repeated unchanged goes through,
// for text that must stay as it is (a quote, a test fixture).
//
// Bundle outgoingText (on by default). Options in ~/.claude/hook-config.json:
//   "outgoingText": {
//     "skip": ["residue"],          kinds to turn off: placeholder, residue, markup
//     "extra": ["\\bDRAFT\\b"]      more patterns (regex source), held as "extra"
//   }
//
// Pattern lists from cwaku/longhand scripts/check.py (MIT, read 2026-12-16).
// Fails open (allow) on malformed payload or an unreadable file.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const io = require('./lib/hook-io');

const KINDS = {
  placeholder: [
    // Not a Markdown link, and not the "[Insert]" key.
    /\[(?:Your\b|Recipient\b|Company Name\b|(?:Insert|Describe|[Ll]ink to|Add|Replace) )[^\]\n]{0,80}\](?!\(|\[|: ?http)/,
    /<(?:insert|your|replace|add)[ _-][^>\n]{1,60}>/i,
    /\bINSERT_(?:[A-Z0-9]+_)*(?:URL|HERE|SOURCE)(?:_[A-Z0-9]+)*\b|\bPASTE_[A-Z_]+_HERE\b/,
    /\b(?:TODO|TBD|FIXME):? ?(?:fill|add|insert|write|describe)\b/i,
    /\blorem ipsum\b/i,
    /\b20\d\d-(?:\d\d|[Xx]{2})-[Xx]{2}\b/,
  ],
  residue: [
    /\bI hope this helps\b/i,
    /\bLet me know if you\b/i,
    /\bWould you like me to\b/i,
    /\bIs there anything else I can\b/i,
    /\bAs an AI(?: language model)?\b/,
    /\bGreat question\b/i,
    /\bCertainly!/,
    /\bHere(?:'s| is) (?:a|an|the) (?:updated |revised |suggested )?(?:commit message|PR description|pull request description|release notes)\b/i,
  ],
  markup: [
    /contentReference\[oaicite|oai_citation/,
    /\[cite:\s*\d[\d,\s]*\]/,
    /\[attached_file:\d+\]|\[web:\d+\]/,
    /utm_source=(?:chatgpt\.com|openai|copilot\.com)/,
  ],
};

const FILE_FLAGS = new Set(['-F', '--file', '--body-file', '--notes-file', '--input']);

// The part of a command that sends text out, or null.
function outgoing(command) {
  const git = command.match(/\bgit\b[^\n;&|]*?\scommit\b([\s\S]*)/);
  if (git && /(^|\s)(-m|-F|--message|--file)(\s|=|$)|\s-[a-zA-Z]*m/.test(git[1])) return { kind: 'commit message', text: git[1] };
  const gh = command.match(/\bgh\s+(pr|issue|release)\s+(create|edit|comment|review)\b([\s\S]*)/);
  if (gh) return { kind: `gh ${gh[1]} ${gh[2]}`, text: gh[3] };
  const api = command.match(/\bgh\s+api\b([\s\S]*)/);
  if (api && /(?:-[fF]|--field|--raw-field)\s+['"]?(body|title|notes|message)=|--input\b/.test(api[1])) return { kind: 'gh api', text: api[1] };
  return null;
}

// Files the command sends: `-F path`, `--body-file=path`, `-F body=@path`.
function sentFiles(text) {
  const out = [];
  const words = text.match(/"[^"]*"|'[^']*'|\S+/g) || [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/^["']|["']$/g, '');
    const eq = w.match(/^(--[\w-]+)=(.+)$/);
    if (eq && FILE_FLAGS.has(eq[1])) out.push(eq[2]);
    else if (FILE_FLAGS.has(w) && words[i + 1]) {
      const next = words[i + 1].replace(/^["']|["']$/g, '');
      const field = next.match(/^\w+=@(.+)$/);
      if (field) out.push(field[1]);
      else if (!/^\w+=/.test(next) && next !== '-') out.push(next);
    }
  }
  return out;
}

function readSent(file, cwd) {
  try {
    const p = path.resolve(cwd, file);
    const stat = fs.statSync(p);
    return stat.isFile() && stat.size < 512 * 1024 ? fs.readFileSync(p, 'utf8') : '';
  } catch {
    return '';
  }
}

function findings(text, config) {
  const skip = new Set([].concat(config.skip || []));
  const kinds = Object.entries(KINDS).filter(([k]) => !skip.has(k));
  const extra = [].concat(config.extra || []).flatMap((src) => {
    try { return [new RegExp(src)]; } catch { return []; }
  });
  if (extra.length) kinds.push(['extra', extra]);
  const out = [];
  for (const [kind, patterns] of kinds) {
    for (const re of patterns) {
      const m = text.match(re);
      if (m) out.push(`${kind}: "${m[0].trim().slice(0, 60)}"`);
    }
  }
  return out;
}

function stateFile(payload) {
  return io.hookStateFile('outgoing-text', io.sessionId(payload));
}

async function main() {
  const payload = await io.readPayload();
  const command = payload && payload.tool_input && payload.tool_input.command;
  if (typeof command !== 'string') io.allow();
  const out = outgoing(command);
  if (!out) io.allow();

  const config = io.hookConfig('outgoingText');
  const cwd = (payload && payload.cwd) || process.cwd();
  const text = [out.text, ...sentFiles(out.text).map((f) => readSent(f, cwd))].join('\n');
  const hits = findings(text, config);
  if (!hits.length) io.allow();

  const file = stateFile(payload);
  const hash = crypto.createHash('sha256').update(command).digest('hex').slice(0, 16);
  const held = (io.readJsonIfExists(file) || {}).held || [];
  if (held.includes(hash)) {
    try { io.writeFileAtomic(file, JSON.stringify({ held: held.filter((h) => h !== hash) })); } catch {}
    io.allow();
  }
  try { io.writeFileAtomic(file, JSON.stringify({ held: [...held, hash].slice(-20) })); } catch {}
  io.block(
    `Held this ${out.kind} once: it looks like it still has ${hits.join(', ')}. ` +
    'Fix the text and run it again. If the text must stay as it is (a quote, a fixture), repeat the same command unchanged and it goes through. ' +
    'Turn off with the outgoingText bundle, or a kind with outgoingText.skip in ~/.claude/hook-config.json.'
  );
}

// Runs on load: plugin-gate require()s this file.
main().catch(() => io.allow());
