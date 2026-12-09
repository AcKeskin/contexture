---
description: Check that the contexture install works (node, hooks, hook-config, MCP build, secrets in saved permission rules, transcript retention, npm deps, newer release) and print a fix for each problem.
disable-model-invocation: true
---

Run the `install-check` skill.

- `/install-check` runs every check, including the update check over the network.
- `/install-check --offline` skips the update check.

Read-only. See `~/.claude/skills/install-check/SKILL.md`.
