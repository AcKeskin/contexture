// Read Claude Code session transcripts (~/.claude/projects/<slug>/*.jsonl) as
// who-said-what records, skipping text the harness re-injects (CLAUDE.md,
// reminders, compaction summaries) so a search hits what was actually said.
// From chad-loder/tx-rs (MIT, read 2026-12-13): heard / said / ran verbs.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { PROJECTS_ROOT, canon } from "./paths.js";

export type Who = "heard" | "said" | "ran";

export interface TranscriptRecord {
  file: string;
  line: number;
  time: string;
  who: Who;
  text: string;
}

// Wrappers the harness adds to user turns; their insides are not the user's words.
const INJECTED_BLOCK =
  /<(system-reminder|command-name|command-message|command-args|local-command-stdout|local-command-stderr|session-context|project-memory)[^>]*>[\s\S]*?<\/\1[^>]*>/g;
const INJECTED_START = /^(Caveat: The messages below|This session is being continued)/;
const COMMAND_TOOLS = new Set(["Bash", "PowerShell"]);

/** The transcript folder for a cwd: the nearest ancestor whose slug has .jsonl files. */
export function transcriptDir(cwd: string): string | null {
  if (!existsSync(PROJECTS_ROOT)) return null;
  const byCanon = new Map<string, string>();
  for (const d of readdirSync(PROJECTS_ROOT, { withFileTypes: true })) {
    if (d.isDirectory()) byCanon.set(canon(d.name), d.name);
  }
  const parts = cwd.split(/[\\/]+/).filter(Boolean);
  for (let i = parts.length; i >= 1; i--) {
    const slug = byCanon.get(canon(parts.slice(0, i).join("/")));
    if (slug && sessionFiles(join(PROJECTS_ROOT, slug)).length) return join(PROJECTS_ROOT, slug);
  }
  return null;
}

/** Top-level session files, newest first. Subagent transcripts in subfolders are left out. */
export function sessionFiles(dir: string): { name: string; mtime: number }[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith(".jsonl"))
    .map((d) => ({ name: d.name, mtime: statSync(join(dir, d.name)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
}

/** Decode one JSONL line into zero or more records. */
export function decodeLine(raw: string, file: string, line: number): TranscriptRecord[] {
  let r: any;
  try {
    r = JSON.parse(raw);
  } catch {
    return []; // a torn last line while the session is writing
  }
  const time = typeof r.timestamp === "string" ? r.timestamp : "";
  // A message typed while the agent was busy is stored as a queued_command attachment.
  if (r.type === "attachment" && r.attachment?.type === "queued_command" && typeof r.attachment.prompt === "string") {
    const text = r.attachment.prompt.replace(INJECTED_BLOCK, "").trim();
    return text ? [{ file, line, time, who: "heard", text }] : [];
  }
  if ((r.type !== "user" && r.type !== "assistant") || r.isMeta || r.isCompactSummary) return [];
  const content = r.message?.content;
  const blocks: any[] = typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? content : [];
  const out: TranscriptRecord[] = [];
  for (const b of blocks) {
    if (r.type === "user" && b.type === "text") {
      const text = String(b.text ?? "").replace(INJECTED_BLOCK, "").trim();
      if (text && !INJECTED_START.test(text)) out.push({ file, line, time, who: "heard", text });
    } else if (r.type === "assistant" && b.type === "text" && String(b.text ?? "").trim()) {
      out.push({ file, line, time, who: "said", text: String(b.text).trim() });
    } else if (r.type === "assistant" && b.type === "tool_use" && COMMAND_TOOLS.has(b.name) && b.input?.command) {
      out.push({ file, line, time, who: "ran", text: String(b.input.command) });
    }
  }
  return out;
}

export function readSession(dir: string, file: string): TranscriptRecord[] {
  return readFileSync(join(dir, file), "utf8")
    .split("\n")
    .flatMap((raw, i) => (raw ? decodeLine(raw, file, i + 1) : []));
}
