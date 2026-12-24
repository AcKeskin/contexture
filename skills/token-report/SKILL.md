---
name: token-report
description: "Show where this project's tokens go, from the Claude Code transcripts on this machine: API usage, the start-up cost of each session, tool output by call shape, files read again, installed skills never used, CLAUDE.md size. Read-only, local. Use on /token-report."
disable-model-invocation: true
---

# token-report

One report on what this project's sessions spend tokens on, so a fix can go where the tokens are. It reads `~/.claude/projects/<project>/` (and `$CLAUDE_CONFIG_DIR` when set), never edits anything and sends nothing.

## Run

```sh
node ~/.claude/skills/token-report/token-report.mjs [--project <dir>] [--days 14] [--top 10] [--json]
```

Plugin installs: `${CLAUDE_PLUGIN_ROOT}/skills/token-report/token-report.mjs`. Run it from the project folder, or pass `--project`. `--top 0` lists every row.

## Sections

| Section | What it shows | Source |
| --- | --- | --- |
| Usage | input, cache write, cache read and output tokens of every request in the window | API usage in the transcripts (exact) |
| Start-up | tokens in each session's first request (median, max): system prompt, tools, skill listing, CLAUDE.md, rules and the first prompt | first request's usage (exact) |
| Tool output | tool results grouped by shape (Bash first words, Read by file extension, MCP tool name), biggest first | result text, chars/4 (estimate) |
| Files read more than once | per file: reads and tokens | same |
| Skills | installed skills never used in the window; model-visible ones with the listing characters they cost every request | Skill calls and typed `/commands` in the transcripts, `SKILL.md` frontmatter |
| Web research | sessions (with their subagents) that searched or fetched the web: API tokens, searches, fetches, the research skill used | API usage (exact) and tool calls |
| Loaded every session | `~/.claude/CLAUDE.md`, `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md` | file size, chars/4 |

## After the report

Say what the biggest rows are and the fix that fits each, then ask before changing anything:

- A Bash shape with big output: the `outputTrim` hook, a narrower command, or a `keep`/`skip` pattern under `outputTrim` in `~/.claude/hook-config.json`.
- Files read many times: the `rereadStub` hook, or a codemap entry so the file is read less.
- A big start-up number: never-used model-visible skills (hide them with `skillOverrides` in settings.json), MCP servers (`node scripts/mcp-tool-cost.js` in contexture), CLAUDE.md size.
- Research sessions far above the median: was the question a lookup run as a survey? `/research` sizes the question and caps the search.
- Never say a fix saves a number of tokens before a second report shows it. The report covers what was spent, not what a fix would return.

Ideas from JuliusBrussee/caveman `caveman learn` and `subagent-tax` (Apache-2.0, read 2026-12-14).
