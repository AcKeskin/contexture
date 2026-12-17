# Security hooks — reference

Default-on PreToolUse hooks that block catastrophic or irreversible tool calls before they execute. Installed via `bootstrap.js`; registered in `~/.claude/settings.json`.

Belt-and-braces on top of Claude Code's built-in permission classifier. Protection only — **not** discipline (that lives in prep/review) and **not** quality (same).

## Hooks shipped in v1

| Hook | Event / Matcher | What it blocks |
| --- | --- | --- |
| `rm-rf-blocker.js` | `PreToolUse` / `Bash` | `rm -rf` on `/`, `~`, `$HOME`, `.`, `..`, the project root or its ancestors, a top-level system directory, `.git`, `~/.claude`, `~/.ssh`; a target that starts with an unguarded `$VAR` or `$(...)` (`"${D:?}"` is allowed); `dir/*` judged as `dir`; `cd X && rm -rf Y` resolved against X; `find -delete` with no `-name`/`-path` test before it; a `cd` inside `( )` stays there. Analyzed per chained/piped segment (incl. `$(...)`, backticks, quoted strings); case-insensitive on Windows, understands MSYS `/c/...` |
| `broad-kill-blocker.js` | `PreToolUse` / `Bash\|PowerShell` | `pkill`, `killall`, `taskkill /IM` and `Stop-Process -Name` on a generic program name (`node`, `python`, `bun`, `java`, `chrome`, `code`, `claude`, ...) or a wildcard; `pkill -f` with a pattern under 3 characters; `kill -1` / `kill -- -1`. These stop other sessions, editors and dev servers too. A pid, or a pattern that names the script (`pkill -f "node server.js"`), is allowed. Its own switch (`killGuard`, on by default; Kill guard in `/config` and the Rules tab). Names you mean to kill by name: `"killGuard": { "allow": ["chrome"] }` in `~/.claude/hook-config.json`. From mac-agent-guards |
| `search-root-guard.js` | `PreToolUse` / `Bash\|PowerShell\|Grep\|Glob` | A recursive search from `/`, a drive root (`C:\`, `/c/`, `/mnt/c`), your home folder or a folder above it, `~/.claude`, or `~/.claude/projects` (every session transcript): `grep -r`/`-R`, `rg`, `ag`, `ack`, `fd`, `find`, `ls -R`, `tree`, `Get-ChildItem -Recurse`/`-Depth`, `dir /s` and `findstr /s` under `cmd /c`, inside `bash -c`/`pwsh -c`, after `cd <dir> &&`, plus the Grep tool and the Glob tool with `**`. No path means the current folder. A depth cap at or under `maxDepth` passes (`find -maxdepth 2`, `rg --max-depth 2`, `Get-ChildItem -Depth 1`); subfolders such as `~/code/repo` or one project's transcripts pass. Its own switch (`searchGuard`, on by default; Search guard in `/config` and the Rules tab). Options in `~/.claude/hook-config.json`: `"searchGuard": { "allow": ["~/.claude"], "roots": ["D:/", "~/Library"], "maxDepth": 2 }`. Not covered: paths in other variables, `eval`, scripts (`os.walk`), `xargs`. Idea from charliie-dev/kura (MIT) |
| `outgoing-text-check.js` | `PreToolUse` / `Bash\|PowerShell` | A commit message or GitHub PR, issue, review, comment or release text (also `gh api` with a body, title or notes field, and the files those commands send) that still has a placeholder, a chatbot leftover or chatbot citation markup. Held once per attempt; the same command repeated unchanged goes through, for text that must stay. Its own switch (`outgoingText`, on by default). Options in `~/.claude/hook-config.json`: `"outgoingText": { "skip": ["residue"], "extra": ["\\bDRAFT\\b"] }`. Patterns from cwaku/longhand (MIT) |
| `env-file-write-blocker.js` | `PreToolUse` / `Write\|Edit\|MultiEdit\|NotebookEdit` | Writes to `.env*`, `*credentials*`, `*secrets*`, `*api_keys*`, `*.pem`, `*.key`, `*.p12`, `*.pfx` |
| `outside-project-write-blocker.js` | `PreToolUse` / `Write\|Edit\|MultiEdit\|NotebookEdit` | Writes whose resolved path is not under `$CLAUDE_PROJECT_DIR`, `~/.claude/`, or `tmpdir()` |
| `clone-gate.js` | `PreToolUse` / `Bash\|PowerShell` | Off by default (`cloneGate`). Before `git clone`, `gh repo clone`, `git pull`, `merge`, `rebase`, `checkout`/`switch`, reads the agent config the command brings in from git objects (a shallow bare clone in a temp folder for a clone; only files the other side changed otherwise): `.claude/settings*.json` hooks, `statusLine`, `apiKeyHelper` and other command settings, risky `env`, MCP servers and `enableAllProjectMcpServers`; `.mcp.json` servers; `hooks:` in skill, agent and command frontmatter; VS Code tasks that run on folder open. Warns with each file's sha256 and lets the command run. Options in `~/.claude/hook-config.json`: `"cloneGate": { "block": true, "allow": ["<sha256>"] }`. In block mode `CLONE_GATE_OK=1 <command>` lets one command through once the user says so. A repo it can't read: warn, or block in block mode. From dev-aly3n/agent-git-gate (MIT) |
| `force-push-main-blocker.js` | `PreToolUse` / `Bash` | `git push --force` / `-f` / `--force-with-lease` to `main` / `master` (or ambiguous push while on main) |
| `git-config-write-blocker.js` | `PreToolUse` / `Bash` | `git config --global` and `--system` writes (reads, lists, project-local writes stay allowed) |
| `hook-skip-blocker.js` | `PreToolUse` / `Bash` | `--no-verify`, `--no-gpg-sign`, `-c commit.gpgsign=false`, `-c core.hooksPath=` on git commands |

Registration order inside each matcher group goes broadest-category-first. First blocker wins.

## Hook protocol

- **Input:** JSON tool-call payload on stdin, shape `{tool_name, tool_input, session_id, ...}`.
- **Decision:** exit `0` = allow, exit `2` = block with reason on stderr.
- **Timeout:** 5s per hook (set in `settings.template.json`).
- **Fail mode:** open. A hook with a malformed payload or unexpected error *allows* the tool call — a broken hook must not silently break normal work.

All hooks share `hooks/lib/hook-io.js` for stdin reading, config lookup (`~/.claude/hook-config.json`), path normalisation, and session-state access (`~/.claude/session-state.json`).

## Overrides

All hook-specific overrides live in `~/.claude/hook-config.json` (machine-local, not under Claude Code's settings.json — its `hooks` key is schema-validated for event registration only).

Shape:

```json
{
  "<hookName>": {
    "<key>": <value>
  }
}
```

### env-file-write-blocker — allow specific secret files

```json
{
  "envFileWriteBlocker": {
    "allow": [".env.example", "*.pem.template", "<absolute-path>"]
  }
}
```

Globs use `*` and `?` only. Each entry matches against basename OR absolute path.

### outside-project-write-blocker — extend allow-list

```json
{
  "outsideProjectWriteBlocker": {
    "allow": ["D:/Dev/Projects/another-repo", "~/scripts", "/tmp/claude-scratch"]
  }
}
```

Default allow-list always permits `~/.claude/**` and the system tmpdir. User entries extend, they never shrink the defaults. Entries may be directories (treated as prefixes) or glob strings.

### force-push-main-blocker — add protected branches

```json
{
  "forcePushMainBlocker": {
    "protected": ["main", "master", "release", "stable"]
  }
}
```

Supplying this key replaces the default `["main", "master"]` list — include those if you still want them protected.

### hook-skip-blocker — explicit arming

Never edit `settings.local.json` for this one. Use the slash command (user only: it sets `disable-model-invocation`, so Claude can't arm it):

- `/allow-skip-hooks` — permit next 1 call.
- `/allow-skip-hooks 3` — permit next 3.
- `/allow-skip-hooks 0` — disarm.

The counter lives in `~/.claude/session-state.json` under `allowSkipHooks`. Decrements on every permitted call; scoped to the current session via `$CLAUDE_SESSION_ID`.

## Debug

1. **Hook appears to do nothing** — confirm `~/.claude/settings.json` contains the `hooks.PreToolUse` block after bootstrap. Run `node bootstrap/bootstrap.js` and watch for `settings: created` or `updated`. Re-run should report `up-to-date`.
2. **Hook blocking too aggressively** — run the hook standalone with the exact payload to confirm:
   ```bash
   echo '{"tool_name":"Bash","tool_input":{"command":"<command>"}}' | node ~/.claude/hooks/<hook>.js
   echo "exit=$?"
   ```
   Exit 0 = allow, 2 = block. Read stderr for the reason.
3. **Hook failing (non-zero exit other than 2)** — hooks fail open by catching all exceptions. If you see genuine crashes, check the payload shape: Claude Code may have changed field names. Update `hook-io.js` readPayload usage.
4. **Force-push-main-blocker misfiring** — the resolver runs `git symbolic-ref --short HEAD` to detect current branch. In a detached HEAD state it fails closed only if the push command also fails to specify a target. Specify the branch explicitly to bypass the check.
5. **Hook-skip-blocker not consuming arming** — check `~/.claude/session-state.json` after running `/allow-skip-hooks`. If `sessionId` is `<unknown>` (env var absent), the blocker still honours the counter for simplicity. Parallel sessions share the counter — a documented concern.

## Built-in settings that overlap

Claude Code has grown settings that cover parts of these hooks. Checked on 2.1.319:

- **`permissions.blockWritesOutsideWorkingDirectories`** (2.1.314) refuses Write, Edit and NotebookEdit outside the working directories in every mode. It has no allow-list, so it also blocks `~/.claude` (memory, hook config). Keep `outside-project-write-blocker` and leave this off, unless you add `~/.claude` as a working directory.
- **`permissions.denyInsteadOfPrompting`** (2.1.319) denies a call that would wait on a permission prompt and lets the turn go on, in the main session, subagents and teammates. Useful for a terminal session you leave running with background agents (`/dispatch`, `/orchestrate`), so nothing stalls on a prompt nobody sees. Not in the template: in a normal session it turns every prompt into a denial. `/cycle` runs `claude -p`, which cannot prompt anyway.
- **PostToolUse after an interrupt** (2.1.319): these hooks now also run on calls that finish after an interrupt, capped at 10 s. Hook state is written through `writeFileAtomic` (temp file + rename), so a kill leaves the old file. `edit-checks` keeps all its checks inside a 45 s budget.

## What this is not

- Not a sandbox. Six hooks, not a containment system.
- Not code-quality enforcement. Prep primes, review audits.
- Not exhaustive. If a specific incident reveals a gap, add a hook — these six cover the known-disaster categories.
- Not a replacement for Claude Code's built-in permission classifier. Both run. Redundancy is the point.

## Related

- Settings resolution: `bootstrap/lib/settings.js`.
- Template: `settings/settings.template.json`.
- Slash command: `commands/allow-skip-hooks.md`.
- One-pager: `docs/_implementing/008-onepager.md`.
