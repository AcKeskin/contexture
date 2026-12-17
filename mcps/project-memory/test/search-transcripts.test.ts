// Unit tests for tools/search-transcripts.ts: who-filters, skipping
// re-injected text, and cite.

import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

import { searchTranscriptsHandler } from "../src/tools/search-transcripts.js";

const projectDir = mkdtempSync(join(tmpdir(), "transcripts-proj-"));
const slugDir = join(homedir(), ".claude", "projects", projectDir.replace(/[^A-Za-z0-9]/g, "-"));
mkdirSync(join(slugDir, "s1", "subagents"), { recursive: true });

const t = "2026-12-13T10:00:00.000Z";
const user = (content: unknown, extra = {}) => JSON.stringify({ type: "user", timestamp: t, message: { role: "user", content }, ...extra });
const agent = (content: unknown[]) => JSON.stringify({ type: "assistant", timestamp: t, message: { role: "assistant", content } });
writeFileSync(
  join(slugDir, "s1.jsonl"),
  [
    user("<system-reminder>Always use pnpm for the checkout service</system-reminder>"),
    user("Let's keep the checkout retries at 3, not 5."),
    agent([{ type: "thinking", thinking: "checkout retries" }, { type: "text", text: "OK, checkout retries stay at 3." }]),
    agent([{ type: "tool_use", name: "Bash", input: { command: "pnpm test checkout" } }]),
    user([{ type: "tool_result", content: "checkout ok" }]),
    user("This session is being continued from a previous conversation. checkout", { isCompactSummary: true }),
    user("<session-context>checkout rules</session-context>", { isMeta: true }),
    JSON.stringify({ type: "queue-operation", content: "checkout queued" }),
    JSON.stringify({ type: "attachment", timestamp: t, attachment: { type: "queued_command", prompt: "also check the checkout page" } }),
    "{torn",
  ].join("\n"),
);
writeFileSync(join(slugDir, "s1", "subagents", "a.jsonl"), user("checkout from a subagent"));

const text = (r: { content: { text: string }[] }) => r.content[0].text;
const hits = (out: string) => out.split("\n").filter((l) => /^s1\.jsonl:\d+ /.test(l));

after(() => {
  rmSync(slugDir, { recursive: true, force: true });
  rmSync(projectDir, { recursive: true, force: true });
});

describe("search_transcripts", () => {
  it("finds heard, said and ran, newest first, and skips injected text", async () => {
    const got = hits(text(await searchTranscriptsHandler({ query: "checkout", cwd: projectDir })));
    assert.deepEqual(
      got.map((l) => l.split(" ").slice(0, 1).concat(l.split(" ")[3]).join(" ")),
      ["s1.jsonl:9 heard", "s1.jsonl:4 ran", "s1.jsonl:3 said", "s1.jsonl:2 heard"],
    );
  });

  it("filters by who and needs every word", async () => {
    const heard = hits(text(await searchTranscriptsHandler({ query: "retries 3", who: "heard", cwd: projectDir })));
    assert.equal(heard.length, 1);
    assert.match(heard[0], /^s1\.jsonl:2 2026-12-13 10:00 heard  Let's keep the checkout retries at 3/);
    assert.equal(hits(text(await searchTranscriptsHandler({ query: "retries 7", cwd: projectDir }))).length, 0);
  });

  it("cites one record in full", async () => {
    assert.match(text(await searchTranscriptsHandler({ cite: "s1.jsonl:4", cwd: projectDir })), /ran\npnpm test checkout$/);
    assert.match(text(await searchTranscriptsHandler({ cite: "s1.jsonl:1", cwd: projectDir })), /no user text/);
    assert.match(text(await searchTranscriptsHandler({ cite: "../x.jsonl:1", cwd: projectDir })), /No transcript/);
  });

  it("says so when the project has no transcripts", async () => {
    assert.match(text(await searchTranscriptsHandler({ query: "x", cwd: join(tmpdir(), "no-such-proj-xyz") })), /No Claude Code transcripts/);
  });
});
