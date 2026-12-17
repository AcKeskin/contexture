import { z } from "zod";
import { textResponse } from "../lib/response.js";
import { readSession, sessionFiles, transcriptDir, type TranscriptRecord } from "../lib/transcripts.js";

const SNIPPET = 220;
const CITE_MAX = 6000;

export const searchTranscriptsSchema = {
  query: z
    .string()
    .optional()
    .describe("Text to find, case-insensitive. Words separated by spaces must all appear. Omit with `cite`."),
  who: z
    .enum(["heard", "said", "ran", "any"])
    .optional()
    .describe("heard = what the user wrote, said = what the agent wrote, ran = shell commands the agent ran. Default any."),
  since_days: z.number().int().positive().optional().describe("Only sessions changed in the last N days. Default 30."),
  limit: z.number().int().positive().optional().describe("Most hits to return, newest session first. Default 20."),
  cite: z
    .string()
    .optional()
    .describe("FILE:LINE from an earlier hit: return that record in full instead of searching."),
  cwd: z.string().optional().describe("Working directory whose project's transcripts to search."),
};

export async function searchTranscriptsHandler(args: {
  query?: string;
  who?: "heard" | "said" | "ran" | "any";
  since_days?: number;
  limit?: number;
  cite?: string;
  cwd?: string;
}): Promise<{ content: { type: "text"; text: string }[] }> {
  const cwd = args.cwd ?? process.cwd();
  const dir = transcriptDir(cwd);
  if (!dir) return textResponse(`No Claude Code transcripts found for cwd ${cwd}.`);

  if (args.cite) {
    const m = /^(.+\.jsonl):(\d+)$/.exec(args.cite.trim());
    if (!m) return textResponse(`cite must look like <session>.jsonl:<line>, got ${args.cite}`);
    const [, file, n] = m;
    if (!sessionFiles(dir).some((f) => f.name === file)) return textResponse(`No transcript ${file} in ${dir}.`);
    const recs = readSession(dir, file).filter((r) => r.line === Number(n));
    if (!recs.length) return textResponse(`${args.cite}: no user text, agent text or command on that line.`);
    return textResponse(recs.map((r) => `${head(r)}\n${clip(r.text, CITE_MAX)}`).join("\n\n"));
  }

  const words = (args.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return textResponse("Pass `query` to search, or `cite` to read one record.");
  const who = args.who ?? "any";
  const limit = args.limit ?? 20;
  const cutoff = Date.now() - (args.since_days ?? 30) * 86_400_000;

  const files = sessionFiles(dir).filter((f) => f.mtime >= cutoff);
  const hits: TranscriptRecord[] = [];
  for (const f of files) {
    const recs = readSession(dir, f.name).filter(
      (r) => (who === "any" || r.who === who) && words.every((w) => r.text.toLowerCase().includes(w)),
    );
    hits.push(...recs.reverse()); // newest first within a session too
    if (hits.length >= limit) break;
  }

  const shown = hits.slice(0, limit);
  const lines = shown.map((r) => `${head(r)}  ${snippet(r.text, words[0])}`);
  const header =
    `# project-memory: search_transcripts\n` +
    `folder: ${dir}\n` +
    `sessions searched: ${files.length} | hits shown: ${shown.length}${hits.length > limit ? "+" : ""}\n` +
    `Pass cite: "<file>:<line>" for a full record.\n\n`;
  return textResponse(header + (lines.join("\n") || "No match."));
}

const head = (r: TranscriptRecord) => `${r.file}:${r.line} ${r.time.slice(0, 16).replace("T", " ")} ${r.who}`;

function clip(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) + ` … (${text.length - max} more chars)` : text;
}

/** One line around the first match. */
function snippet(text: string, word: string): string {
  const flat = text.replace(/\s+/g, " ");
  const at = Math.max(0, flat.toLowerCase().indexOf(word) - SNIPPET / 3);
  const cut = flat.slice(at, at + SNIPPET);
  return (at > 0 ? "…" : "") + cut + (at + SNIPPET < flat.length ? "…" : "");
}
