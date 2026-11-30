---
description: Find docs that still name a flag, export or file the code removed or renamed in recent commits, with a corrected sentence for each.
disable-model-invocation: true
---

Run the `docs-drift` skill for the current repo.

- `/docs-drift` checks the last 14 days of commits.
- `/docs-drift 30.days` or `/docs-drift 2026-11-01` sets the window (passed as `--since`).

Read-only. See `~/.claude/skills/docs-drift/SKILL.md`.
