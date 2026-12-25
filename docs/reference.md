# contexture — full reference

The exhaustive folder-by-folder reference, split out of the README to keep the front door short.
For the overview, the discipline loop, and install, see the [README](../README.md).

## Layout

> Looking for a deeper architecture view (module map, per-module file graphs, cross-module relations)? Run `/visualise-codemap` (or `node skills/visualise-codemap/visualise-codemap.mjs`) — it generates `.claude/codemap.diagrams.md` and a clickable map page, `.claude/codemap.html`, locally. That file is gitignored (regenerated per-machine, not shipped), so it won't exist until you run the skill. The tree below is just the folder skeleton.

```
contexture/
├── README.md
├── bootstrap/                   # install scripts (Node — Windows-tested, untested elsewhere)
│   ├── bootstrap.js
│   └── lib/                     # platform / link / settings / mcps
├── cloud/                       # setup script + Copilot/Cursor templates for cloud agents (docs/claude-projects.md)
├── settings/                    # settings.json template + per-machine override
├── skills/                      # one directory per skill, each with SKILL.md (committed source; bootstrap
│                                #   mirrors into gitignored .claude/skills/ for Copilot/Codex/Cursor discovery).
│                                #   For the full roster see docs/skills-catalog.md — enumerating it here drifts.
├── commands/                    # slash-command shims, one file each
├── agents/                      # subagents (cpp-pro, c-sharp-pro, rust-pro, react-pro, security-reviewer, cold-reader, metal-video-source-pro, vision-os-pro, unity-pro, unity-ui-pro, mcp-ts-pro, mcp-py-pro)
├── hooks/                       # Node hook scripts (default-on protection — see docs/security-hooks.md)
│   ├── rm-rf-blocker.js
│   ├── broad-kill-blocker.js
│   ├── search-root-guard.js
│   ├── outgoing-text-check.js
│   ├── env-file-write-blocker.js
│   ├── outside-project-write-blocker.js
│   ├── force-push-main-blocker.js
│   ├── clone-gate.js
│   ├── git-config-write-blocker.js
│   ├── hook-skip-blocker.js
│   ├── bootstrap-drift-injector.js
│   ├── agent-output-contract-validator.js
│   ├── codemap-dirty-marker.js
│   ├── clear-context-decision-guard.js
│   ├── file-history-precheck.js
│   ├── fix-lesson-nudge.js
│   ├── compact-snapshot.js
│   ├── edit-checks.js
│   ├── codemap-search-nudge.js
│   ├── subagent-rules.js
│   ├── codemap-refresh.js
│   └── lib/                     # shared hook-io + path utilities
├── mods/
│   └── contexture-ui/           # Claude Code mod: Work pane, now line, status line (separate plugin)
├── plugins/
│   └── contexture-career/       # job-search skills: resume, ATS audit, letters, forms, interviews, salary (separate plugin)
├── mcps/                        # MCP server projects (standalone, not bootstrapped)
│   ├── lib/                     # shared TypeScript utilities (fetch, rate-limit, errors)
│   ├── lib-py/                  # shared Python utilities (fetch, rate-limit, errors)
│   ├── project-memory/          # first-party memory-retrieval MCP (registered by bootstrap)
│   └── unity/                   # Unity Editor MCP server (see “Unity MCP” section)
├── claude-md/                   # fragments imported into ~/.claude/CLAUDE.md
│   ├── _imports.md
│   └── memory-capture.md        # frontmatter + folder-layout rules
├── architectural-rules/         # tagged rule memories, synced across machines (shipped tier)
│   ├── universal/   config-authoring/                     # govern user code / govern harness-authoring
│   ├── <language>/  <domain>/                             # 16 more scopes (see the census below)
│   └── README.md
└── docs/                        # Claude-facing reference, one per organ
    ├── _implementing/           # one-pagers (gitignored, short-lived)
    └── *.md                     # permanent references
```

Directories are created lazily as proposals require them — no speculative scaffolding.

## What's in each folder

### hooks/ — Safety guardrails (PreToolUse event handlers)

| Hook | Event | What it does |
|------|-------|--------------|
| `rm-rf-blocker` | PreToolUse / Bash | Blocks `rm -rf` on top-level paths (root, home, parents, system dirs), `.git`, `~/.claude`, `~/.ssh`, unguarded `$VAR` targets, and `find -delete` with no name test |
| `broad-kill-blocker` | PreToolUse / Bash, PowerShell | Blocks `pkill`/`killall`/`taskkill /IM`/`Stop-Process -Name` on a generic program (node, python, java, chrome, ...) or a wildcard, `pkill -f` with a pattern under 3 characters, and `kill -1`. A pid or a pattern that names the script is allowed. Own bundle `killGuard` (on by default); names under `killGuard.allow` in `~/.claude/hook-config.json` are allowed |
| `search-root-guard` | PreToolUse / Bash, PowerShell, Grep, Glob | Blocks a recursive search from `/`, a drive root, your home folder (or a folder above it), `~/.claude` or `~/.claude/projects`: `grep -r`, `rg`, `ag`, `ack`, `fd`, `find`, `ls -R`, `tree`, `Get-ChildItem -Recurse`, `dir /s`, `findstr /s`, the Grep tool, and the Glob tool with `**`. No path means the current folder; a `cd` before the search counts. A depth cap at or under `searchGuard.maxDepth` (default 2) passes. Own bundle `searchGuard` (on by default); `searchGuard.allow` (paths to allow) and `searchGuard.roots` (more paths to block) in `~/.claude/hook-config.json`. Idea from charliie-dev/kura (MIT) |
| `outgoing-text-check` | PreToolUse / Bash, PowerShell | Holds a commit message (`git commit -m/-F`, heredocs too) or `gh pr`/`issue`/`release` create, edit, comment or review text, or a `gh api` body, once when it has a placeholder (`[Your name]`, `<insert link>`, `INSERT_URL_HERE`, `2026-XX-XX`), a chatbot leftover ("I hope this helps", "Let me know if you") or chatbot citation markup; files it sends (`-F`, `--body-file`, `body=@file`) are read too. The same command repeated unchanged goes through. Own bundle `outgoingText` (on by default); `outgoingText.skip` (`placeholder`, `residue`, `markup`) and `outgoingText.extra` (regex sources) in `~/.claude/hook-config.json`. Patterns from cwaku/longhand (MIT) |
| `env-file-write-blocker` | PreToolUse / Write* | Blocks writes to `.env`, credentials, API keys, and certificates |
| `clone-gate` | PreToolUse / Bash, PowerShell | Before `git clone`, `gh repo clone`, `git pull`, `merge`, `rebase`, `checkout`/`switch`, reads the agent config it brings in (Claude hooks, `statusLine`, `apiKeyHelper`, MCP servers, skill frontmatter hooks, VS Code folder-open tasks) from git objects and warns with each file's sha256. Own bundle `cloneGate` (off by default); `cloneGate.block` and `cloneGate.allow` (file hashes) in `~/.claude/hook-config.json`; `CLONE_GATE_OK=1` in front lets one command through in block mode. From dev-aly3n/agent-git-gate (MIT) |
| `force-push-main-blocker` | PreToolUse / Bash | Blocks force pushes to main/master; feature branches are unrestricted |
| `git-config-write-blocker` | PreToolUse / Bash | Blocks global/system git config writes; local project-level config allowed |
| `hook-skip-blocker` | PreToolUse / Bash | Blocks `--no-verify` / `--no-gpg-sign` unless `/allow-skip-hooks` was used first |
| `outside-project-write-blocker` | PreToolUse / Write* | Blocks writes outside the project directory (allow-lists `~/.claude` and per-machine entries in `hook-config.json`) |
| `bootstrap-drift-injector` | SessionStart | Warns when the local bootstrap state is stale relative to the repo |
| `agent-output-contract-validator` | PostToolUse / Agent | Advisory — validates subagent output against the contract declared by the agent file. Posts a `hookSpecificOutput.additionalContext` advisory; never blocks |
| `codemap-dirty-marker` | PostToolUse / Write* | Opt-in per project via `.claude/codemap.config.md` `## Auto-update` `enabled: true`. Touches `.claude/codemap.dirty` so the next `/update-codemap` knows the codemap is stale |
| `clear-context-decision-guard` | SessionStart [clear/compact] | Advisory — scans the prior transcript for unrecapped decision signals after a clear/compact and surfaces a recap nudge via `hookSpecificOutput.additionalContext` at the next session start; never blocks |
| `rule-prime` | SessionStart [startup/clear/compact] + UserPromptSubmit | Advisory — mechanically primes resolved architectural rules into context: the always+project floor (plus the one language tier for single-language repos) at session start, and incremental language/domain tiers per prompt, both via `hookSpecificOutput.additionalContext` (deterministic match, no model call). Also loads declared **glob-addressed instruction files** (see below), and injects the **autonomy recall-before-ask line** when the active autonomy contract deviates from the default (zero cost at default; the only reader-seam autonomize has on a hook). Budget-guarded, idempotent against a per-session watermark; never blocks. The mechanical half of `/prep` |
| `wrap-terminus-recovery` | SessionStart [clear/compact] | Advisory, **off by default** (`wrapTerminus` bundle). Scans the prior transcript for a shipped/closed unit whose closing terminus never ran and, if found, proposes `/wrap` via `hookSpecificOutput.additionalContext` at the next session start; string/structure match, no model call; never blocks. The auto-fire seam for the session-terminus driver |
| `coordinate-autoregister` | SessionStart [startup/clear/compact/resume] | Advisory, **off by default** (`coordinateAuto` bundle). When coordinate auto mode is enabled, surfaces a nudge to auto-register this session's board row + run a start-of-session check via `hookSpecificOutput.additionalContext`; the board write is coordinate's action, keyed off the nudge; never blocks |
| `file-history-precheck` | PreToolUse / Write*, Bash, PowerShell | Advisory (`fileHistory` bundle). Before the first edit of a file in a session, lists warning and lesson memories that name the file (project-relative path, or a specific basename). Once per file per session. Before a command, lists those whose `commands:` globs match a part of it, once per memory per session |
| `fix-lesson-nudge` | PostToolUse, PostToolUseFailure / Bash, PowerShell | Advisory (`fileHistory` bundle). A command failed, the transcript shows an edit after it, then the same command passed: asks Claude once per session to offer `/capture` with a `commands:` glob. Read-only commands and reruns with no edit are ignored. From NHTanvir/agent-lessons-memory (MIT) |
| `compact-snapshot` | PreCompact + SessionStart [compact] | Advisory (`compactSnapshot` bundle). PreCompact saves the last user request, a running `/execute` and its last verified step, open todos, edited files and recent tool errors (max 2 KB); the post-compaction SessionStart injects it once and deletes it |
| `edit-checks` | PreToolUse + PostToolUse / Write* | Advisory, **off by default** (`editChecks` bundle; it runs project commands). Runs the checks in `.claude/edit-checks.json` (`{"checks":[{"glob":"*.ts","command":"npx eslint --format unix {file}"}]}`) before the first edit of a file and after each edit, and reports only output lines the edit added (line numbers ignored), each once. Runs only after you trust the file on this machine: `node ~/.claude/hooks/edit-checks.js --trust <project>` (stores its hash; any change needs a new trust). Not on Cursor (no pre-edit event) |
| `subagent-rules` | SubagentStart | Advisory (`subagentRules` bundle). Gives each subagent the resolved change-discipline rule, since SessionStart context reaches only the main thread. Skips read-only built-ins (Explore, Plan, claude-code-guide, statusline-setup) |
| `codemap-search-nudge` | SessionStart [startup/clear/compact] + SubagentStart + PreToolUse / Grep, Glob | Advisory (`codemapNudge` bundle). In a project with `.claude/codemap.md`: a short layout (overview, modules, top hubs, about 400 tokens) at session start and after compaction; a one-line pointer for each subagent and for the first search of a session that didn't get the layout |
| `codemap-refresh` | SessionStart [startup/resume] + Stop | `codemapRefresh` bundle. In projects with a codemap: when it is behind (files under the project newer than the codemap, from git log + status), regenerates it in a detached background run (needs the update-codemap tree-sitter deps). On by default when git doesn't track the codemap; a tracked one needs `- refresh: true` under `## Auto-update` in `.claude/codemap.config.md`, and `- refresh: false` turns it off. Otherwise says at session start when it is 5+ files behind |
| `search-budget` | UserPromptSubmit + PostToolUse / WebSearch, WebFetch, Grep, Glob | Advisory (`searchBudget` bundle, on by default). Counts one agent's web searches and page reads, and its code searches, in a turn (each subagent apart, by `agent_id`; a new prompt resets the main thread). At 15 web calls or 40 code searches: one note to answer with what it has or name the gap; once more at twice that. Never blocks. `"searchBudget": { "web": 15, "code": 40 }` in `~/.claude/hook-config.json`; 0 turns a kind off |
| `loop-guard` | UserPromptSubmit + PostToolUse / Bash, Write* + PostToolUseFailure | Advisory (`loopGuard` bundle). Counts edits per file and failed calls in a turn. When the turn is stuck (20+ calls, 4+ edits to one file or 3+ files edited, 6+ failures, a fifth of them the same failure again) it sends one redirect that mirrors the agent's own actions and asks for a different hypothesis; if the next window is stuck too, it asks Claude to tell you that Esc interrupts. Never blocks. Thresholds under `loopGuard` in `~/.claude/hook-config.json`. Not on Cursor |
| `command-facts` | SessionStart [startup] + PostToolUse / Bash + PostToolUseFailure / Bash | Advisory (`commandFacts` bundle). When a command fails as not found (`not found`, `is not recognized`, `No module named`) and another spelling works within 5 Bash calls (`pytest` → `python -m pytest`, `tsc` → `npx tsc`), records it per project in `~/.claude/command-facts.json`. The plain form working later retires it. Once 3 sessions confirm a fact, the next session start asks Claude to use it and to offer `/capture` once; it never writes a memory. Sessions needed: `commandFacts.sessions` in `hook-config.json`. Not on Cursor |
| `prose-lint` | PostToolUse / Write, Edit, MultiEdit | Advisory (`proseLint` bundle). After an edit to user-facing Markdown (README, CHANGELOG, CONTRIBUTING, SECURITY, `docs/`), counts words from section A of the humanize catalogue per 1,000 words and the share of sentences over 30 words, skipping code, tables and links. Reports only above the density bars (8 per 1,000 and 3 hits; a fifth of sentences and 3 of them), once per file per session unless the numbers change. Skips text under 100 words and the model corpus (`.claude/`, `skills/`, rules, memory, plans, `CLAUDE.md`, `AGENTS.md`). Em-dashes are not counted |
| `output-trim` | PostToolUse / Bash | `outputTrim` bundle (on by default). When Bash output is long (6,000+ chars and 120+ lines), Claude gets the first lines, every error or warning line (with the line after it) and the last lines, with a fold marker over each gap, and a header naming a file with the full output. Output past ~30,000 chars that Claude Code already saved gets the same treatment in place of its 2 KB head preview. Skips commands that print files or diffs (`cat`, `head`, `sed`, `git diff`, ...). A failed command (non-zero exit) can't be replaced by a hook and arrives whole. Options under `outputTrim` in `~/.claude/hook-config.json`: `minChars`, `minLines`, `maxChars`, `keepHead`, `keepTail`, `keep` and `skip` (regex lists). Needs Claude Code 2.1.250+ (`updatedToolOutput`). Idea from caveman and lean-ctx |
| `reread-stub` | PostToolUse / Read + PreCompact + SessionStart [compact] | `rereadStub` bundle (on by default). When Claude reads the same file and line range again and the content has not changed, the result becomes a one-line note ("unchanged since your Read at HH:MM") instead of the full text. The real read still runs, so the read-before-edit check holds. The next read of that file passes whole, so Claude can always get the text back. Kept per session and per subagent; compaction forgets all reads. Files under `rereadStub.minChars` (default 2000) pass. Only a read from the last `rereadStub.maxAgeMinutes` (default 5) is stubbed, since Claude Code can clear old tool results without a compaction. Needs Claude Code 2.1.250+ (`updatedToolOutput`). Idea from lean-ctx read dedup |
| `inbox-nudge` | SessionStart [startup] | Advisory (`inbox` bundle). When `<project>/.claude/inbox.md` has open items (queued by `/inbox` or any tool while no session ran), lists up to 10 with their numbers and asks Claude to tell the user and start none without their OK. Silent with no file or no open item, and in `claude -p` / SDK runs |
| `skill-trace` | UserPromptSubmit + PreToolUse / Agent, Task, Skill + PostToolUse + PostToolUseFailure (async) | Opt-in (`skillTrace` bundle, default off). Appends one line per tool call to `<project>/.claude/trace/<session>.jsonl`: tool, start and end time, skill name, agent type, first 200 chars of a Bash command, file path, memory tier. Never prompt text or tool output. The folder ignores itself in git; traces older than 14 days are deleted. Read by `/flow-check` |
| `tests-fresh` | PostToolUse / Bash, Write, Edit, MultiEdit, NotebookEdit + PostToolUseFailure / Bash + Stop | Opt-in (`testsFresh` bundle, default off). When a turn ends with a code file edited after the last test command (`npm test`, `pytest`, `cargo test`, `go test`, `dotnet test`, `node --test` and the like), asks Claude to run it again or say why not, once per new edit. Quiet until a test command has run in the session; docs and `.claude/` edits don't count. State in `~/.claude/hook-state/`. From itsthecsguy/ratchet (MIT). Not on Cursor (no Stop event) |
| `session-title` | SessionStart [startup], UserPromptSubmit | Opt-in (`sessionTitle` bundle, default off). Names the session `{name} · {branch}`: the single active slug of `.claude/plans/INDEX.md` (else `specs/INDEX.md`), else the project folder, plus the git branch. Sets it at startup; on a prompt only when the name changed, and never once the title was changed by anyone else (the transcript's last `custom-title` must be its own). Pattern under `sessionTitle.format` in `~/.claude/hook-config.json` (`{name}`, `{slug}`, `{project}`, `{branch}`). From unisong/agent-title-sync (MIT) |
| `low-disk-guard` | PreToolUse / Bash, PowerShell | Opt-in (`diskGuard` bundle, default off). When the project's disk has less than `diskGuard.minFreeGb` free (default 10), blocks every command except ones that look, delete or clean (`ls`, `du`, `rm`, `Remove-Item`, `git gc`, `npm cache clean`, `docker system prune` and the like), and names the cache folders found. Idea from gabrieldonadel/fullstop (Apache-2.0) and KsiazeKochel/mac-agent-guards (MIT) |
| `statusline.js` | — | *Not a hook — the statusline **renderer**, invoked by the `statusLine` settings key, not by a hook event. See [statusline.md](statusline.md)* |
| `plugin-gate.js` | — | *Plugin-mode wrapper — `plugin-gate.js <bundle> <script>` runs the script only when that bundle's plugin option is on. Bootstrap installs don't use it* |
| `lib/hook-io.js` | — | *Shared utility — payload reading, fail-open exit codes, `addContext()` / `advise()` helpers for the `hookSpecificOutput.additionalContext` channel* |
| `lib/resolve-rules.js` | — | *Shared utility — the tier-overlay resolver as callable code (precedence, whole-file override, patch-by-anchor, anchor-strip); the engine `rule-prime` calls* |
| `lib/glob-files.js` | — | *Shared utility — path-aware instruction-glob expander; `rule-prime` (load) + `bootstrap --verify` (drift-check) call it* |
| `lib/codemap-state.js` | — | *Shared utility — codemap staleness (files changed since it was written) and `## Auto-update` flags* |
| `lib/memory-root.js` | — | *Shared utility — finds the project-memory tree for a cwd, same match as the project-memory MCP* |

What the hooks cost per tool call: `node scripts/hook-cost.js` runs each matching hook on a sample payload (temp project, temp HOME) and prints the wait (slowest hook per event; they run in parallel) and the summed CPU per call.

Hooks ship in default-on bundles — `security`, `gitDiscipline`, `bootstrapDrift`, `agentOutputContracts`, `codemapDirty`, `sessionGuard`, `rulePrime`, `fileHistory`, `compactSnapshot`, `codemapNudge`, `subagentRules`, `codemapRefresh`, `loopGuard`, `commandFacts`, `inbox`, `proseLint`, `killGuard`, `searchGuard`, `searchBudget`, `outgoingText`, `outputTrim`, and `rereadStub` — plus eight **default-off** bundles: `wrapTerminus` and `coordinateAuto` (the opt-in session-terminus + coordinate-autoregister hooks), `editChecks` (runs project-defined commands), `skillTrace` (writes a tool-call trace for `/flow-check`), `testsFresh` (asks for a test run when a turn ends with untested edits) `diskGuard` (blocks most commands while the disk is nearly full), `sessionTitle` (names the session after its slug and branch) and `cloneGate` (reads agent config a clone, pull or checkout brings in). Bundles are toggled per machine in `~/.claude/hook-config.json` under `enabled.hookBundles` (set a default-off bundle `true` to opt in). All hooks fail-open (exit 0 = allow, exit 2 = block, JSON stdout `hookSpecificOutput.additionalContext` = advise). See [security-hooks](security-hooks.md) and the automation-model note below.

#### The automation model — what fires on its own

The harness is manual-first: most organs are user-invoked (Mode A) and every organ that writes a memory or canonical artefact does so behind an accept/edit/reject gate. Three tiers of automatic behavior sit on top, all advisory (never blocking) and none of which silent-writes:

- **Always-on advisories (default-on).** `rule-prime` primes resolved rules into context at session start + per prompt; `bootstrap-drift-injector` warns when the local install is stale; `clear-context-decision-guard` nudges a recap after a clear/compact left decisions unpersisted. These surface context via `hookSpecificOutput.additionalContext` — they inform, they don't act.
- **Opt-in-per-project.** `codemap-dirty-marker` marks the codemap stale after edits, enabled per project via `.claude/codemap.config.md`. `edit-checks` needs its bundle on, a `.claude/edit-checks.json` in the project, and that file trusted with `--trust`.
- **Opt-in automation (default-off).** The `wrapTerminus` and `coordinateAuto` bundles are the newest tier: they *propose* an action (run `/wrap`; register on the coordinate board) at the next session start, and only when their bundle is turned on in `hook-config.json`. Even enabled, they surface a proposal — the write itself still passes the organ's own gate.

The rule throughout: **automatic means auto-propose, never auto-write.** A hook can bring an action to your attention; it cannot take a canonical action on its own. Enabling a default-off bundle changes *what gets proposed to you*, not *what happens without you*.

### `rulePrime.instructions` — glob-addressed instruction files

Beyond the fixed CLAUDE.md tree, a project can declare **additional instruction files by path or glob** in `~/.claude/hook-config.json`, which the `rule-prime` hook loads alongside the resolved corpus:

```jsonc
{
  "rulePrime": {
    "instructions": [
      "docs/coding-standards.md",   // a fixed file → floor-primed at session start
      "packages/*/AGENTS.md",       // per-package, glob-addressed → scope-gated
      ".cursor/rules/*.md"          // adopt existing rule files in place
    ]
  }
}
```

- **Additive + off-by-default.** No declaration → no change, zero new always-on cost. CLAUDE.md stays the fixed primary root.
- **Glob syntax:** literal paths, basename `*`/`?`, **path-segment `*`** (`packages/*/AGENTS.md` matches every package), and a recursive `**` segment. Vendored/generated dirs (`node_modules`, `dist`, …) are skipped.
- **Scope-gated.** A match under a nested subtree (`packages/web/AGENTS.md`) primes only on a turn that implicates that subtree — so a 12-package glob never loads all 12 at once. Shallow/top-level matches floor-prime at session start.
- **Budget-respecting.** Matched files count against the same always-tier cap as rules (tier `project`, kept above plain shipped rules under pressure).
- **Drift-checked.** `bootstrap --verify` warns (non-blocking, exit code unchanged) on a declared glob that matches nothing — a likely typo or stale path.

v1 globs free-form prose instruction files only (not structured rule-corpus files; that is the scope-resolution resolver's job). The declaration home is `hook-config.json`; sourcing instruction files from the overlay tiers (so company/user tiers declare sources) is a deferred v2 extension.

### `execute.cheapTier` — where the cheap executor is named

A plan drafted `--executor cheap` tags its mechanical steps for a cheaper model tier, but **no plan or skill ever names a model**. The tier resolves from one place:

```jsonc
{
  "execute": {
    "cheapTier": "<model id>"   // omit → no routing; [mechanical] steps run in the main context
  }
}
```

- **One surface, on purpose.** Model ids change and are machine/account-specific; a name written into a plan file or a skill body is stale config in a shipped artifact. Skills say `[mechanical]`, config says which model that means.
- **Absent key = no routing.** With nothing configured, a strict plan still executes correctly — every step just runs in the main context. Routing is an optimization, never a correctness dependency.
- **Capped.** A cheap-tier executor inherits the subagent recursion caps and does not spawn further agents.

### The autonomy contract — one owner, many readers

`autonomize` owns a single **autonomy contract** — three fields that calibrate how hard the model pushes toward a goal without per-step human input:

| Field | Values | Meaning |
|-------|--------|---------|
| `effort` | `minimal` \| `balanced` \| `thorough` \| `exhaustive` | per-step depth **and** the loop's willingness-to-continue |
| `stopping` | `criteria-met` \| `diminishing-returns` \| `budget` \| `user-anytime` | the stopping posture — `criteria-met` defers to the spec's done-criteria, it does not redefine "done" |
| `ask` | `forks-only` \| `every-step` \| `until-blocked` | a pointer at the shipped ambiguity-depth + act-don't-ask rules, not a new protocol |

It is set four ways, resolved **live > kickoff > overlay-default > implicit-default** (`balanced` / `criteria-met` / `forks-only` — matching current behaviour, so the organ adds nothing until tuned). A live steer is task-scoped and never persists. The **persistent default is a rule file** — [`architectural-rules/universal/autonomy-default.md`](../architectural-rules/universal/autonomy-default.md) — carrying the posture in an `autonomy:` frontmatter block, so it gets the tier cascade/override/disable for free; readers parse that frontmatter directly (`relevance: on-demand`, off the always-on floor).

**One owner, many readers** (the `retrospect-core` shape): `autonomize` is the sole writer; the workflow organs *read* the effective contract at their decision points —

| Reader | Reads | At |
|--------|-------|-----|
| `execute` | `ask` (cadence), `stopping` (§4a done-criteria posture) | the largest consumer seam |
| `checkpoint` | `stopping` | sizes the fit-pass drift question (`user-anytime` → freeze-and-record) |
| `orchestrate` | `effort` + `ask` (Q3 dispatch), `stopping` (Q4 converge) | per-unit, at dispatch only |
| `wrap` | `ask` (interrupt posture for the whole closing ceremony) | once at entry, threaded to every step |
| `cycle` | `ask` (baseline posture for the driven organs inside a stage; the run's escalation table adds block/card rows on top) | at the start of each headless stage |
| `coordinate` | `ask` (gates auto mode: `forks-only` → board ops auto, `every-step` → invoked-action) | when auto mode is enabled |
| `spec` / `draft-plan` | set it inline as one optional kickoff question | the implicit surface of the kickoff mode |
| `rule-prime` hook | injects the recall-before-ask line when the contract deviates | every turn, deviation-only |

No hook of its own, no always-on cost, propose-confirm on every write.

### skills/ — Autonomous behavioural organs

Each skill has a `SKILL.md` that defines when it fires, what it does, and how it interacts with the user.

Claude Code lists every skill the model may invoke, with its description, inside a budget of 1% of the context window (about 8,000 characters at 200k). Past it, descriptions get shortened. So the less-used skills named in `skills/more-skills/hub.json` carry `disable-model-invocation: true` and are listed once, through the `more-skills` index: Claude reads the index, then the one skill's `SKILL.md`. Their `/name` commands work as before. After changing a description or `hub.json`, run `node skills/more-skills/build-index.mjs` (`--check` exits 1 when stale; it also prints the listing size), then `node scripts/build-plugin.js`.

| Skill | Purpose |
|-------|---------|
| `prep` | Primes session with architectural rules before coding; auto-fires on first substantive task |
| `review` | Reviews local code or a GitHub PR (`--pr`, alias `/pr-review`) from one or more angles — rule drift locally, correctness/design/hygiene/security on a PR, `--angles` for more. Metrics first, one pick or a walk, review page (`--artifact`), Obsidian note with tick-box picks (`--vault`), review pack (`--pack`) |
| `extract-conventions` | Observes a scope's dominant code conventions and writes a project-tier `conventions.md` that overrides universal defaults for that scope. Hybrid detection — mechanical conventions deterministically (`detect.mjs`), semantic conventions model-judged + confidence-flagged. Per-category propose-confirm gate; language-pro-delegated authoring; conflicts with shipped rules surfaced at confirm. The first organ to auto-populate the project tier |
| `write-tests` | Authors a quality test suite for existing code to the `test-quality` standard — detects framework + conventions (reusing `extract-conventions` output where present), proposes a confirmable test plan, delegates idiomatic authoring to the language-pro agent. Characterization-with-flags stance (pins current behavior but flags suspicious-as-bug); on a run failure surfaces the test-vs-code discrepancy rather than auto-adjusting. With 3+ parameters that change the result, `pairwise.mjs` picks rows that cover every pair of values (from pypict-claude-skill, MIT) |
| `capture` | Stores memories via propose-confirm-commit with relation tracking and secret redaction. A rule taken from the session first passes `lesson-gate.mjs`: it needs the user's own words (checked against the transcript), their edit, project code or a command run here; rules that copy fetched text or were rejected before are dropped |
| `recap` | Writes episodic session records; promotes learned items to rule-tier via capture |
| `discover` | Retrieves relevant memories and codemap entries for the current task by scope/keyword |
| `deliver` | Renders memory fragments into working context (library-only — not user-invoked) |
| `pr-author` | Drafts a PR title + body to a clean contract (Summary / Test plan / Closes) and hands over a ready-to-run `gh pr create` — never opens the PR itself |
| `pr-triage` | Triages a PR's unresolved review comments into a checklist, walks each to Act / Skip-defer / Note, and routes the Act code changes via /dispatch or /orchestrate — never drafts or posts replies (you write those) |
| `pre-push` | Pre-push pre-flight checklist — commits-to-ship summary, branch-name / commit-hygiene / AI-attribution / debug-artifact / hook-bypass checks; stops on any flag |
| `spec` | Interview-driven versioned spec under `.claude/specs/<slug>/`; use cases (actor, goal, main flow, edge cases, success) drafted first and confirmed; mandatory `done_criteria:` frontmatter; INDEX tracks the active version; open questions tagged with who answers and what they block; `--questionnaire` for answers held by someone else |
| `draft-plan` | Produces a versioned plan from the active spec, with a propose-confirm review gate before the plan lands on disk; confirms the use cases with the user before drafting steps; each step has a `Builds on` line; refuses a spec with a `blocks: plan` open question |
| `blueprint` | Authors a concrete pre-build blueprint — intent (what we wanted) + the mature shape (classes, interfaces, dependencies, module relationships, build order) with Mermaid UML, from vision+spec+plan or `--from-code`; optional, after `/draft-plan` |
| `human-view` | Projects an LLM-optimized planning artefact (plan / blueprint / spec / vision) into a human-readable approval view — goal + concrete decisions + an alignment check. |
| `execute` | Runs a plan step-by-step with per-step verification gates |
| `close-out` | The scope chain's terminus — reconciles a shipped slug's spec to what actually shipped (a new `as-shipped` version, intent preserved via supersedes), retires the spent plan/blueprint to a dated `.claude/archive/` folder, and records one ship line via `update-changelog`. Mode A, propose-confirm; `/execute` offers it on done-criteria-met |
| `wrap` | Session-terminus driver — sequences the whole closing ceremony (coordinate teardown → checkpoint → recap → close-out → changelog → BACKLOG-shipped-row sweep → ship-narrative record), driving the existing organs rather than reimplementing them. Auto-runs the reversible read/draft/detect spine; every canonical write passes accept/edit/reject. Reads the autonomy contract once to set the interrupt posture; dedups close-out against the changelog step. Mode A; an optional SessionStart-recovery hook (off by default) can propose it |
| `cycle` | Unattended dev-cycle loop — after one setup conversation it runs cycle after cycle (setup check → audit with bounded online prior art → plan → implement → review/fix → draft PR), one headless session per stage via `cycle-loop.mjs`; the script picks slices, a block parks its slice, stops on budget/hours/runs/no-change/errors/STOP, a localhost status page, live feed and chosen notifications; a decision trail (`decide` / `trail` in `cycle-state.mjs`) audited before the PR, with an `## Attention` list. Contract in `skills/cycle/cycle-contract.md` |
| `visual` | Visual organ for UI projects — one canonical design contract (tokens, references, named screen states), captures through the project's own command, region pixel diff and style-dump checks, and a critic that runs as its own headless session after cycle stage 4 and decides within the contract (taste calls included); its approvals move the baseline with history and rollback; you review on the cycle status page's Visual view |
| `work-state` | Reports a slug's position in the scope chain (`envision→…→execute→close-out`) as deterministic structured state — per-stage missing/present/stale/done + next-action + the load-bearing stale-spec-pin check. Read-only, filesystem-derived, no model call. `/status` alias |
| `glossary` | Extracts a project's ubiquitous language (domain term → definition → code symbol) into a project-tier `.claude/rules/glossary.md` the rule-prime hook primes and `review` cites as a vocabulary-drift reference — the *meaning* leg beside codemap's structure and `extract-conventions`' style. Frequency-ranked candidates, confidence-flagged definitions, per-group propose-confirm |
| `update-changelog` | The single writer of the canonical `CHANGELOG.md` ship-record — one line per shipped unit, propose-confirm. Several organs (`recap` / `checkpoint` / `execute` / `close-out` / `spec` / `draft-plan`) offer it; this skill does the write |
| `autonomize` | Owns one goal-directed autonomy contract (effort / stopping / ask) that the workflow organs read at their decision points — set as a persistent overlay-tier default, per-task at kickoff, a live mid-flight steer, or via a short interview. Propose-confirm, never auto-fires |
| `orchestrate` | Goal-directed orchestration & convergence for concurrent work — decompose-or-refuse, place each unit (shared tree / worktree / serialize), fan out via `dispatch`, verify-then-converge (merge or synthesis) |
| `coordinate` | Keeps multiple live sessions aligned via a shared gitignored session board — register / check / hand-off / collision-detect; a session can claim coordinator. Peer-session alignment, distinct from subagents |
| `checkpoint` | Scope-dialed fit-and-intent check (diff / module / corpus) — "does this serve the point + cohere + what did I learn?"; diff scope composes `/code-review` + a fit-pass. Absorbed the retired `retrospect` + `system-review` organs (corpus passes) |
| `retrospect-core` | Shared engine for the meta-review organs (`checkpoint`'s corpus scope) — orient, NEW/CARRIED/RESOLVED baseline diff, propose-confirm-commit-with-routing, batched review-output-contract render, persist. Library-only — not user-invoked |
| `write` | Drafts or rewrites user-facing text as a page with options per sentence, modes (incl. My style from samples and Humanize) and a terms check; `/humanize` = `/write --humanize` (density-not-instance AI-texture pass, refuses the model corpus) |
| `update-codemap` | Regenerates `.claude/codemap.md` (capped at about 32k tokens) and `.claude/codemap.json` (full data: symbols with line ranges, imports, the tests that reach each file, git activity) with file tree, purposes, exports + signatures, entry points, layers, inter-module dependency adjacency, a class graph, a call graph (syntactic, with TypeScript/C# receiver-type resolution to `Type.method`), and a call sequence — tree-sitter AST extraction across ~18 languages. Honours per-directory `.gitignore` to denoise build output; warns on scoped runs about ancestor ignore/config it can't see. Clears the dirty sentinel after a successful write |
| `flow-check` | Checks the `skillTrace` trace against how skills are designed to run: `/review` and `/dispatch` start their agents together, `/execute` runs a check after each step's edits before recording the step. PASS / FAIL / NOTE / SKIP per run; exit 1 on a FAIL. User-only |
| `visualise-codemap` | Renders a UML-heavy document from `.claude/codemap.md` — ASCII Structure tree, a top-down Module map (labeled edges, hub + cycle highlighting, legend), per-module class diagrams + subfolder-clustered file graphs, a cross-module class relations diagram, per-module call-graph diagrams, and Mermaid sequence diagrams for high-signal entry points. Writes to `.claude/codemap.diagrams.md`, a clickable map page `.claude/codemap.html` (folder-by-folder graph, search, file details with editor links, symbol code snippets, changes since a git ref with `--diff`), and the Obsidian vault under `Projects/<ProjectFolder>/Codemap/` |
| `brainstorm` | Shapes a half-formed idea or crystallizes a blurry one (name, one-line description, in/out edges, end-goal) — upstream of `/envision`; writes a light `.claude/ideas/<slug>.md` note |
| `envision` | Interview-driven top-level project vision — intent, UX walkthrough, use cases tied to modules, 4–8 named modules (role/owns/depends-on/does-not-do), boundaries, relations, cross-cutting concerns, non-goals (≥ 3), mandatory module-map diagram. Versioned under `.claude/visions/<slug>/v<N>.md`. Upstream of `/spec`. Breadth-over-depth — refuses to drift into implementation detail |
| `systematic-debugging` | Enforces root-cause investigation before fixes (4-phase process) |
| `install-check` | Checks the install: node 18+, every hook script in `hooks/hooks.json` exists and parses, `hook-config.json` parses, the project-memory MCP build, secrets saved in permission rules (kind and host or variable only), optional npm deps (codemap, visual), and a newer release tag (plugin) or a checkout behind origin (bootstrap). PASS / WARN / FAIL with a fix line; read-only; exit 1 on a FAIL. User-only |
| `research` | Web research on a budget: sizes the question (lookup 2 searches / 1 read, compare 6 / 4, survey up to 4 subagents at 6 / 4 each; the user's words win), primary sources first, stops at two agreeing sources or at the cap and asks. Before answering: `quote-check.mjs find`/`check` for every claim the answer leans on, one search on the main claim being wrong, `quote-check.mjs urls` on every cited URL (broken = 404, 410 or no host; 403/429 = unchecked). Model-visible |
| `token-report` | Where this project's tokens go, from the transcripts under `~/.claude/projects/<project>/`: API usage per kind (exact), the first request of each session as the start-up cost (median, max), tool results grouped by call shape and files read more than once (chars/4), installed skills never used with the listing characters the model-visible ones cost, CLAUDE.md sizes, and web research: sessions that searched or fetched the web, with their API tokens (subagents included), searches, fetches and which research skill ran. `--days`, `--top`, `--project`, `--json`. Read-only, local. From caveman `learn` and `subagent-tax` |
| `docs-drift` | Lists Markdown lines that still name a CLI flag, export or file path that commits in the window (`--since`, default 14 days) removed or renamed from code, with the commit; skips CHANGELOG. Claude then proposes the corrected sentence per hit. Read-only. User-only |
| `inbox` | A request queue in `.claude/inbox.md` any tool can append to while no session runs (`inbox.mjs add`); `list`, and `resolve <n> --expect --result` with stable item numbers that refuse a closed or wrong item. The `inbox` hook lists open items at session start |
| `shortcuts` | Lists `shortcut:` comment markers (from the `mark-shortcuts` rule) by file, so cut corners can be paid down or filed. User-only |
| `test-driven-development` | Enforces red-green-refactor discipline before implementation |
| `new-hook` | End-to-end hook scaffolding with recipe selection and settings merge |
| `new-agent` | Interview-driven subagent scaffolding (job-to-be-done, anti-patterns, debug workflow) |
| `new-mcp` | Interview-driven MCP server scaffolding (TypeScript/Python, simple/API wrapper) |
| `new-agents-md` | Distill-then-interview generator that projects the discipline corpus into a vendor-neutral root `AGENTS.md` for non-Claude agents (interactive companion to `project-instructions`) |
| `project-instructions` | Deterministic cross-tool projector — regenerates root `AGENTS.md`, lean `.github/copilot-instructions.md`, per-scope `.github/instructions/*.instructions.md`, and Cursor's `cursor/rules/*.mdc` from the corpus (`node skills/project-instructions/project-instructions.mjs`) |
| `dispatch` | Delegates independent problems to parallel subagents with depth caps |
| `more-skills` | Index of the less-used skills (`hub.json`), so the listing fits its budget. Claude reads the index entry, then that skill's `SKILL.md` |
| `design-proposal` | Builds a page a team discusses together — the plan and, where they exist, the other options with their limits; also a presentation or playground copy of such a page |
| `improve-prompt` | Improves any prompt — text/LLM or generative image/video/audio — model-agnostically; interviews to fill real gaps, then returns a rewritten prompt plus rationale (what changed, assumptions, optional per-model notes) |
| `using-git-worktrees` | Creates isolated worktrees with gitignore safety and baseline test verification |
| `memory-audit` | Checks memory tree for 9 integrity dimensions (orphans, dupes, schema gaps, stale refs); `recompress-check.mjs` gates a recompressed body (smaller, frontmatter, code, URLs, paths, numbers kept); `as-of-check.mjs` lists memories whose named files changed since their `as_of` commit |
| `rules` | Manages the architectural-rule overlay across the shipped / company / user / project tiers — list, disable/enable (global/project/session), whole-file or field-patch override, resolve (`where`), sync company repo, and `lint-md` (stale paths, broken links and hook-checkable rules in CLAUDE.md / AGENTS.md; `--walk` adds a cold walk test; `--sort` tags each rule line restates / enforceable / judgment / operational). Every mutation previews before→after on the effective corpus |

**`--json` reply.** `gate-scan.mjs`, `align.mjs`, `claude-md-lint.mjs`, `install-check.mjs`, `token-report.mjs` and `scripts/mcp-tool-cost.js` print `{ "ok": true, "data": … }` with `--json`, or `{ "ok": false, "error": { "code", "message", "hint" } }` with exit 2 (1 for an MCP server that won't start) when they could not run. `ok: true` means the check ran; findings keep their exit 1.

### commands/ — Slash-command shims

Each file is a thin entrypoint that delegates to the corresponding skill. One file per command.

| Command | Invokes |
|---------|---------|
| `/prep` | `skills/prep` |
| `/review` | `skills/review` |
| `/extract-conventions` | `skills/extract-conventions` |
| `/write-tests` | `skills/write-tests` |
| `/pr-review` | `skills/review` (alias for `/review --pr`) |
| `/pr-author` | `skills/pr-author` |
| `/pr-triage` | `skills/pr-triage` |
| `/pre-push` | `skills/pre-push` |
| `/capture` | `skills/capture` |
| `/recap` | `skills/recap` |
| `/discover` | `skills/discover` |
| `/execute` | `skills/execute` |
| `/close-out` | `skills/close-out` |
| `/wrap` | `skills/wrap` |
| `/cycle` | `skills/cycle` |
| `/visual` | `skills/visual` |
| `/work-state` | `skills/work-state` (alias `/status`) |
| `/glossary` | `skills/glossary` |
| `/update-changelog` | `skills/update-changelog` |
| `/draft-plan` | Produces a versioned plan from an active spec |
| `/spec` | Interviews the user, writes a versioned spec under `.claude/specs/` |
| `/blueprint` | `skills/blueprint` |
| `/brainstorm` | `skills/brainstorm` |
| `/checkpoint` | `skills/checkpoint` |
| `/human-view` | `skills/human-view` |
| `/coordinate` | `skills/coordinate` |
| `/envision` | Interviews the user, writes a versioned top-level project vision under `.claude/visions/` |
| `/improve-prompt` | `skills/improve-prompt` |
| `/update-codemap` | `skills/update-codemap` |
| `/flow-check` | `skills/flow-check` |
| `/install-check` | `skills/install-check` |
| `/token-report` | `skills/token-report` |
| `/research` | `skills/research` |
| `/visualise-codemap` | `skills/visualise-codemap` |
| `/shortcuts` | `skills/shortcuts` |
| `/docs-drift` | `skills/docs-drift` |
| `/inbox` | `skills/inbox` |
| `/new-hook` | `skills/new-hook` |
| `/new-agent` | `skills/new-agent` |
| `/new-mcp` | `skills/new-mcp` |
| `/memory-audit` | `skills/memory-audit` |
| `/rules` | `skills/rules` |
| `/write` | `skills/write` |
| `/humanize` | Alias for `/write --humanize` |
| `/orchestrate` | `skills/orchestrate` |
| `/autonomize` | `skills/autonomize` |
| `/new-agents-md` | `skills/new-agents-md` |
| `/allow-skip-hooks` | Arms hook-skip-blocker to permit the next N git bypass commands |

A few skills have no command shim and are invoked by name or auto-fire only: `deliver` and `retrospect-core` (library-only), `design-proposal`, `dispatch`, `systematic-debugging`, `test-driven-development`, `using-git-worktrees`. `project-instructions` is not a skill at all — it is the cross-tool projector script, run as a Node CLI by bootstrap.

### agents/ — Specialized subagent definitions

Language and domain experts with tailored system prompts, tool allowlists, and model selections.

| Agent | Domain |
|-------|--------|
| `cpp-pro` | Modern C++ (C++11–23) — RAII, smart pointers, templates, performance |
| `c-sharp-pro` | Modern C# / .NET — async, LINQ, EF Core, ASP.NET Core |
| `rust-pro` | Idiomatic Rust — ownership, lifetimes, traits, async with Tokio |
| `react-pro` | React 19+ — hooks, Server Components, concurrent rendering |
| `metal-video-source-pro` | Metal textures from VideoToolbox via zero-copy IOSurface bridging |
| `vision-os-pro` | visionOS — RealityKit, ARKit, Swift↔Obj-C++ bridging |
| `unity-pro` | Unity 2022.3+ — gameplay, scenes/prefabs, ScriptableObject, Addressables, scripting perf, build pipeline |
| `unity-ui-pro` | Unity UI — UI Toolkit (UXML/USS/UIDocument) and UGUI, data binding, gamepad/keyboard input, runtime UI perf |
| `security-reviewer` | OWASP Top 10 / LLM Top 10 / Zero Trust vulnerability review |
| `cold-reader` | Read-only, no-history, no-CLAUDE.md reader of a spec, plan, decision trail or entry file (comprehension / readiness / reuse / trail / walk); used by `/spec --cold`, `/draft-plan --cold`, `/cycle` finalize, `/rules lint-md --walk` and `/new-agents-md` |
| `mcp-ts-pro` | TypeScript MCP servers — @modelcontextprotocol/sdk, Zod schemas, stdio/HTTP transport |
| `mcp-py-pro` | Python MCP servers — FastMCP, httpx, async tools, venv setup |

### mcps/ — MCP server projects

MCP (Model Context Protocol) server projects scaffolded by `/new-mcp`. Most are standalone — registered directly in `~/.claude.json` and run independently. The exception is `project-memory/`, the first-party memory MCP, which the bootstrap registers for you.

| Directory | Purpose |
|-----------|---------|
| `lib/` | Shared TypeScript utilities for API-wrapping servers (fetch, rate limiting, error formatting) |
| `lib-py/` | Shared Python utilities for API-wrapping servers (httpx-based fetch, rate limiting, errors) |
| `project-memory/` | First-party memory MCP — retrieval over the per-project memory store, codemap lookups (`trace_path`, `ranked_map`, `find_symbol`, `tests_for`) and handoffs; see [mcp-memory.md](mcp-memory.md); **registered by bootstrap** (the one MCP that is not standalone) |
| `unity/` | Custom Unity Editor MCP — TypeScript server + C# Editor extension (see below) |
| `godot/` | Custom Godot 4.x editor-bridge MCP — TypeScript server + GDScript editor plugin (see below) |
| `<name>/` | Individual MCP server projects (created by `/new-mcp`) |

#### Unity MCP

`mcps/unity/` is a custom Unity Editor MCP server developed in-tree alongside the other contexture tooling. Two processes — a TypeScript MCP server (stdio) and a C# Unity Editor extension (local HTTP bridge) — communicating over `localhost`. Tool surface is project-aware: capability negotiation at connect-time enables/disables tools based on installed packages (URP/HDRP, XRI, MRTK 3, test framework, etc.).

Domains exposed today (incremental slices A–N + post-N work):

| Domain | Representative tools |
|---|---|
| Scene / GameObject | `scene_info`, `scene_load`, `scene_save`, `scene_create` (seeds Main Camera + Directional Light by default; opt-in EventSystem; capability-aware XR rig from a template prefab), `go_create`, `go_find`, `go_set_transform`, `go_set_parent` |
| Component | `component_add`, `component_remove`, `component_set_property` / `component_set_properties` (asset refs by `{$guid}` / `{$path}`), `component_describe` |
| Asset pipeline | `asset_find`, `asset_create`, `asset_move`, `asset_import`, `asset_get_dependencies`, `manage_material` |
| Project settings | `manage_project_settings` (Tags / Layers / Quality), `manage_camera`, `manage_physics` |
| Input System | `manage_input` — read (`list_assets` / `inspect_asset` / `find_action`) **and** write `.inputactions` (`create_asset` / `add_map` / `add_action` / `add_binding` / `remove_*`) via the Input System API so Unity owns the GUIDs and `.meta` |
| Packages | `manage_packages` (UPM ops) |
| Scripts | `script_manage`, `script_find`, `script_edit` |
| Tests / Play Mode | `run_tests` (TestRunnerApi-backed), `playmode_set` (bounded Play Mode control) |
| Console | `console_read`, `console_filter`, `console_clear` |
| UI authoring | `ui_create_button`, `ui_create_text`, `ui_create_panel`, `ui_create_image`, `execute_menu_item` |
| Discovery / visibility | `component_describe`, `component_preview`, `component_tree` |
| Documentation | `unity_docs` (fetch official Unity docs) |
| Reflection | `unity_reflect` (read-only C# API inspection) |
| Validation | `validate_component` (generalized validator with MRTK rules under `#if UNITY_MCP_HAS_MRTK`) |
| Orchestration | `procedure_run` (server-side multi-step orchestrator — collapses N atomic frame-boundary waits into 1) |
| MRTK 3 | `mrtk3_*` family (inspect / validate UX components, gated on package presence) |
| XR Interaction (XRI) | `xri_*` family — driver takeover so input injection survives MRTK's per-frame state rewrite |

Reference: [`mcps/unity/CONTRIBUTING-DEBUG.md`](../mcps/unity/CONTRIBUTING-DEBUG.md). Error envelopes carry structured details on a second `Details: { ... }` line (parsed by callers via `/^Details: (\{.*\})$/m` + `JSON.parse`).

#### Godot MCP

`mcps/godot/` is a custom **Godot 4.x** editor-bridge MCP — the sibling of `mcps/unity/`, built in-tree on the same conventions. Two processes: a TypeScript MCP server (stdio) and a **GDScript editor plugin** (`addons/claude_mcp/`) that hosts a local WebSocket bridge and dispatches tool calls on the editor main thread. The plugin host is GDScript by design — it survives C# assembly reloads — but it drives **both GDScript and C#/.NET (GodotSharp) projects**.

It has a **dual surface** Godot rewards that Unity's single editor funnel doesn't:

- **Socket tools** — talk to the *live editor* over WebSocket (`EditorInterface`, undoable via `EditorUndoRedoManager`).
- **CLI tools** — shell the `godot` binary headlessly (`--headless`, `--export`) for run / export with real exit codes; `dotnet_build` for C# projects.

Tool surface (grows from the plugin's dynamic capability descriptor — no hardcoded tool list; ~42 tools, ~43 on a C# project):

| Domain | Surface | Representative tools |
|---|---|---|
| Project / scene / node | socket | `project_info`, `scene_info` / `scene_create` / `scene_open` / `scene_save` / `scene_reload`, `node_find` / `node_create` / `node_delete` / `node_reparent` / `node_duplicate` / `node_set_property` (all undoable) |
| Scripts | socket | `script_create`, `script_attach`, `script_edit`, `script_validate` |
| Project settings / input | socket | `project_settings_get` / `set`, `input_map_list` / `add` / `remove` |
| Game UI (Control nodes) | socket | `ui_create_control` (anchor-preset-aware, undoable), `ui_inspect_control`, `ui_set_anchors`, `ui_get_theme`, `ui_set_theme_override`, `ui_set_container_layout` |
| Content pipeline | socket | `import_asset` (image → `res://`, driven editor import), `set_resource` (Texture2D / AtlasTexture / StyleBoxTexture, undoable), `instance_scene` (instance a `.tscn` undoably), `create_resource` (author a custom `.tres`) |
| Viewport | socket | `view` (capture the 2D/3D editor viewport as a PNG — needs a windowed editor) |
| Runtime introspection | debugger | `runtime_tree`, `runtime_get_property` / `set_property`, `runtime_emit_signal` (inspect/modify the *live running game* over the `EngineDebugger` channel) |
| Run / export / build | CLI + socket | `run_project` / `get_debug_output` (CLI), `play_scene` / `stop_scene` (socket — run/stop the current scene without manual F5/F6), `export_preset`, `dotnet_build` (C# projects only — advertised only when the project is C#) |

Value coercion: socket setters coerce JSON to Godot Variants for common types (primitives, `Vector2/3`(`i`), `Color`, `Rect2`(`i`), `NodePath`, `res://` `Resource`/`StyleBox`) — unsupported types return a structured `InvalidInput` naming the type, never a silent wrong value.

Install differs from Unity: copy/symlink `godot-plugin/addons/claude_mcp/` into your project's `addons/`, enable it (Project Settings → Plugins), then register the server with `claude mcp add`. The plugin writes a per-project registry file (`~/.claude/godot-mcp/instances/<projectId>.json`) carrying the port **and the editor's own binary path** — so the server finds both the socket and the `godot` binary even when it isn't on `PATH`.

Reference: [`mcps/godot/README.md`](../mcps/godot/README.md) (install + full tool surface). Same error-envelope convention as the Unity MCP.

### architectural-rules/ — Tagged rule corpus

Queryable rules consumed by prep (before coding) and review (after coding). Each file has frontmatter with `scope`, `relevance`, and optional `kind`.

21 scopes, 129 rule files (`relevance: always` rules in `universal/` form the always-on floor; everything else is phase- or language/domain-gated, so it costs nothing until the work implicates it).

| Scope | Rules |
|-------|-------|
| `android/` (3) | lifecycle, resources-and-manifest, threading |
| `bash/` (3) | quoting, safety, structure |
| `codecs/` (3) | pipeline-lifetime, pixel-format-and-color, timing-and-buffers |
| `config-authoring/` (3) | cross-tool-core, share-readiness, thresholds — rules about *authoring this harness* (not user code): keep it shareable / leak-free, project cleanly cross-tool, and never let a bare count stand in for a judgment call |
| `cpp/` (11) | concurrency, const-correctness, error-paths, gpu-interop, headers, interfaces-and-abi, modern-cpp-raii, move-semantics, ownership, performance, templates |
| `csharp/` (10) | async, collections-and-linq, disposal, events-and-delegates, exceptions, generics-and-constraints, naming, nullable, unity-interop, value-types-and-allocs |
| `godot/` (7) | csharp-in-godot, editor-plugins, gdscript-style, nodes-and-scenes, runtime, signals, version-breaks |
| `linux/` (3) | ipc-and-signals, resources-and-fds, syscalls-and-errno |
| `openxr/` (4) | extensions-and-portability, input-actions, lifecycle-and-sessions, spaces-and-tracking |
| `python/` (5) | errors-and-resources, idioms, naming, packaging, typing |
| `rendering/` (5) | color-and-precision, compute-and-gpgpu, frame-graph-and-passes, resource-lifetime, shaders |
| `rust/` (10) | dependability, documentation, error-handling, flexibility, future-proofing, interoperability, macros, naming, predictability, type-safety |
| `sql/` (3) | formatting, query-structure, schema |
| `typescript/` (4) | async, modules, narrowing, type-system |
| `ui-craft/` (7) | direction, brand, platforms, craft-floor, refuse-defaults, interaction, motion |
| `unity/` (8) | component-design, input-actions-on-pointer, meta-files, namespaces-and-imports, serialization-and-inspector, ugui-skill-usage, ui-code, uitoolkit-uss-limits |
| `universal/` (21) | autonomy-default, boundary-discipline, canonical-commands, change-discipline, code-standards, config-is-truth, deep-modules, docs-and-comments, git, git-workflow, layering, naming, naming-and-comments, no-hardcoded-machine-paths, persist-before-discard, planning-depth, prose-authenticity, session-scope-boundary, skill-auto-fire, solid-and-responsibilities, test-quality |
| `vision/` (1) | reading-images |
| `web/` (3) | async, layering, state |
| `webrtc/` (3) | data-channels-and-reliability, media-and-tracks, peer-connection-lifecycle |

The table above is the **shipped tier** — the corpus that travels with this repo. You don't hand-edit it: the next `git pull` + bootstrap would clobber the change (the symlink points back at the repo). Instead, the **rule overlay** gives your own and your team's rules an update-safe home that *composes* with the shipped corpus.

#### Rule overlay — four tiers

Rules resolve across four tiers. Each tier mirrors the shipped layout exactly (`<scope>/<name>.md` with the same frontmatter), so a tier file is a drop-in. Higher tiers win:

```mermaid
flowchart TB
  P["① project/.claude/rules/<br/>(per-repo, committed)"]
  U["② ~/.claude/architectural-rules-local/<br/>(your machine, never synced)"]
  C["③ ~/.claude/architectural-rules-company/<br/>(team repo clone)"]
  S["④ ~/.claude/architectural-rules/<br/>(shipped — symlink into this repo)"]
  P -->|wins over| U -->|wins over| C -->|wins over| S
```

Effective precedence, highest first: **① project > ② user-local > ③ company > ④ shipped.** For any `<scope>/<name>` key, the highest tier that defines it wins.

Two override granularities and a disable, all driven through `/rules`:

- **Whole-file override** — a higher-tier file with the same key replaces the lower one entirely. Predictable, no merge ambiguity.
- **Field patch** — a higher-tier file declares `override: <key>` + `mode: patch` and lists only `remove` / `replace` / `add` deltas against bullet anchors. Unrelated upstream bullets keep flowing through; an orphaned anchor *fails loudly* (flagged in `/rules list`, base loads un-patched) — never a silent no-op.
- **Disable** — `/rules disable <key>` (global), `--project` (committed), or `--session` (until `/clear`). Disable = "use nothing"; override = "use mine instead."

Company tiers can carry `locked: true` — you can still override on your own machine, but it requires explicit confirmation, gets flagged in `/rules list`, and appends a team-visible entry to the project manifest's `divergences:` block. Transparency for the org, autonomy for the user; hard enforcement (if a team wants it) lives in CI/hooks, not here.

Resolution is a pre-filter owned by `/discover` and runs *before* the existing scope/relevance scan — everything downstream (prep capping, review drift matching) is unchanged. Manifests (`~/.claude/architectural-rules.config.yaml` + optional per-project `.claude/rules.config.yaml`) record the non-file decisions: company repo, disabled keys, enabled tiers. Full model in [`docs/architectural-rules-overlay.md`](architectural-rules-overlay.md).

### bootstrap/ — Idempotent per-machine installer

`bootstrap.js` wires this repo into `~/.claude/` — syncs claude-md and architectural-rules (whole-directory mode), skills, commands, agents, and hooks (per-item mode), and merges settings. Library modules under `lib/`: platform, backup, enablement, link, settings, mcps, verify.

### claude-md/ — Reusable CLAUDE.md fragments

- `_imports.md` — index of importable fragments for `~/.claude/CLAUDE.md`
- `memory-capture.md` — frontmatter template, folder layout, and capture discipline rules

### settings/ — Settings templates

- `settings.template.json` — full config with the default-on hook bundles (`security`, `gitDiscipline`, `bootstrapDrift`, `agentOutputContracts`, `codemapDirty`, `sessionGuard`, `rulePrime`, `fileHistory`, `compactSnapshot`, `codemapNudge`, `subagentRules`, `codemapRefresh`, `loopGuard`, `commandFacts`, `inbox`, `proseLint`, `killGuard`, `searchGuard`, `searchBudget`, `outgoingText`, `outputTrim`, `rereadStub`) plus the default-off bundles (`wrapTerminus`, `coordinateAuto`, `editChecks`, `skillTrace`, `testsFresh`, `diskGuard`, `sessionTitle`, `cloneGate`) and event registrations
- `settings.local.json.example` — empty placeholder for per-machine overrides (gitignored)

### docs/ — Internal reference documentation

One markdown file per organ/subsystem: architectural-rules, architectural-rules-overlay, blueprint-organ, bootstrap, brainstorm-organ, capture-organ, changelog-contract, checkpoint-organ, claude-projects, cycle-contract, coordinate-organ, delivery-organ, discover, human-view-organ, mcp-memory, memory-compression-spec, no-ask-contract, other-agents, plan-execute-workflow, prep-organ, project-architecture, recap-organ, reference (this file), review-organ, review-output-contract, scope-resolution-manifests, scope-resolution-resolver, security-hooks, skills-catalog, statusline, storage-tagging, update-codemap, wrap-organ. Not every organ has a dedicated doc — the census tables above are the complete list; docs/ covers the subsystems that need prose beyond a table row.
