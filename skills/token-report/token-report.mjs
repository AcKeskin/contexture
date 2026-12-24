#!/usr/bin/env node
// Where this project's tokens go, from the Claude Code transcripts on this machine.
// Read-only and local: it reads ~/.claude/projects/<project>/ and sends nothing.
//
//   node token-report.mjs [--project <dir>] [--days 14] [--top 10] [--json]
//
// Sections:
//   usage       API tokens the sessions billed (input, cache write, cache read, output)
//   start-up    tokens in each session's first request: system prompt, tools,
//               skill listing, CLAUDE.md, rules and the first prompt (median, max)
//   tool output tool results by call shape (Bash first words, Read by extension,
//               MCP tool), biggest first; files read 2+ times unchanged-or-not
//   skills      installed skills never used in the window (model-visible ones
//               cost listing space every request)
//   always      CLAUDE.md files loaded every session
// Tool output sizes are estimates (chars/4). Usage numbers are what the API reported.
// Ideas from JuliusBrussee/caveman `caveman learn` and subagent-tax (Apache-2.0, read 2026-12-14).
// Exit codes: 0 report printed, 2 usage error or no transcripts.

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const est = (chars) => Math.ceil(chars / 4);

// Claude Code names a project's transcript folder after its path, every
// character other than a letter or digit turned into '-'.
export function projectSlug(dir) {
  return resolve(dir).replace(/[^a-zA-Z0-9]/g, '-');
}

export function configDir(env, home) {
  return env.CLAUDE_CONFIG_DIR || join(home, '.claude');
}

// Session transcripts and their subagent transcripts, modified within the window.
export function transcriptFiles(projectDir, sinceMs) {
  if (!existsSync(projectDir)) return [];
  const out = [];
  for (const name of readdirSync(projectDir)) {
    const p = join(projectDir, name);
    if (name.endsWith('.jsonl')) {
      if (statSync(p).mtimeMs >= sinceMs) out.push(p);
      continue;
    }
    const sub = join(p, 'subagents');
    if (existsSync(sub) && statSync(sub).isDirectory()) {
      for (const s of readdirSync(sub)) if (s.endsWith('.jsonl') && statSync(join(sub, s)).mtimeMs >= sinceMs) out.push(join(sub, s));
    }
  }
  return out;
}

function lines(file) {
  const out = [];
  for (const l of readFileSync(file, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    try { out.push(JSON.parse(l)); } catch {}
  }
  return out;
}

const RUNNERS = new Set(['npm', 'pnpm', 'yarn', 'bun', 'npx', 'git', 'cargo', 'go', 'dotnet', 'docker', 'kubectl', 'gh', 'python', 'python3', 'uv', 'make', 'gradle', './gradlew', 'mvn', 'node']);

// A call's shape: what to group tool results by.
export function shapeOf(name, input = {}) {
  if (name === 'Bash' || name === 'PowerShell') {
    const words = String(input.command || '').replace(/^\s*(cd\s+\S+\s*&&\s*)+/, '').trim().split(/\s+/).filter((w) => !/^\w+=/.test(w));
    if (!words.length) return name;
    const first = basename(words[0]);
    const second = words[1] && !words[1].startsWith('-') ? ' ' + words[1] : '';
    return `${name}: ${first}${RUNNERS.has(first) ? second : ''}`;
  }
  if (name === 'Read') return `Read: *${extname(String(input.file_path || '')) || '(no ext)'}`;
  return name;
}

function resultChars(block) {
  const c = block.content;
  if (typeof c === 'string') return c.length;
  if (Array.isArray(c)) return c.reduce((n, x) => n + (x && x.type === 'text' ? String(x.text || '').length : 0), 0);
  return 0;
}

// Web research calls: the built-in tools and MCP search/fetch tools.
const WEB = /^(WebSearch|WebFetch)$|web_?search|web_?fetch/i;
const RESEARCH_SKILL = /(^|:)(deep-)?research$/;

// The session a transcript belongs to: its own name, or its parent's for a subagent.
function sessionOf(file) {
  return basename(dirname(file)) === 'subagents' ? basename(dirname(dirname(file))) : basename(file, '.jsonl');
}

// Research sessions: any session (with its subagents) that searched or fetched the web.
function researchRuns(perSession) {
  return [...perSession.values()]
    .filter((r) => r.searches + r.fetches > 0)
    .sort((a, b) => b.tokens - a.tokens);
}

function median(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

// Usage, start-up prefix, tool output by shape, repeat reads and used skills.
export function scan(files) {
  const usage = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0, requests: 0 };
  const seen = new Set();
  const firsts = [];
  const shapes = new Map();
  const reads = new Map();
  const used = new Set();
  const perSession = new Map();
  let sessions = 0;
  for (const file of files) {
    const isSub = basename(dirname(file)) === 'subagents';
    if (!isSub) sessions++;
    const sessionKey = sessionOf(file);
    const run = perSession.get(sessionKey) || { session: sessionKey, tokens: 0, searches: 0, fetches: 0, webTokens: 0, subagents: 0, skills: [] };
    perSession.set(sessionKey, run);
    if (isSub) run.subagents++;
    const calls = new Map();
    let first = null;
    for (const d of lines(file)) {
      const m = d.message || {};
      const content = Array.isArray(m.content) ? m.content : [];
      if (d.type === 'assistant') {
        const u = m.usage;
        if (u && m.id && !seen.has(m.id)) {
          seen.add(m.id);
          usage.input += u.input_tokens || 0;
          usage.cacheWrite += u.cache_creation_input_tokens || 0;
          usage.cacheRead += u.cache_read_input_tokens || 0;
          usage.output += u.output_tokens || 0;
          usage.requests++;
          run.tokens += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.output_tokens || 0);
          if (first === null) first = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
        }
        for (const b of content) {
          if (b.type !== 'tool_use') continue;
          calls.set(b.id, b);
          if (b.name === 'Skill' && b.input && b.input.skill) {
            const name = String(b.input.skill).replace(/^.*:/, '');
            used.add(name);
            if (RESEARCH_SKILL.test(name) && !run.skills.includes(name)) run.skills.push(name);
          }
          if (WEB.test(b.name)) {
            if (/fetch/i.test(b.name)) run.fetches++;
            else run.searches++;
          }
          // A skill opened through the more-skills hub is a Read of its SKILL.md.
          const hub = b.name === 'Read' && b.input && /[\\/]skills[\\/]([^\\/]+)[\\/]SKILL\.md$/i.exec(String(b.input.file_path || ''));
          if (hub) used.add(hub[1]);
        }
      } else if (d.type === 'user') {
        const text = typeof m.content === 'string' ? m.content : '';
        for (const hit of text.matchAll(/<command-name>\/?([\w:.-]+)<\/command-name>/g)) used.add(hit[1].replace(/^.*:/, ''));
        for (const b of content) {
          if (b.type !== 'tool_result') continue;
          const call = calls.get(b.tool_use_id);
          if (!call) continue;
          const chars = resultChars(b);
          const key = shapeOf(call.name, call.input);
          const s = shapes.get(key) || { shape: key, calls: 0, tokens: 0, max: 0 };
          s.calls++;
          s.tokens += est(chars);
          s.max = Math.max(s.max, est(chars));
          shapes.set(key, s);
          if (WEB.test(call.name)) run.webTokens += est(chars);
          if (call.name === 'Read' && call.input && call.input.file_path) {
            const r = reads.get(call.input.file_path) || { file: call.input.file_path, reads: 0, tokens: 0 };
            r.reads++;
            r.tokens += est(chars);
            reads.set(call.input.file_path, r);
          }
        }
      }
    }
    if (!isSub && first !== null) firsts.push(first);
  }
  return {
    sessions,
    usage,
    startup: { sessions: firsts.length, median: median(firsts), max: firsts.length ? Math.max(...firsts) : 0 },
    tools: [...shapes.values()].sort((a, b) => b.tokens - a.tokens),
    rereads: [...reads.values()].filter((r) => r.reads > 1).sort((a, b) => b.tokens - a.tokens),
    used: [...used].sort(),
    research: researchRuns(perSession),
  };
}

function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return {};
  const out = {};
  for (const l of m[1].split(/\r?\n/)) {
    const kv = /^([\w-]+):\s*(.*)$/.exec(l);
    if (kv) out[kv[1]] = kv[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

// Installed skills: name, whether the model sees it in the listing, and the
// listing characters it costs (name + description).
export function installedSkills(dirs) {
  const out = new Map();
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      const file = join(dir, name, 'SKILL.md');
      if (!existsSync(file) || out.has(name)) continue;
      const fm = frontmatter(readFileSync(file, 'utf8'));
      const visible = fm['disable-model-invocation'] !== 'true';
      out.set(fm.name || name, { name: fm.name || name, visible, listingChars: visible ? (fm.name || name).length + (fm.description || '').length : 0 });
    }
  }
  return [...out.values()];
}

export function alwaysFiles(home, project) {
  const out = [];
  for (const [p, label] of [[join(home, '.claude', 'CLAUDE.md'), '~/.claude/CLAUDE.md'], [join(project, 'CLAUDE.md'), 'CLAUDE.md'], [join(project, '.claude', 'CLAUDE.md'), '.claude/CLAUDE.md'], [join(project, 'CLAUDE.local.md'), 'CLAUDE.local.md']]) {
    if (existsSync(p)) out.push({ file: label, tokens: est(readFileSync(p, 'utf8').length) });
  }
  return out;
}

export function researchSummary(runs, top) {
  const tokens = runs.map((r) => r.tokens);
  return {
    sessions: runs.length,
    searches: runs.reduce((n, r) => n + r.searches, 0),
    fetches: runs.reduce((n, r) => n + r.fetches, 0),
    webTokens: runs.reduce((n, r) => n + r.webTokens, 0),
    median: median(tokens),
    max: tokens.length ? Math.max(...tokens) : 0,
    runs: runs.slice(0, Math.min(top, 5)),
  };
}

export function report({ project, home, env, days, top, skillDirs }) {
  const dir = join(configDir(env, home), 'projects', projectSlug(project));
  const files = transcriptFiles(dir, Date.now() - days * 86400000);
  if (!files.length) return { error: { code: 'no-transcripts', message: `no transcripts in the last ${days} days under ${dir}`, hint: 'run it from the project folder, or pass --project <dir> or a larger --days' } };
  const s = scan(files);
  const skills = installedSkills(skillDirs);
  const unused = skills.filter((k) => !s.used.includes(k.name)).sort((a, b) => b.listingChars - a.listingChars);
  return {
    data: {
      project: resolve(project),
      transcripts: dir,
      days,
      sessions: s.sessions,
      subagentRuns: files.length - s.sessions,
      usage: s.usage,
      startup: s.startup,
      tools: s.tools.slice(0, top),
      toolTokens: s.tools.reduce((n, t) => n + t.tokens, 0),
      rereads: s.rereads.slice(0, top),
      skills: { installed: skills.length, used: s.used, unused, unusedListingChars: unused.reduce((n, k) => n + k.listingChars, 0) },
      always: alwaysFiles(home, project),
      research: researchSummary(s.research, top),
    },
  };
}

const n = (x) => Math.round(x).toLocaleString('en-US');

export function render(d) {
  const out = [];
  const u = d.usage;
  out.push(`Token report: ${d.project}, last ${d.days} days, ${d.sessions} sessions, ${d.subagentRuns} subagent runs`);
  out.push('');
  out.push(`Usage (API reported, ${n(u.requests)} requests): input ${n(u.input)}, cache write ${n(u.cacheWrite)}, cache read ${n(u.cacheRead)}, output ${n(u.output)}`);
  out.push(`Start-up: first request of a session carries ${n(d.startup.median)} tokens (median, max ${n(d.startup.max)}): system prompt, tools, skill listing, CLAUDE.md, rules and the first prompt.`);
  out.push('');
  out.push(`Tool output (estimate, chars/4), ${n(d.toolTokens)} tokens in all:`);
  out.push('  tokens    calls  biggest  shape');
  for (const t of d.tools) out.push(`  ${n(t.tokens).padStart(8)}  ${String(t.calls).padStart(5)}  ${n(t.max).padStart(7)}  ${t.shape}`);
  if (d.rereads.length) {
    out.push('');
    out.push('Files read more than once (the reread-stub hook cuts unchanged re-reads):');
    for (const r of d.rereads) out.push(`  ${n(r.tokens).padStart(8)}  ${String(r.reads).padStart(3)}x  ${r.file}`);
  }
  out.push('');
  const vis = d.skills.unused.filter((k) => k.visible);
  out.push(`Skills: ${d.skills.installed} installed, ${d.skills.used.length} used in the window. Never used and in the model's listing (${n(d.skills.unusedListingChars)} chars every request):`);
  out.push('  ' + (vis.map((k) => `${k.name} (${k.listingChars})`).join(', ') || 'none'));
  const userOnly = d.skills.unused.filter((k) => !k.visible);
  if (userOnly.length) out.push(`  Never used, not in the listing (no listing cost): ${userOnly.map((k) => k.name).join(', ')}`);
  const r = d.research;
  if (r.sessions) {
    out.push('');
    out.push(`Web research: ${r.sessions} of ${d.sessions} sessions searched or fetched the web (${r.searches} searches, ${r.fetches} fetches, results ~${n(r.webTokens)} tokens).`);
    out.push(`  API tokens per research session, subagents and cache reads included: median ${n(r.median)}, max ${n(r.max)}.`);
    out.push('    tokens  searches  fetches  subagents  session (skill)');
    for (const x of r.runs) out.push(`  ${n(x.tokens).padStart(8)}  ${String(x.searches).padStart(8)}  ${String(x.fetches).padStart(7)}  ${String(x.subagents).padStart(9)}  ${x.session}${x.skills.length ? ` (${x.skills.join(', ')})` : ''}`);
  }
  out.push('');
  out.push('Loaded every session: ' + (d.always.map((a) => `${a.file} ~${n(a.tokens)}`).join(', ') || 'no CLAUDE.md'));
  return out.join('\n');
}

function arg(args, name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
}

function main(args) {
  const json = args.includes('--json');
  const days = Number(arg(args, '--days', 14));
  const top = Number(arg(args, '--top', 10));
  if (!Number.isFinite(days) || days <= 0 || !Number.isFinite(top) || top < 0) {
    const hint = 'usage: token-report.mjs [--project <dir>] [--days 14] [--top 10] [--json]';
    if (json) console.log(JSON.stringify({ ok: false, error: { code: 'usage', message: 'bad --days or --top', hint } }, null, 2));
    else console.error(hint);
    process.exit(2);
  }
  const home = homedir();
  const here = dirname(realpathSync(fileURLToPath(import.meta.url)));
  const project = arg(args, '--project', process.cwd());
  const skillDirs = [join(here, '..'), join(configDir(process.env, home), 'skills'), join(project, '.claude', 'skills')];
  const r = report({ project, home, env: process.env, days, top: top || Infinity, skillDirs });
  if (r.error) {
    if (json) console.log(JSON.stringify({ ok: false, error: r.error }, null, 2));
    else console.error(`${r.error.message}\n${r.error.hint}`);
    process.exit(2);
  }
  console.log(json ? JSON.stringify({ ok: true, data: r.data }, null, 2) : render(r.data));
}

// realpath: skills are often installed as symlinks, and import.meta.url is the real path.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
