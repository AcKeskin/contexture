---
name: install-check
description: "Check that the contexture install works: node version, hook scripts load, hook-config parses, MCP build and optional npm deps present, no secrets saved in permission rules, transcript retention, and whether a newer release is out. Read-only. Use on /install-check."
disable-model-invocation: true
---

# install-check

One command that says whether this contexture install is healthy, and the fix for each problem. It never installs, updates or edits anything.

## Run

```sh
node ~/.claude/skills/install-check/install-check.mjs [--offline] [--json]
```

Plugin installs: `${CLAUDE_PLUGIN_ROOT}/skills/install-check/install-check.mjs`. `--offline` skips the update check, the only network call (`git ls-remote` on the plugin's repository).

## Checks

| Check | FAIL / WARN when |
| --- | --- |
| install | (info) plugin or bootstrap, the root and the version |
| node | Node.js older than 18 |
| hooks | a script `hooks/hooks.json` runs is missing or does not parse (`node --check`) |
| hook-config | `~/.claude/hook-config.json` is not valid JSON (lists bundles turned off) |
| project-memory | the MCP server build is missing |
| saved-permissions | a saved allow/ask/deny rule in user or project settings holds a key, token or password (WARN; names the kind and the host or variable, never the secret) |
| transcripts | `cleanupPeriodDays` under 30 or not a number (WARN): Claude Code deletes older transcripts at startup, and ClauDeck, the Agents tab and session search read them. Unset is INFO (30 days) |
| api-billing | `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN` in the environment or a settings `env` block, or an `apiKeyHelper` (WARN): requests bill that key, not the Pro/Max plan. Names where, never the value |
| deps:update-codemap, deps:visual | optional npm deps not installed (WARN; a plugin update removes them again) |
| update | a newer release tag exists (plugin), or the checkout is behind origin (bootstrap; ahead or another branch is INFO) |

Bootstrap installs: the `~/.claude` links are checked by `node bootstrap/bootstrap.js --verify`; an INFO `links` line points to it. INFO lines are not checks and need no fix.

## Then

1. Show the report as printed.
2. For each WARN or FAIL, offer its fix line. Run a fix only when the user says so.
3. Exit code 1 means at least one FAIL.

Not checked: the Claude Code version the desktop app bundles for mods. Check it in the desktop app's Code tab.
