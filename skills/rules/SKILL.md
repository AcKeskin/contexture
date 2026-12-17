---
name: rules
description: "Manage the architectural-rule overlay: list, disable, enable, edit, sync or locate rules across the shipped, company, user and project tiers, and lint CLAUDE.md for stale paths. Use on /rules, or when the user asks to override, disable or add a rule, see which rules are active or why one applies, or point at a company rules repo. Mode A only — never auto-fire."
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
disable-model-invocation: true
---

# rules

Front door for the architectural-rule overlay system. Manages the user/company/project tiers that layer over the shipped `architectural-rules/` tree. See `docs/architectural-rules-overlay.md` for the model.

**Mode A only.** Every mutating command previews the before→after effect on the *effective corpus* and waits for explicit confirmation before writing. Never auto-fires.

## Tier directories

- shipped: `~/.claude/architectural-rules/`, or `${CLAUDE_PLUGIN_ROOT}/architectural-rules/` in a plugin install (read-only here — never edit through this skill)
- company: `~/.claude/architectural-rules-company/`
- user:    `~/.claude/architectural-rules-local/`
- project: `<project>/.claude/rules/`

Manifests: `~/.claude/architectural-rules.config.yaml` (user), `<project>/.claude/rules.config.yaml` (project).

## Subcommands

### `/rules list`
Run the resolver (see `docs/architectural-rules-overlay.md` § Resolution). Show the effective corpus grouped by winning tier. Annotate **only non-default** rules: overridden, patched, disabled, or locked-and-diverged. Plain shipped rules show name + scope only.

### `/rules where <key>`
The debug command. For one `<scope>/<name>` key, list every tier that defines it, which wins, and why (override / patch deltas / disable / lock). Show orphaned patch anchors if any.

### `/rules disable <key> [--project | --session]`
1. Resolve the key; show exactly which rule(s) vanish from the effective corpus.
2. Default scope = **global** (user manifest `disabled:`). `--project` → project manifest. `--session` → ephemeral, in-context note only, nothing written.
3. If the target carries `locked: true`, require explicit confirmation naming the lock; on confirm, append a `divergences:` entry to the project manifest.
4. Preview → confirm → write.

### `/rules enable <key>`
Remove the key from whichever manifest `disabled:` set holds it (project checked before user). Preview → confirm → write.

### `/rules edit <key> [--editor]`
1. Resolve the current winning tier for the key.
2. Ask: whole-file override or field patch?
   - **whole-file** → create `~/.claude/architectural-rules-local/<key>.md` seeded with the resolved lower-tier body (a real baseline, not blank). Set `origin: user`.
   - **field patch** → create the same path with `override: <key>`, `mode: patch`, and empty `remove`/`replace`/`add` sections to fill in.
3. **Conversational by default**: load the body into the chat; the user describes the change; apply via Edit with propose-confirm. `--editor` instead opens the file in `$EDITOR` for raw hand-editing.
4. If the target is `locked: true`, confirm + write a divergence entry (as in `disable`).
5. Show the resulting effective rule (post-resolution) so the user sees the merged outcome.

### `/rules sync`
Clone or pull the company repo per the user manifest's `company.repo` + `ref`, into `~/.claude/architectural-rules-company/`. Idempotent. If no `company.repo` is configured, no-op with a clear message — not an error. Pin `ref` to a tag for reproducibility.

### `/rules lint-md [path] [--walk] [--sort]`
Check the project's agent guidance (`CLAUDE.md`, `AGENTS.md`, `CLAUDE.local.md`, `.claude/CLAUDE.md`) with `node <skill-dir>/claude-md-lint.mjs [path] [--json]`. Read-only.
1. `STALE`: a backticked path that no longer exists. `LINK`: a relative link to a missing file. Offer the fix (new path, or drop the line) per item; edit only on confirm.
2. `CHECKABLE`: a rule that names a command, so a hook could enforce it instead of prose. Say if a contexture hook already does (for example `git-config-write-blocker` for `git config`); else offer it as a rule for `.claude/edit-checks.json` or a hook. Never add one unasked.
3. `--walk`: also dispatch one [`cold-reader`](../../agents/cold-reader.md) agent with lens `walk` on the root entry file (`AGENTS.md`, else `CLAUDE.md`), given only its path and the repo root. It checks that a fresh agent finds where to go for a task in the entry file plus two more reads, that the entry file points instead of teaching, and that no fact lives in two places. Show its task lines, then its findings; offer each fix, edit only on confirm. No Agent tool: say the walk did not run.
4. `--sort`: list the rule lines with `node <skill-dir>/claude-md-lint.mjs [path] --rules` (a path may be one file, such as an always-tier rule under `architectural-rules/universal/`) and tag each one:
   - **restates**: the model does this anyway, or another file, rule or hook already says or enforces it. Name what does.
   - **enforceable**: a hook, check, linter or test could enforce it. Name the hook or check, as in step 2.
   - **judgment**: needs a person's call each time. It stays.
   - **operational**: a fact about this repo (command, path, gotcha). It stays until a real check enforces it.
   Show a table (file:line, chars, tag, why) and the chars that deleting the restates lines would save. Offer to delete restates lines and to move enforceable ones; edit only on confirm. From lou1sxluv2302/trust-the-exit-code prose-audit (MIT).

## Notes

- This skill never edits the shipped tree. Overrides always land in the user or project tier.
- `--session` disables are the fastest control: kill a rule that's in the way *now*, nothing persisted.
- The resolver is shared with discover; keep behaviour identical (one source of truth in `docs/architectural-rules-overlay.md`).
- Anchors (`<!-- id: ... -->`) stay in files but are stripped before context — do not remove them when editing a body, they are patch targets.

See `docs/architectural-rules-overlay.md` for the full contract.
