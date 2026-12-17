---
name: docs-drift
description: "Find docs and memory notes that still name a flag, export, env var or file the code removed or renamed in recent commits, and suggest the corrected sentence for each. Read-only report. Use on /docs-drift, or before a release or snapshot."
disable-model-invocation: true
---

# docs-drift

Lists Markdown lines that describe code which is gone, then proposes a fix for each. Edits nothing unless the user says so.

## Run

```sh
node ~/.claude/skills/docs-drift/docs-drift.mjs [--since 14.days] [--json]
```

Plugin installs: `${CLAUDE_PLUGIN_ROOT}/skills/docs-drift/docs-drift.mjs`. `--since` takes any git date (`30.days`, `2026-11-01`). Run it from the repo root.

What it finds, from the commits in the window:

- **flag**: a `--name` removed from code that no tracked code file has any more.
- **export**: an exported function, class or const removed the same way.
- **env**: an env var name the code stopped reading (`process.env.X`, `os.environ`, `getenv`, `$env:X` and the like). A name still in a tracked file such as `.env.example` is not gone.
- **renamed** / **deleted**: a file path (or its file name, when no tracked file keeps that name) that moved or went away.

Besides tracked Markdown, it reads the project's memory notes (`~/.claude/projects/<project>/memory/`) and lists their hits as `memory/<file>`. A stale memory is fixed by editing or archiving the note, same as /memory-audit.

It reads tokens from code files only (not data files or reports), and skips `CHANGELOG`, `HISTORY` and `RELEASES` files, which name old things on purpose.

## Then

1. For each hit, read the doc line and a few lines around it. Drop false hits: a flag of another tool with the same name, or a sentence that already says the thing was removed.
2. Report, grouped by file: `file:line`, the commit that made it stale, the sentence now wrong, and the corrected sentence. For a rename, the new path. Mark per-tool copies (`AGENTS.md`, `copilot/`, `cursor/`, `.github/instructions/`) separately: they are usually regenerated, not hand-edited.
3. Apply fixes only when the user says which ones.

If nothing drifted, say so with the window used. A clean result covers removed names only: a changed default or output format with the same name is not detected.
