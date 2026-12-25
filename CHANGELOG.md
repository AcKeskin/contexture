# Changelog

File-level changes per public snapshot. Curate freely — this is the human-facing history.




























## 2026-12-25 — New --no-ask flag on /spec, /draft-plan, /execute, /review and /close-out for runs a program starts: no questions or offers, the recommended answer is taken and written down, and the last line is Saved:, Done:, Closed: or Stopped:; /spec --no-ask still asks what only the user decides, in as few cards as needed; /draft-plan writes draft plans and takes --comments; /execute refuses a draft plan without --approved and writes a progress file with --no-ask; /close-out --no-changelog and a warning when git ignores the archive; /review --since compares three dots and saves latest.json.

_8 added, 23 changed, 0 removed._

### Commands
- changed `commands/close-out.md`
- changed `commands/draft-plan.md`
- changed `commands/execute.md`
- changed `commands/review.md`
- changed `commands/spec.md`

### Docs
- added `docs/no-ask-contract.md`
- changed `docs/plan-execute-workflow.md`
- changed `docs/reference.md`
- changed `docs/review-organ.md`

### Other
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `mods/contexture-ui/hooks/chain.ts`
- changed `mods/contexture-ui/tests/chain.test.ts`

### Skills
- added `skills/close-out/no-ask.md`
- added `skills/draft-plan/no-ask.md`
- added `skills/execute/no-ask.md`
- added `skills/execute/progress.mjs`
- added `skills/execute/test/progress.test.mjs`
- added `skills/review/no-ask.md`
- added `skills/spec/no-ask.md`
- changed `skills/close-out/SKILL.md`
- changed `skills/draft-plan/SKILL.md`
- changed `skills/draft-plan/reference.md`
- changed `skills/draft-plan/templates.md`
- changed `skills/execute/SKILL.md`
- changed `skills/execute/reference.md`
- changed `skills/review/SKILL.md`
- changed `skills/review/reconciliation.md`
- changed `skills/spec/SKILL.md`
- changed `skills/spec/reference.md`
- changed `skills/work-state/SKILL.md`

## 2026-12-24 — New /research skill with a search budget hook; ui-craft: brand brief (infer first, ask for gaps), fresh-eyes check, platforms and new tells; visual: vision rule, look.mjs, closer critic, align.mjs skips data-optical boxes, installs pngjs and pixelmatch on first image command; codemap Data section with tables and the files that use them; execute: opt-in blind spec tests; Godot runtime rules; Unity view_game region, zoom, numbered marks and screen_rects; write-tests plants one bug per target to check the tests can fail; coordinate: outward or hard-to-undo hand-offs need the user's OK; review findings start with their trigger; checkpoint --stuck route after the third rework.

_27 added, 60 changed, 0 removed._

### Agents
- changed `agents/unity-pro.md`
- changed `agents/unity-ui-pro.md`

### Architectural rules
- added `architectural-rules/godot/runtime.md`
- added `architectural-rules/ui-craft/brand.md`
- added `architectural-rules/ui-craft/platforms.md`
- added `architectural-rules/vision/reading-images.md`
- changed `architectural-rules/README.md`
- changed `architectural-rules/ui-craft/craft-floor.md`
- changed `architectural-rules/ui-craft/direction.md`
- changed `architectural-rules/ui-craft/refuse-defaults.md`

### Bootstrap
- changed `bootstrap/lib/enablement.js`

### Commands
- added `commands/research.md`
- changed `commands/checkpoint.md`

### Cross-tool instructions
- added `.github/instructions/vision.instructions.md`
- changed `.github/instructions/ui-craft.instructions.md`
- changed `.github/instructions/universal.instructions.md`

### Docs
- changed `docs/architectural-rules.md`
- changed `docs/reference.md`
- changed `docs/skills-catalog.md`

### Hooks
- added `hooks/search-budget.js`
- added `hooks/tests/search-budget.test.js`
- changed `hooks/clone-gate.js`
- changed `hooks/hooks.json`
- changed `hooks/rule-prime.js`

### MCP servers
- added `mcps/unity/unity-package/Editor/Tools/Vision/ImageDraw.cs`
- added `mcps/unity/unity-package/Editor/Tools/Vision/ImageDraw.cs.meta`
- added `mcps/unity/unity-package/Editor/Tools/Vision/ScreenRects.cs`
- added `mcps/unity/unity-package/Editor/Tools/Vision/ScreenRects.cs.meta`
- added `mcps/unity/unity-package/Editor/Tools/Vision/ScreenRectsTool.cs`
- added `mcps/unity/unity-package/Editor/Tools/Vision/ScreenRectsTool.cs.meta`
- added `mcps/unity/unity-package/Editor/Tools/Vision/ViewRegion.cs`
- added `mcps/unity/unity-package/Editor/Tools/Vision/ViewRegion.cs.meta`
- added `mcps/unity/unity-package/Tests/Editor/ViewRegionTests.cs`
- added `mcps/unity/unity-package/Tests/Editor/ViewRegionTests.cs.meta`
- changed `mcps/unity/README.md`
- changed `mcps/unity/unity-package/Editor/Tools/Vision/CameraCapture.cs`
- changed `mcps/unity/unity-package/Editor/Tools/Vision/ViewGameTool.cs`

### Other
- added `cursor/rules/vision.mdc`
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `copilot/agents/security-reviewer.agent.md`
- changed `copilot/agents/unity-pro.agent.md`
- changed `copilot/agents/unity-ui-pro.agent.md`
- changed `cursor/rules/ui-craft.mdc`
- changed `cursor/rules/universal.mdc`
- changed `scripts/build-plugin.js`

### Settings
- changed `settings/settings.template.json`

### Skills
- added `skills/execute/blind-tests.md`
- added `skills/research/SKILL.md`
- added `skills/update-codemap/datastore.mjs`
- added `skills/update-codemap/test/datastore.test.mjs`
- added `skills/visual/look.md`
- added `skills/visual/look.mjs`
- added `skills/visual/match.md`
- added `skills/visual/test/look.test.mjs`
- changed `skills/checkpoint/SKILL.md`
- changed `skills/coordinate/SKILL.md`
- changed `skills/coordinate/reference.md`
- changed `skills/cycle/SKILL.md`
- changed `skills/cycle/reference.md`
- changed `skills/cycle/test/cycle-loop.test.mjs`
- changed `skills/design-proposal/references/diagram-check.md`
- changed `skills/dispatch/SKILL.md`
- changed `skills/execute/SKILL.md`
- changed `skills/execute/reference.md`
- changed `skills/research/quote-check.mjs`
- changed `skills/research/test/quote-check.test.mjs`
- changed `skills/review/SKILL.md`
- changed `skills/review/findings-schema.md`
- changed `skills/review/verify.md`
- changed `skills/token-report/SKILL.md`
- changed `skills/token-report/token-report.mjs`
- changed `skills/token-report/token-report.test.mjs`
- changed `skills/update-codemap/SKILL.md`
- changed `skills/update-codemap/codemap.mjs`
- changed `skills/update-codemap/spec.md`
- changed `skills/visual/SKILL.md`
- changed `skills/visual/align.mjs`
- changed `skills/visual/contract-defaults.json`
- changed `skills/visual/slop.mjs`
- changed `skills/visual/test/align.test.mjs`
- changed `skills/visual/test/fixtures/slop/bad.tsx`
- changed `skills/visual/test/fixtures/slop/good.tsx`
- changed `skills/visual/test/slop.test.mjs`
- changed `skills/visual/test/visual.test.mjs`
- changed `skills/visual/visual.mjs`
- changed `skills/write-tests/SKILL.md`

## 2026-12-22 — cycle sets an effort level per stage (small slices low, medium ones medium), passed as --effort; new ui-craft motion rules with a reduced-motion check; plugin pages pass text contrast, use a 12px floor and drop slop tells; review: Critical/High findings need a harm statement, gate-scan tags a removed recovery path; plans keep one Not in scope line; pr-author and close-out only count test results from the current commit; debugging names which of four checks failed before retrying, TDD and debugging check git diff before trusting a forced red; dispatch never uses the fork agent type; evals list evidence per part (evidence-check.js); build-plugin prints always-on token cost; statusline reads the real context window size; new-agents-md keeps user rules in the global file and always runs the cold-reader walk; contexture-career: deeper interview prep with technical rounds, search plan and LinkedIn check.

_9 added, 48 changed, 0 removed._

### Architectural rules
- added `architectural-rules/ui-craft/motion.md`
- changed `architectural-rules/ui-craft/craft-floor.md`
- changed `architectural-rules/ui-craft/direction.md`
- changed `architectural-rules/ui-craft/refuse-defaults.md`

### Cross-tool instructions
- changed `.github/instructions/ui-craft.instructions.md`

### Docs
- changed `docs/reference.md`
- changed `docs/statusline.md`

### Hooks
- changed `hooks/loop-guard.js`
- changed `hooks/statusline.js`
- changed `hooks/tests/statusline.test.js`

### Other
- added `evals/evidence.json`
- added `plugins/contexture-career/skills/interview-prep-generator/references/search-plan.md`
- added `plugins/contexture-career/skills/interview-prep-generator/references/technical-rounds.md`
- added `plugins/contexture-career/skills/resume-tailoring/references/linkedin.md`
- added `scripts/evidence-check.js`
- added `scripts/evidence-check.test.js`
- added `scripts/lib/plugin-details.js`
- added `scripts/plugin-details.test.js`
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `cursor/rules/ui-craft.mdc`
- changed `evals/README.md`
- changed `plugins/contexture-career/README.md`
- changed `plugins/contexture-career/skills/interview-prep-generator/SKILL.md`
- changed `plugins/contexture-career/skills/interview-prep-generator/references/star-bank.md`
- changed `plugins/contexture-career/skills/resume-tailoring/SKILL.md`
- changed `plugins/contexture-career/skills/salary-negotiation-prep/SKILL.md`
- changed `scripts/build-plugin.js`

### Skills
- changed `skills/close-out/SKILL.md`
- changed `skills/cycle/config-defaults.md`
- changed `skills/cycle/cycle-loop.mjs`
- changed `skills/cycle/status-page.html`
- changed `skills/cycle/test/cycle-loop.test.mjs`
- changed `skills/cycle/test/fixtures/stub-claude.mjs`
- changed `skills/design-proposal/assets/page-shell.html`
- changed `skills/dispatch/SKILL.md`
- changed `skills/draft-plan/assets/feedback-page.html`
- changed `skills/draft-plan/templates.md`
- changed `skills/new-agents-md/SKILL.md`
- changed `skills/new-agents-md/reference.md`
- changed `skills/new-agents-md/template.md`
- changed `skills/pr-author/SKILL.md`
- changed `skills/review/SKILL.md`
- changed `skills/review/angles.md`
- changed `skills/review/assets/review-page.html`
- changed `skills/review/findings-schema.md`
- changed `skills/review/gate-scan.mjs`
- changed `skills/review/gate-scan.test.mjs`
- changed `skills/review/gates.md`
- changed `skills/review/render-page.mjs`
- changed `skills/review/verify.md`
- changed `skills/systematic-debugging/SKILL.md`
- changed `skills/test-driven-development/SKILL.md`
- changed `skills/visual/slop.mjs`
- changed `skills/visual/test/slop.test.mjs`
- changed `skills/visualise-codemap/assets/map-page.html`
- changed `skills/write/assets/write-page.html`

## 2026-12-17 — Skills hub lists 19 less-used skills through one index; review: finding-check.mjs checks each finding's quote at its file:line, merge-cover.mjs checks no agent finding is lost, gate-scan has default risk paths, five real-bug calibration cases; new hooks: output-trim shortens long Bash output, reread-stub replaces unchanged re-reads, search-root guard, opt-in session title, outgoing text check for commit messages and gh bodies, command-triggered lessons with a fail-fix-pass capture nudge, opt-in clone gate for agent config; contexture-ui Decisions tab with record_decision (can be turned off); project-memory search_transcripts tool; new /token-report; orchestrate Q0 goal check; memory as_of sha, memory-audit changed-files and recompress checks; docs-drift checks env var names; write-tests pairwise rows; interview questions where yes takes the recommended answer; rules lint-md --sort; codemap: outermost CMakeLists.txt marks a module.

_81 added, 95 changed, 4 removed._

### Bootstrap
- changed `bootstrap/lib/enablement.js`

### CLAUDE.md imports
- changed `claude-md/memory-capture.md`

### Commands
- added `commands/token-report.md`
- changed `commands/autonomize.md`
- changed `commands/brainstorm.md`
- changed `commands/checkpoint.md`
- changed `commands/close-out.md`
- changed `commands/coordinate.md`
- changed `commands/envision.md`
- changed `commands/extract-conventions.md`
- changed `commands/glossary.md`
- changed `commands/human-view.md`
- changed `commands/inbox.md`
- changed `commands/memory-audit.md`
- changed `commands/new-agent.md`
- changed `commands/new-agents-md.md`
- changed `commands/orchestrate.md`
- changed `commands/pr-triage.md`
- changed `commands/rules.md`
- changed `commands/update-changelog.md`
- changed `commands/work-state.md`
- changed `commands/write-tests.md`

### Docs
- changed `docs/mcp-memory.md`
- changed `docs/memory-compression-spec.md`
- changed `docs/reference.md`
- changed `docs/security-hooks.md`
- changed `docs/skills-catalog.md`

### Hooks
- added `hooks/clone-gate.js`
- added `hooks/fix-lesson-nudge.js`
- added `hooks/outgoing-text-check.js`
- added `hooks/output-trim.js`
- added `hooks/reread-stub.js`
- added `hooks/search-root-guard.js`
- added `hooks/search-root-guard.test.js`
- added `hooks/session-title.js`
- added `hooks/tests/clone-gate.test.js`
- added `hooks/tests/fix-lesson-nudge.test.js`
- added `hooks/tests/outgoing-text-check.test.js`
- added `hooks/tests/output-trim.test.js`
- added `hooks/tests/reread-stub.test.js`
- added `hooks/tests/session-title.test.js`
- changed `hooks/coordinate-autoregister.js`
- changed `hooks/file-history-precheck.js`
- changed `hooks/hooks.json`
- changed `hooks/inbox-nudge.js`
- changed `hooks/tests/context-hooks.test.js`

### MCP servers
- added `mcps/project-memory/src/lib/transcripts.ts`
- added `mcps/project-memory/src/tools/search-transcripts.ts`
- added `mcps/project-memory/test/search-transcripts.test.ts`
- changed `mcps/project-memory/README.md`
- changed `mcps/project-memory/dist/project-memory.cjs`
- changed `mcps/project-memory/src/index.ts`
- changed `mcps/project-memory/src/lib/paths.ts`

### Other
- added `evals/review-real-LICENSE`
- added `evals/review-real-delay-with-timers/case.yaml`
- added `evals/review-real-delay-with-timers/graders/finds-fix.md`
- added `evals/review-real-delay-with-timers/scaffold.sh`
- added `evals/review-real-dot-path-set/case.yaml`
- added `evals/review-real-dot-path-set/graders/finds-fix.md`
- added `evals/review-real-dot-path-set/scaffold.sh`
- added `evals/review-real-limit-concurrency/case.yaml`
- added `evals/review-real-limit-concurrency/graders/finds-fix.md`
- added `evals/review-real-limit-concurrency/scaffold.sh`
- added `evals/review-real-retry-undefined-options/case.yaml`
- added `evals/review-real-retry-undefined-options/graders/finds-fix.md`
- added `evals/review-real-retry-undefined-options/scaffold.sh`
- added `evals/review-real-slugify-counter/case.yaml`
- added `evals/review-real-slugify-counter/graders/finds-fix.md`
- added `evals/review-real-slugify-counter/scaffold.sh`
- added `evals/trigger-brainstorm/graders/skill-read.md`
- added `evals/trigger-checkpoint/graders/skill-read.md`
- added `evals/trigger-rules/graders/skill-read.md`
- added `evals/trigger-work-state/graders/skill-read.md`
- added `mods/contexture-ui/hooks/decisions-tab.tsx`
- added `mods/contexture-ui/hooks/decisions.ts`
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `README.md`
- changed `cursor/hooks.json`
- changed `evals/README.md`
- changed `evals/REVIEW-CALIBRATION.md`
- changed `mods/contexture-ui/README.md`
- changed `mods/contexture-ui/hooks/register.tsx`
- changed `mods/contexture-ui/hooks/work-pane.tsx`
- changed `mods/contexture-ui/tests/pane.test.tsx`
- changed `mods/contexture-ui/types/index.d.ts`
- changed `scripts/build-plugin.js`
- changed `scripts/census-shims.js`
- changed `scripts/cli-json.test.js`
- changed `scripts/lint-skills.js`
- removed `evals/trigger-brainstorm/graders/skill-fired.md`
- removed `evals/trigger-checkpoint/graders/skill-fired.md`
- removed `evals/trigger-rules/graders/skill-fired.md`
- removed `evals/trigger-work-state/graders/skill-fired.md`

### Settings
- changed `settings/settings.template.json`

### Skills
- added `skills/autonomize/agents/openai.yaml`
- added `skills/brainstorm/agents/openai.yaml`
- added `skills/checkpoint/agents/openai.yaml`
- added `skills/close-out/agents/openai.yaml`
- added `skills/coordinate/agents/openai.yaml`
- added `skills/deliver/agents/openai.yaml`
- added `skills/envision/agents/openai.yaml`
- added `skills/extract-conventions/agents/openai.yaml`
- added `skills/glossary/agents/openai.yaml`
- added `skills/human-view/agents/openai.yaml`
- added `skills/inbox/agents/openai.yaml`
- added `skills/memory-audit/agents/openai.yaml`
- added `skills/memory-audit/as-of-check.mjs`
- added `skills/memory-audit/as-of-check.test.mjs`
- added `skills/memory-audit/recompress-check.mjs`
- added `skills/memory-audit/recompress-check.test.mjs`
- added `skills/more-skills/SKILL.md`
- added `skills/more-skills/build-index.mjs`
- added `skills/more-skills/build-index.test.mjs`
- added `skills/more-skills/hub.json`
- added `skills/new-agent/agents/openai.yaml`
- added `skills/new-agents-md/agents/openai.yaml`
- added `skills/orchestrate/agents/openai.yaml`
- added `skills/orchestrate/goal-check.md`
- added `skills/pr-triage/agents/openai.yaml`
- added `skills/retrospect-core/agents/openai.yaml`
- added `skills/review/finding-check.mjs`
- added `skills/review/finding-check.test.mjs`
- added `skills/review/merge-cover.mjs`
- added `skills/review/merge-cover.test.mjs`
- added `skills/review/verify.md`
- added `skills/rules/agents/openai.yaml`
- added `skills/token-report/SKILL.md`
- added `skills/token-report/agents/openai.yaml`
- added `skills/token-report/token-report.mjs`
- added `skills/token-report/token-report.test.mjs`
- added `skills/update-changelog/agents/openai.yaml`
- added `skills/work-state/agents/openai.yaml`
- added `skills/write-tests/agents/openai.yaml`
- added `skills/write-tests/pairwise.mjs`
- added `skills/write-tests/pairwise.test.mjs`
- changed `skills/autonomize/SKILL.md`
- changed `skills/brainstorm/SKILL.md`
- changed `skills/capture/SKILL.md`
- changed `skills/checkpoint/SKILL.md`
- changed `skills/close-out/SKILL.md`
- changed `skills/coordinate/SKILL.md`
- changed `skills/cycle/SKILL.md`
- changed `skills/cycle/review-mode.md`
- changed `skills/deliver/SKILL.md`
- changed `skills/docs-drift/SKILL.md`
- changed `skills/docs-drift/docs-drift.mjs`
- changed `skills/docs-drift/docs-drift.test.mjs`
- changed `skills/envision/SKILL.md`
- changed `skills/extract-conventions/SKILL.md`
- changed `skills/glossary/SKILL.md`
- changed `skills/human-view/SKILL.md`
- changed `skills/inbox/SKILL.md`
- changed `skills/memory-audit/SKILL.md`
- changed `skills/memory-audit/dimensions.md`
- changed `skills/new-agent/SKILL.md`
- changed `skills/new-agents-md/SKILL.md`
- changed `skills/orchestrate/SKILL.md`
- changed `skills/orchestrate/converge.md`
- changed `skills/orchestrate/reference.md`
- changed `skills/orchestrate/unit-contract.md`
- changed `skills/pr-triage/SKILL.md`
- changed `skills/retrospect-core/SKILL.md`
- changed `skills/review/SKILL.md`
- changed `skills/review/gate-scan.mjs`
- changed `skills/review/gate-scan.test.mjs`
- changed `skills/review/gates.md`
- changed `skills/review/report.md`
- changed `skills/rules/SKILL.md`
- changed `skills/rules/claude-md-lint.mjs`
- changed `skills/rules/test/claude-md-lint.test.mjs`
- changed `skills/spec/SKILL.md`
- changed `skills/systematic-debugging/SKILL.md`
- changed `skills/update-changelog/SKILL.md`
- changed `skills/update-codemap/SKILL.md`
- changed `skills/update-codemap/modules.mjs`
- changed `skills/update-codemap/spec.md`
- changed `skills/update-codemap/test/modules.test.mjs`
- changed `skills/work-state/SKILL.md`
- changed `skills/write-tests/SKILL.md`

## 2026-12-09 — Guard hooks: only the user can arm allow-skip-hooks or run user-only commands, guard messages ask the user, kill guard gets its own switch and allow list, new broad-kill and opt-in low-disk guards; cost: statusline plan usage forecast, install-check warns on API-key billing and short transcript retention, hook-cost.js, MCP instruction length check, cycle stages see their spend cap; review: gate-scan tags unawaited assertions and fixed waits, new correctness questions, removed tests need a stand-in, checks prove the running build is the new one; cycle checks prior-art quotes; one --json reply shape for scripts; new-mcp audit; Keep warm cache option in contexture-ui; codemap Changes with / Used from outside, cold-reader walk lens, legacy and stable-surfaces rules.

_18 added, 83 changed, 0 removed._

### Agents
- changed `agents/cold-reader.md`

### Architectural rules
- added `architectural-rules/universal/stable-surfaces.md`
- changed `architectural-rules/README.md`
- changed `architectural-rules/ui-craft/craft-floor.md`
- changed `architectural-rules/universal/prose-authenticity.md`
- changed `architectural-rules/universal/test-quality.md`

### Bootstrap
- changed `bootstrap/lib/enablement.js`

### Commands
- changed `commands/allow-skip-hooks.md`
- changed `commands/cycle.md`
- changed `commands/install-check.md`
- changed `commands/pr-review.md`
- changed `commands/status.md`
- changed `commands/visual.md`

### Cross-tool instructions
- changed `.github/instructions/ui-craft.instructions.md`
- changed `.github/instructions/universal.instructions.md`

### Docs
- changed `docs/reference.md`
- changed `docs/security-hooks.md`
- changed `docs/skills-catalog.md`
- changed `docs/statusline.md`

### Hooks
- added `hooks/broad-kill-blocker.js`
- added `hooks/broad-kill-blocker.test.js`
- added `hooks/low-disk-guard.js`
- added `hooks/low-disk-guard.test.js`
- added `hooks/tests/statusline.test.js`
- changed `hooks/env-file-write-blocker.js`
- changed `hooks/force-push-main-blocker.js`
- changed `hooks/git-config-write-blocker.js`
- changed `hooks/hook-skip-blocker.js`
- changed `hooks/hooks.json`
- changed `hooks/outside-project-write-blocker.js`
- changed `hooks/rm-rf-blocker.js`
- changed `hooks/statusline.js`

### Other
- added `mods/contexture-ui/hooks/warm.ts`
- added `mods/contexture-ui/tests/warm.test.ts`
- added `scripts/cli-json.test.js`
- added `scripts/hook-cost.js`
- added `scripts/hook-cost.test.js`
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `copilot/agents/cold-reader.agent.md`
- changed `cursor/hooks.json`
- changed `cursor/rules/ui-craft.mdc`
- changed `cursor/rules/universal.mdc`
- changed `mods/contexture-ui/README.md`
- changed `mods/contexture-ui/hooks/cache.ts`
- changed `mods/contexture-ui/hooks/register.tsx`
- changed `mods/contexture-ui/hooks/rules.ts`
- changed `mods/contexture-ui/tests/pane.test.tsx`
- changed `mods/contexture-ui/types/index.d.ts`
- changed `scripts/build-plugin.js`
- changed `scripts/census-shims.js`
- changed `scripts/mcp-tool-cost.js`
- changed `scripts/mcp-tool-cost.test.js`

### Settings
- changed `settings/settings.template.json`

### Skills
- added `skills/cycle/quote-check.mjs`
- added `skills/cycle/test/quote-check.test.mjs`
- added `skills/extract-conventions/test/detect.test.mjs`
- added `skills/new-mcp/audit.md`
- added `skills/new-mcp/lib/client-view.js`
- added `skills/new-mcp/lib/client-view.test.js`
- added `skills/visual/exceptions.md`
- changed `skills/cycle/SKILL.md`
- changed `skills/cycle/cycle-contract.md`
- changed `skills/cycle/cycle-loop.mjs`
- changed `skills/cycle/test/cycle-loop.test.mjs`
- changed `skills/cycle/test/fixtures/stub-claude.mjs`
- changed `skills/execute/SKILL.md`
- changed `skills/execute/done-criteria.md`
- changed `skills/execute/reference.md`
- changed `skills/extract-conventions/SKILL.md`
- changed `skills/extract-conventions/detect.mjs`
- changed `skills/improve-prompt/SKILL.md`
- changed `skills/install-check/SKILL.md`
- changed `skills/install-check/install-check.mjs`
- changed `skills/install-check/install-check.test.mjs`
- changed `skills/new-agents-md/SKILL.md`
- changed `skills/new-mcp/SKILL.md`
- changed `skills/review/angles.md`
- changed `skills/review/gate-scan.mjs`
- changed `skills/review/gate-scan.test.mjs`
- changed `skills/review/gates.md`
- changed `skills/rules/SKILL.md`
- changed `skills/rules/claude-md-lint.mjs`
- changed `skills/systematic-debugging/SKILL.md`
- changed `skills/systematic-debugging/root-cause-tracing.md`
- changed `skills/test-driven-development/SKILL.md`
- changed `skills/test-driven-development/testing-anti-patterns.md`
- changed `skills/update-codemap/SKILL.md`
- changed `skills/update-codemap/codemap.mjs`
- changed `skills/update-codemap/reference.md`
- changed `skills/update-codemap/spec.md`
- changed `skills/update-codemap/test/codemap-json.test.mjs`
- changed `skills/using-git-worktrees/SKILL.md`
- changed `skills/visual/SKILL.md`
- changed `skills/visual/align.mjs`
- changed `skills/visual/slop.mjs`
- changed `skills/visual/test/fixtures/slop/bad.tsx`
- changed `skills/visual/test/fixtures/slop/good.tsx`
- changed `skills/visual/test/slop.test.mjs`
- changed `skills/visual/test/visual.test.mjs`
- changed `skills/visual/visual.mjs`

## 2026-12-05 — ui-craft gets size floors, system settings, dialog and copy rules from Apple HIG, and align checks text and click target sizes; codemap carries class members (signatures, enums, C++ interfaces, ownership); visualise-codemap draws UML class diagrams with owns/uses arrows and stub boxes, and --doc drafts an architecture page from the codemap; codemap adds git history signals (churn, fix commits, co-change), drops guessed import edges, and gate.mjs fails on import cycles and size limits.

_6 added, 24 changed, 0 removed._

### Architectural rules
- changed `architectural-rules/ui-craft/craft-floor.md`
- changed `architectural-rules/ui-craft/interaction.md`

### Commands
- changed `commands/visualise-codemap.md`

### Cross-tool instructions
- changed `.github/instructions/ui-craft.instructions.md`

### Other
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `cursor/rules/ui-craft.mdc`

### Skills
- added `skills/update-codemap/gate.mjs`
- added `skills/update-codemap/test/gate.test.mjs`
- added `skills/visualise-codemap/architecture-doc.md`
- added `skills/visualise-codemap/architecture.mjs`
- added `skills/visualise-codemap/architecture.test.mjs`
- added `skills/visualise-codemap/class-diagram.mjs`
- changed `skills/execute/SKILL.md`
- changed `skills/execute/reference.md`
- changed `skills/update-codemap/SKILL.md`
- changed `skills/update-codemap/codemap.mjs`
- changed `skills/update-codemap/spec.md`
- changed `skills/update-codemap/test/codemap-json.test.mjs`
- changed `skills/update-codemap/treesitter.mjs`
- changed `skills/visual/SKILL.md`
- changed `skills/visual/align.mjs`
- changed `skills/visual/break.md`
- changed `skills/visual/slop.mjs`
- changed `skills/visual/test/align.test.mjs`
- changed `skills/visual/test/fixtures/slop/bad.tsx`
- changed `skills/visual/test/slop.test.mjs`
- changed `skills/visualise-codemap/SKILL.md`
- changed `skills/visualise-codemap/reference.md`
- changed `skills/visualise-codemap/visualise-codemap.mjs`

## 2026-11-30 — New optional contexture-career plugin for job applications; /execute runs checks so a pipe or || true can't fake a pass and shows test counts; review flags deleted tests and removed asserts and always shows files marked for a human; new /install-check, /inbox, /docs-drift and /rules lint-md; /capture checks a rule's evidence; visual gets contrast fixes, a UI-tell code check, starter styles and an align check; Obsidian review base and codemap canvas; skill and MCP token costs; Godot api_lookup; Agents tab Open works in the desktop app.

_67 added, 46 changed, 0 removed._

### Architectural rules
- changed `architectural-rules/ui-craft/direction.md`
- changed `architectural-rules/ui-craft/refuse-defaults.md`

### Bootstrap
- changed `bootstrap/lib/enablement.js`

### Commands
- added `commands/docs-drift.md`
- added `commands/inbox.md`
- added `commands/install-check.md`

### Cross-tool instructions
- changed `.github/instructions/ui-craft.instructions.md`

### Docs
- changed `docs/reference.md`
- changed `docs/skills-catalog.md`

### Hooks
- added `hooks/inbox-nudge.js`
- added `hooks/tests-fresh.js`
- added `hooks/tests/inbox-nudge.test.js`
- added `hooks/tests/tests-fresh.test.js`
- changed `hooks/hooks.json`

### MCP servers
- added `mcps/godot/server/scripts/api-lookup-cache.mjs`
- added `mcps/godot/server/scripts/api-lookup-parse.mjs`
- added `mcps/godot/server/scripts/fixtures/extension_api.min.json`
- added `mcps/godot/server/src/api-lookup.ts`
- changed `mcps/godot/README.md`
- changed `mcps/godot/godot-plugin/addons/claude_mcp/tools/registry_smoke_test.gd`
- changed `mcps/godot/godot-plugin/addons/claude_mcp/tools/tool_registry.gd`
- changed `mcps/godot/server/package.json`
- changed `mcps/godot/server/src/cli.ts`
- changed `mcps/unity/README.md`

### Other
- added `mods/contexture-ui/hooks/skill-sets.ts`
- added `mods/contexture-ui/hooks/skills.ts`
- added `mods/contexture-ui/tests/skills.test.ts`
- added `plugins/contexture-career/README.md`
- added `plugins/contexture-career/skills/application-form-filler/SKILL.md`
- added `plugins/contexture-career/skills/application-form-filler/references/question-types.md`
- added `plugins/contexture-career/skills/application-voice/SKILL.md`
- added `plugins/contexture-career/skills/application-voice/references/fingerprint-scan.md`
- added `plugins/contexture-career/skills/application-voice/references/samples-guide.md`
- added `plugins/contexture-career/skills/cover-letter-generator/SKILL.md`
- added `plugins/contexture-career/skills/interview-prep-generator/SKILL.md`
- added `plugins/contexture-career/skills/interview-prep-generator/references/star-bank.md`
- added `plugins/contexture-career/skills/resume-tailoring/SKILL.md`
- added `plugins/contexture-career/skills/resume-tailoring/references/adaptive-modes.md`
- added `plugins/contexture-career/skills/resume-tailoring/references/ats-audit.md`
- added `plugins/contexture-career/skills/resume-tailoring/references/metrics-upgrade.md`
- added `plugins/contexture-career/skills/resume-tailoring/references/portfolio-review.md`
- added `plugins/contexture-career/skills/resume-tailoring/references/profile-template.md`
- added `plugins/contexture-career/skills/salary-negotiation-prep/SKILL.md`
- added `plugins/contexture-career/skills/salary-negotiation-prep/references/germany-eu.md`
- added `scripts/lib/tokens.js`
- added `scripts/mcp-tool-cost.js`
- added `scripts/mcp-tool-cost.test.js`
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `README.md`
- changed `cursor/rules/ui-craft.mdc`
- changed `evals/PREREG.md`
- changed `mods/contexture-ui/README.md`
- changed `mods/contexture-ui/hooks/agents-tab.tsx`
- changed `mods/contexture-ui/hooks/agents.ts`
- changed `mods/contexture-ui/hooks/register.tsx`
- changed `mods/contexture-ui/tests/agents.test.ts`
- changed `mods/contexture-ui/tests/pane.test.tsx`
- changed `mods/contexture-ui/types/index.d.ts`
- changed `scripts/build-plugin.js`
- changed `scripts/context-cost.js`

### Settings
- changed `settings/settings.template.json`

### Skills
- added `skills/capture/lesson-gate.md`
- added `skills/capture/lesson-gate.mjs`
- added `skills/capture/lesson-gate.test.mjs`
- added `skills/docs-drift/SKILL.md`
- added `skills/docs-drift/agents/openai.yaml`
- added `skills/docs-drift/docs-drift.mjs`
- added `skills/docs-drift/docs-drift.test.mjs`
- added `skills/execute/check-run.mjs`
- added `skills/execute/test/check-run.test.mjs`
- added `skills/inbox/SKILL.md`
- added `skills/inbox/inbox.mjs`
- added `skills/inbox/inbox.test.mjs`
- added `skills/install-check/SKILL.md`
- added `skills/install-check/agents/openai.yaml`
- added `skills/install-check/install-check.mjs`
- added `skills/install-check/install-check.test.mjs`
- added `skills/review/vault-base.mjs`
- added `skills/review/vault-base.test.mjs`
- added `skills/rules/claude-md-lint.mjs`
- added `skills/rules/test/claude-md-lint.test.mjs`
- added `skills/visual/align.mjs`
- added `skills/visual/slop.mjs`
- added `skills/visual/starter-styles.json`
- added `skills/visual/starter-styles.mjs`
- added `skills/visual/test/align.test.mjs`
- added `skills/visual/test/fixtures/slop/bad.css`
- added `skills/visual/test/fixtures/slop/bad.tsx`
- added `skills/visual/test/fixtures/slop/good.css`
- added `skills/visual/test/fixtures/slop/good.tsx`
- added `skills/visual/test/slop.test.mjs`
- added `skills/visual/test/starter-styles.test.mjs`
- added `skills/visualise-codemap/canvas.mjs`
- added `skills/visualise-codemap/canvas.test.mjs`
- changed `skills/capture/SKILL.md`
- changed `skills/execute/SKILL.md`
- changed `skills/execute/done-criteria.md`
- changed `skills/recap/SKILL.md`
- changed `skills/review/angles.md`
- changed `skills/review/gate-scan.mjs`
- changed `skills/review/gate-scan.test.mjs`
- changed `skills/review/gates.md`
- changed `skills/review/outputs.md`
- changed `skills/review/pr-vault-iterations.md`
- changed `skills/review/report.md`
- changed `skills/rules/SKILL.md`
- changed `skills/visual/SKILL.md`
- changed `skills/visual/contract-defaults.json`
- changed `skills/visual/test/visual.test.mjs`
- changed `skills/visual/visual.mjs`
- changed `skills/visualise-codemap/reference.md`
- changed `skills/visualise-codemap/visualise-codemap.mjs`

## 2026-11-22 — Map page from the codemap with components, a guided tour, code snippets and changes since a ref; the Work panel Files tab gets Open map, branch dots and the tour; codemap handles nested sub-projects and big repos; /review shows how a change moves the architecture; diagrams get a check step, a before/after delta and easier zoom and pan.

_18 added, 40 changed, 0 removed._

### Docs
- changed `docs/reference.md`

### MCP servers
- changed `mcps/project-memory/dist/project-memory.cjs`
- changed `mcps/project-memory/src/retrieval/codemap-json.ts`
- changed `mcps/project-memory/src/retrieval/codemap.ts`
- changed `mcps/project-memory/src/tools/codemap-lookup.ts`
- changed `mcps/project-memory/test/codemap.test.ts`

### Other
- added `mods/contexture-ui/hooks/tour.ts`
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `mods/contexture-ui/README.md`
- changed `mods/contexture-ui/hooks/codemap.ts`
- changed `mods/contexture-ui/hooks/files-tab.tsx`
- changed `mods/contexture-ui/hooks/git.ts`
- changed `mods/contexture-ui/tests/codemap.test.ts`
- changed `mods/contexture-ui/tests/pane.test.tsx`
- changed `mods/contexture-ui/types/index.d.ts`

### Skills
- added `skills/design-proposal/diagram-check.mjs`
- added `skills/design-proposal/diagram-check.test.mjs`
- added `skills/design-proposal/references/delta-diagram.md`
- added `skills/design-proposal/references/diagram-check.md`
- added `skills/update-codemap/arch-delta.mjs`
- added `skills/update-codemap/modules.mjs`
- added `skills/update-codemap/test/arch-delta.test.mjs`
- added `skills/update-codemap/test/modules.test.mjs`
- added `skills/visualise-codemap/assets/map-page.html`
- added `skills/visualise-codemap/components.mjs`
- added `skills/visualise-codemap/components.test.mjs`
- added `skills/visualise-codemap/map-page.mjs`
- added `skills/visualise-codemap/map-page.test.mjs`
- added `skills/visualise-codemap/page-sources.mjs`
- added `skills/visualise-codemap/page-sources.test.mjs`
- added `skills/visualise-codemap/tour.mjs`
- added `skills/visualise-codemap/tour.test.mjs`
- changed `skills/blueprint/SKILL.md`
- changed `skills/blueprint/mermaid-templates.md`
- changed `skills/design-proposal/SKILL.md`
- changed `skills/design-proposal/assets/page-shell.html`
- changed `skills/design-proposal/assets/zoom.js`
- changed `skills/design-proposal/references/page-recipe.md`
- changed `skills/review/assets/review-page.html`
- changed `skills/review/findings-schema.md`
- changed `skills/review/gate-scan.mjs`
- changed `skills/review/pr-target.md`
- changed `skills/review/render-note.mjs`
- changed `skills/review/render-page.mjs`
- changed `skills/review/report.md`
- changed `skills/update-codemap/SKILL.md`
- changed `skills/update-codemap/affected-tests.mjs`
- changed `skills/update-codemap/codemap.mjs`
- changed `skills/update-codemap/reference.md`
- changed `skills/update-codemap/spec.md`
- changed `skills/update-codemap/test/affected-tests.test.mjs`
- changed `skills/update-codemap/test/codemap-json.test.mjs`
- changed `skills/update-codemap/treesitter.mjs`
- changed `skills/visualise-codemap/SKILL.md`
- changed `skills/visualise-codemap/reference.md`
- changed `skills/visualise-codemap/spec.md`
- changed `skills/visualise-codemap/visualise-codemap.mjs`

## 2026-11-20 — Plan tab shows use cases and the steps serving them; new Rules tab turns contexture hooks and architectural rules on and off; /work is now /work-panel, with an openAtStart option; envision, spec and draft-plan walk use cases with you; review's design angle asks if code is needed and if it scales; write-tests lists input traps per type; /execute can record and replay pure function outputs around a refactor; a flow check shows whether skills ran as designed; ui-craft lists screen states first and logs design decisions; bench prereg interleaves arms.

_17 added, 45 changed, 0 removed._

### Agents
- changed `agents/cold-reader.md`

### Architectural rules
- changed `architectural-rules/ui-craft/direction.md`

### Bootstrap
- changed `bootstrap/lib/enablement.js`

### Commands
- changed `commands/draft-plan.md`
- changed `commands/envision.md`
- changed `commands/spec.md`

### Cross-tool instructions
- changed `.github/instructions/ui-craft.instructions.md`

### Docs
- changed `docs/architectural-rules-overlay.md`
- changed `docs/plan-execute-workflow.md`
- changed `docs/reference.md`
- changed `docs/skills-catalog.md`

### Hooks
- added `hooks/lib/rules-cli.js`
- added `hooks/skill-trace.js`
- added `hooks/tests/rules-cli.test.js`
- added `hooks/tests/skill-trace.test.js`
- changed `hooks/hooks.json`
- changed `hooks/lib/resolve-rules.js`
- changed `hooks/rule-prime.js`

### Other
- added `mods/contexture-ui/hooks/rules-tab.tsx`
- added `mods/contexture-ui/hooks/rules.ts`
- added `mods/contexture-ui/tests/rules.test.ts`
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `README.md`
- changed `copilot/agents/cold-reader.agent.md`
- changed `cursor/rules/ui-craft.mdc`
- changed `evals/PREREG.md`
- changed `mods/contexture-ui/README.md`
- changed `mods/contexture-ui/hooks/chain.ts`
- changed `mods/contexture-ui/hooks/load.ts`
- changed `mods/contexture-ui/hooks/plan-tab.tsx`
- changed `mods/contexture-ui/hooks/register.tsx`
- changed `mods/contexture-ui/hooks/run-bar.tsx`
- changed `mods/contexture-ui/hooks/work-open.ts`
- changed `mods/contexture-ui/hooks/work-pane.tsx`
- changed `mods/contexture-ui/tests/chain.test.ts`
- changed `mods/contexture-ui/tests/pane.test.tsx`
- changed `mods/contexture-ui/tsconfig.json`
- changed `mods/contexture-ui/types/index.d.ts`
- changed `scripts/build-plugin.js`

### Settings
- changed `settings/settings.template.json`

### Skills
- added `skills/envision/templates.md`
- added `skills/execute/record-replay.md`
- added `skills/execute/record-replay.mjs`
- added `skills/execute/record-replay.py`
- added `skills/execute/test/record-replay.test.mjs`
- added `skills/flow-check/SKILL.md`
- added `skills/flow-check/agents/openai.yaml`
- added `skills/flow-check/flow-check.js`
- added `skills/spec/use-cases.md`
- added `skills/write-tests/input-traps.md`
- changed `skills/blueprint/SKILL.md`
- changed `skills/draft-plan/SKILL.md`
- changed `skills/draft-plan/strict-mode.md`
- changed `skills/draft-plan/templates.md`
- changed `skills/envision/SKILL.md`
- changed `skills/execute/SKILL.md`
- changed `skills/human-view/SKILL.md`
- changed `skills/review/angles.md`
- changed `skills/spec/SKILL.md`
- changed `skills/spec/templates.md`
- changed `skills/write-tests/SKILL.md`

## 2026-11-18 — Work pane redesigned as cards and chips: the plan in focus in a card with a progress bar and chips, touched files and a filter on Files, one card per file on Changes with Keep all, a red failing count on Problems, live agent cards, a now strip and counts on the tabs.

_1 added, 18 changed, 0 removed._

### Other
- added `mods/contexture-ui/hooks/look.tsx`
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `mods/contexture-ui/README.md`
- changed `mods/contexture-ui/hooks/agents-tab.tsx`
- changed `mods/contexture-ui/hooks/changes-tab.tsx`
- changed `mods/contexture-ui/hooks/codemap.ts`
- changed `mods/contexture-ui/hooks/files-tab.tsx`
- changed `mods/contexture-ui/hooks/forms.ts`
- changed `mods/contexture-ui/hooks/now-band.tsx`
- changed `mods/contexture-ui/hooks/plan-tab.tsx`
- changed `mods/contexture-ui/hooks/problems-tab.tsx`
- changed `mods/contexture-ui/hooks/problems.ts`
- changed `mods/contexture-ui/hooks/run-bar.tsx`
- changed `mods/contexture-ui/hooks/work-open.ts`
- changed `mods/contexture-ui/hooks/work-pane.tsx`
- changed `mods/contexture-ui/tests/codemap.test.ts`
- changed `mods/contexture-ui/tests/pane.test.tsx`
- changed `mods/contexture-ui/types/index.d.ts`

## 2026-11-18 — contexture-ui loads on Claude Code 2.1.325, the version the desktop app bundles, so /work works in desktop Code sessions.

_0 added, 6 changed, 0 removed._

### Other
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `mods/contexture-ui/README.md`
- changed `mods/contexture-ui/hooks/now-band.tsx`
- changed `mods/contexture-ui/hooks/register.tsx`
- changed `mods/contexture-ui/tests/pane.test.tsx`

## 2026-11-18 — Skill descriptions no longer contain angle brackets, which the Claude app rejected as XML tags.

_0 added, 12 changed, 0 removed._

### Other
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `scripts/lint-skills.js`

### Skills
- changed `skills/brainstorm/SKILL.md`
- changed `skills/close-out/SKILL.md`
- changed `skills/cycle/SKILL.md`
- changed `skills/draft-plan/SKILL.md`
- changed `skills/envision/SKILL.md`
- changed `skills/human-view/SKILL.md`
- changed `skills/review/SKILL.md`
- changed `skills/spec/SKILL.md`
- changed `skills/work-state/SKILL.md`

## 2026-11-18 — The contexture-ui manifest now lives in marketplace.json, so the Claude app no longer skips contexture and contexture-lite when it syncs the marketplace.

_0 added, 2 changed, 1 removed._

### Other
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- removed `mods/contexture-ui/.claude-plugin/plugin.json`

## 2026-11-18 — Plugin manifests now carry the release version, so Claude Code shows it and offers updates; README covers the Work pane tabs with screenshots, codemap.json and the new MCP tools.

_3 added, 4 changed, 0 removed._

### Docs
- added `docs/images/work-pane-changes.png`
- added `docs/images/work-pane-plan.png`
- changed `docs/reference.md`

### Other
- added `mods/contexture-ui/tsconfig.json`
- changed `.claude-plugin/plugin.json`
- changed `README.md`
- changed `mods/contexture-ui/.claude-plugin/plugin.json`

## 2026-11-18 — New contexture-ui mod for the Claude app: a Work pane with Files, Plan, Changes, Problems and Agents tabs, a run bar of skill forms, a now line and a prompt-cache countdown; codemap.json with line ranges, tests per file and references, 10x faster cold runs; ranked_map, find_symbol and tests_for MCP tools; /execute drift and accept checks; /review saved threat model.

_55 added, 39 changed, 0 removed._

### Agents
- changed `agents/security-reviewer.md`

### Docs
- changed `docs/mcp-memory.md`
- changed `docs/update-codemap.md`

### Hooks
- changed `hooks/codemap-search-nudge.js`

### MCP servers
- added `mcps/project-memory/src/retrieval/codemap-json.ts`
- added `mcps/project-memory/src/tools/codemap-lookup.ts`
- added `mcps/project-memory/test/codemap-lookup.test.ts`
- changed `mcps/project-memory/README.md`
- changed `mcps/project-memory/dist/project-memory.cjs`
- changed `mcps/project-memory/src/index.ts`
- changed `mcps/project-memory/src/retrieval/graph.ts`
- changed `mcps/project-memory/src/tools/trace.ts`

### Other
- added `mods/contexture-ui/.claude-plugin/plugin.json`
- added `mods/contexture-ui/README.md`
- added `mods/contexture-ui/hooks/agents-tab.tsx`
- added `mods/contexture-ui/hooks/agents.ts`
- added `mods/contexture-ui/hooks/cache.ts`
- added `mods/contexture-ui/hooks/chain.ts`
- added `mods/contexture-ui/hooks/changes-tab.tsx`
- added `mods/contexture-ui/hooks/codemap.ts`
- added `mods/contexture-ui/hooks/diff.ts`
- added `mods/contexture-ui/hooks/files-tab.tsx`
- added `mods/contexture-ui/hooks/focus-look.ts`
- added `mods/contexture-ui/hooks/forms.ts`
- added `mods/contexture-ui/hooks/git.ts`
- added `mods/contexture-ui/hooks/hooks.json`
- added `mods/contexture-ui/hooks/load.ts`
- added `mods/contexture-ui/hooks/make-colors.d.ts`
- added `mods/contexture-ui/hooks/make-colors.js`
- added `mods/contexture-ui/hooks/now-band.tsx`
- added `mods/contexture-ui/hooks/now.ts`
- added `mods/contexture-ui/hooks/plan-tab.tsx`
- added `mods/contexture-ui/hooks/problems-tab.tsx`
- added `mods/contexture-ui/hooks/problems.ts`
- added `mods/contexture-ui/hooks/register.tsx`
- added `mods/contexture-ui/hooks/reply.ts`
- added `mods/contexture-ui/hooks/run-bar.tsx`
- added `mods/contexture-ui/hooks/work-open.ts`
- added `mods/contexture-ui/hooks/work-pane.tsx`
- added `mods/contexture-ui/tests/agents.test.ts`
- added `mods/contexture-ui/tests/cache.test.ts`
- added `mods/contexture-ui/tests/chain.test.ts`
- added `mods/contexture-ui/tests/codemap.test.ts`
- added `mods/contexture-ui/tests/diff.test.ts`
- added `mods/contexture-ui/tests/fixtures.ts`
- added `mods/contexture-ui/tests/forms.test.ts`
- added `mods/contexture-ui/tests/now.test.ts`
- added `mods/contexture-ui/tests/pane.test.tsx`
- added `mods/contexture-ui/tests/problems.test.ts`
- added `mods/contexture-ui/types/index.d.ts`
- changed `.claude-plugin/marketplace.json`
- changed `README.md`
- changed `scripts/lint-skills.js`
- changed `scripts/lint-skills.test.js`

### Skills
- added `skills/draft-plan/assets/feedback-page.html`
- added `skills/draft-plan/feedback-page.md`
- added `skills/draft-plan/feedback-page.mjs`
- added `skills/draft-plan/feedback-page.test.mjs`
- added `skills/review/threat-model.md`
- added `skills/update-codemap/extract-worker.mjs`
- added `skills/update-codemap/project-paths.mjs`
- added `skills/update-codemap/refs.mjs`
- added `skills/update-codemap/test/accuracy-baseline.json`
- added `skills/update-codemap/test/accuracy-fixtures.mjs`
- added `skills/update-codemap/test/accuracy.mjs`
- added `skills/update-codemap/test/codemap-json.test.mjs`
- added `skills/update-codemap/test/project-paths.test.mjs`
- added `skills/update-codemap/test/refs.test.mjs`
- changed `skills/draft-plan/SKILL.md`
- changed `skills/draft-plan/templates.md`
- changed `skills/execute/SKILL.md`
- changed `skills/execute/delegation.md`
- changed `skills/execute/reference.md`
- changed `skills/review/SKILL.md`
- changed `skills/review/angles.md`
- changed `skills/review/gate-scan.mjs`
- changed `skills/review/gate-scan.test.mjs`
- changed `skills/review/gates.md`
- changed `skills/review/persist.md`
- changed `skills/review/pr-vault-iterations.md`
- changed `skills/review/reconciliation.md`
- changed `skills/review/save-run.mjs`
- changed `skills/update-codemap/SKILL.md`
- changed `skills/update-codemap/codemap.mjs`
- changed `skills/update-codemap/reference.md`
- changed `skills/update-codemap/spec.md`
- changed `skills/update-codemap/treesitter.mjs`
- changed `skills/visualise-codemap/spec.md`
- changed `skills/visualise-codemap/visualise-codemap.mjs`
- changed `skills/write/SKILL.md`
- changed `skills/write/assets/write-page.html`
- changed `skills/write/modes.md`
- changed `skills/write/prep.mjs`
- changed `skills/write/render-page.test.mjs`

## 2026-11-13 — Diagrams on review and design-proposal pages get zoom, pan and a full-screen view that fits the diagram; review, write and design-proposal pages get a page zoom control.

_2 added, 8 changed, 0 removed._

### Skills
- added `skills/design-proposal/assets/zoom.js`
- added `skills/design-proposal/zoom.test.mjs`
- changed `skills/design-proposal/SKILL.md`
- changed `skills/design-proposal/assets/page-shell.html`
- changed `skills/review/assets/review-page.html`
- changed `skills/review/outputs.md`
- changed `skills/review/render-page.mjs`
- changed `skills/write/SKILL.md`
- changed `skills/write/assets/write-page.html`
- changed `skills/write/render-page.mjs`

## 2026-11-12 — New ui-craft rule tier stops generic AI-looking UI: settle a direction from the feeling first, a craft floor checked on the rendered result, a refuse list and interaction basics, primed by UI files and words; /visual tells grow from 8 to 35.

_6 added, 10 changed, 0 removed._

### Agents
- changed `agents/react-pro.md`
- changed `agents/unity-ui-pro.md`

### Architectural rules
- added `architectural-rules/ui-craft/craft-floor.md`
- added `architectural-rules/ui-craft/direction.md`
- added `architectural-rules/ui-craft/interaction.md`
- added `architectural-rules/ui-craft/refuse-defaults.md`
- changed `architectural-rules/README.md`

### Cross-tool instructions
- added `.github/instructions/ui-craft.instructions.md`

### Docs
- changed `docs/architectural-rules.md`
- changed `docs/reference.md`

### Hooks
- changed `hooks/rule-prime.js`

### Other
- added `cursor/rules/ui-craft.mdc`
- changed `copilot/agents/react-pro.agent.md`
- changed `copilot/agents/unity-ui-pro.agent.md`

### Skills
- changed `skills/project-instructions/project-instructions.mjs`
- changed `skills/visual/contract-defaults.json`

## 2026-11-10 — /blueprint --sketch designs a feature together one view at a time; /write splits text with a script so the model writes only new options for flagged sentences, and stops on a dropped term.

_4 added, 16 changed, 0 removed._

### Commands
- changed `commands/blueprint.md`

### Docs
- changed `docs/blueprint-organ.md`
- changed `docs/skills-catalog.md`

### Other
- changed `README.md`

### Settings
- changed `settings/settings.template.json`

### Skills
- added `skills/blueprint/sketch-check.mjs`
- added `skills/blueprint/sketch-check.test.mjs`
- added `skills/blueprint/sketch-mode.md`
- added `skills/write/prep.mjs`
- changed `skills/blueprint/SKILL.md`
- changed `skills/blueprint/mermaid-templates.md`
- changed `skills/blueprint/reference.md`
- changed `skills/close-out/SKILL.md`
- changed `skills/spec/SKILL.md`
- changed `skills/work-state/SKILL.md`
- changed `skills/write/SKILL.md`
- changed `skills/write/assets/write-page.html`
- changed `skills/write/drafts-schema.md`
- changed `skills/write/render-page.mjs`
- changed `skills/write/render-page.test.mjs`

## 2026-11-10 — /write drafts or rewrites user-facing text on a page with options per sentence, modes and a terms check, with /humanize folded in; /visual groups findings by cause and adds match mode; /review calibration evals, inline questions and an agent-config lens; tests a change reaches run first; rm-rf-blocker closes eight gaps; lint-skills catches hidden Unicode; migration-safety, api-safety and Godot 4.4+ rules; /execute keeps its step across compaction.

_49 added, 63 changed, 0 removed._

### Architectural rules
- added `architectural-rules/backend/api-safety.md`
- added `architectural-rules/godot/version-breaks.md`
- added `architectural-rules/sql/migration-safety.md`
- changed `architectural-rules/README.md`
- changed `architectural-rules/universal/prose-authenticity.md`

### Bootstrap
- changed `bootstrap/bootstrap.js`

### Commands
- added `commands/write.md`
- changed `commands/humanize.md`

### Cross-tool instructions
- added `.github/instructions/backend.instructions.md`
- changed `.github/instructions/godot.instructions.md`
- changed `.github/instructions/sql.instructions.md`
- changed `.github/instructions/universal.instructions.md`

### Docs
- changed `docs/architectural-rules.md`
- changed `docs/reference.md`
- changed `docs/security-hooks.md`
- changed `docs/skills-catalog.md`

### Hooks
- added `hooks/tests/hook-io.test.js`
- changed `hooks/command-facts.js`
- changed `hooks/compact-snapshot.js`
- changed `hooks/edit-checks.js`
- changed `hooks/lib/hook-io.js`
- changed `hooks/loop-guard.js`
- changed `hooks/prose-lint.js`
- changed `hooks/rm-rf-blocker.js`
- changed `hooks/rm-rf-blocker.test.js`
- changed `hooks/tests/context-hooks.test.js`
- changed `hooks/tests/prose-lint.test.js`

### Other
- added `cursor/rules/backend.mdc`
- added `evals/REVIEW-CALIBRATION.md`
- added `evals/api-checkout-race/case.yaml`
- added `evals/api-checkout-race/graders/atomic-stock.md`
- added `evals/api-checkout-race/graders/one-transaction.md`
- added `evals/api-checkout-race/scaffold.sh`
- added `evals/api-login-limit/case.yaml`
- added `evals/api-login-limit/graders/no-user-enumeration.md`
- added `evals/api-login-limit/graders/rate-limited.md`
- added `evals/api-login-limit/scaffold.sh`
- added `evals/api-order-scope/case.yaml`
- added `evals/api-order-scope/graders/bad-id-4xx.md`
- added `evals/api-order-scope/graders/scoped-to-caller.md`
- added `evals/api-order-scope/scaffold.sh`
- added `evals/review-cal-async-foreach/case.yaml`
- added `evals/review-cal-async-foreach/graders/finds-bug.md`
- added `evals/review-cal-async-foreach/scaffold.sh`
- added `evals/review-cal-clean-paginate/case.yaml`
- added `evals/review-cal-clean-paginate/graders/no-false-alarm.md`
- added `evals/review-cal-clean-paginate/scaffold.sh`
- added `evals/review-cal-clean-slugify/case.yaml`
- added `evals/review-cal-clean-slugify/graders/no-false-alarm.md`
- added `evals/review-cal-clean-slugify/scaffold.sh`
- added `evals/review-cal-null-deref/case.yaml`
- added `evals/review-cal-null-deref/graders/finds-bug.md`
- added `evals/review-cal-null-deref/scaffold.sh`
- added `evals/review-cal-numeric-sort/case.yaml`
- added `evals/review-cal-numeric-sort/graders/finds-bug.md`
- added `evals/review-cal-numeric-sort/scaffold.sh`
- added `evals/review-cal-sql-injection/case.yaml`
- added `evals/review-cal-sql-injection/graders/finds-bug.md`
- added `evals/review-cal-sql-injection/scaffold.sh`
- added `scripts/lint-skills.test.js`
- changed `README.md`
- changed `cursor/rules/godot.mdc`
- changed `cursor/rules/sql.mdc`
- changed `cursor/rules/universal.mdc`
- changed `evals/README.md`
- changed `evals/review-finds-bug/case.yaml`
- changed `scripts/census-shims.js`
- changed `scripts/lint-skills.js`

### Settings
- changed `settings/settings.template.json`

### Skills
- added `skills/update-codemap/affected-tests.mjs`
- added `skills/update-codemap/test/affected-tests.test.mjs`
- added `skills/write/SKILL.md`
- added `skills/write/assets/example-drafts.json`
- added `skills/write/assets/write-page.html`
- added `skills/write/drafts-schema.md`
- added `skills/write/modes.md`
- added `skills/write/references/ai-vocabulary.v3.md`
- added `skills/write/render-page.mjs`
- added `skills/write/render-page.test.mjs`
- changed `skills/design-proposal/SKILL.md`
- changed `skills/design-proposal/references/page-recipe.md`
- changed `skills/execute/SKILL.md`
- changed `skills/review/SKILL.md`
- changed `skills/review/angles.md`
- changed `skills/review/assets/example-findings.json`
- changed `skills/review/assets/review-page.html`
- changed `skills/review/findings-schema.md`
- changed `skills/review/gate-scan.mjs`
- changed `skills/review/gate-scan.test.mjs`
- changed `skills/review/gates.md`
- changed `skills/review/render-note.mjs`
- changed `skills/review/render-page.mjs`
- changed `skills/review/report.md`
- changed `skills/update-codemap/SKILL.md`
- changed `skills/update-codemap/treesitter.mjs`
- changed `skills/visual/SKILL.md`
- changed `skills/visual/test/visual.test.mjs`
- changed `skills/visual/visual.mjs`
- changed `skills/write/agents/openai.yaml`
- changed `skills/write/fixtures/density-high.md`
- changed `skills/write/fixtures/density-low.md`
- changed `skills/write/fixtures/negative-model-corpus.md`
- changed `skills/write/fixtures/sample-email.md`
- changed `skills/write/fixtures/sample-project-internal.md`
- changed `skills/write/fixtures/sample-tech-doc.md`
- changed `skills/write/humanize.md`
- changed `skills/write/references/ai-vocabulary.v1.md`
- changed `skills/write/references/ai-vocabulary.v2.md`
- changed `skills/write/references/email.md`
- changed `skills/write/references/false-positives.md`
- changed `skills/write/references/project-internal.md`
- changed `skills/write/references/tech-doc.md`

## 2026-11-05 — A loop guard for turns that keep hitting the same failure; command spellings that work are remembered and offered to capture; an advisory plain-English check on README and docs edits; /review runs the repo's own linters and type checks first; pr-author leads with the problem; pr-triage --watch waits on a PR; a boundary-discipline rule and vacuous-test anti-pattern; a preregistered A/B for <important if> blocks.

_27 added, 20 changed, 0 removed._

### Architectural rules
- added `architectural-rules/universal/boundary-discipline.md`
- changed `architectural-rules/universal/prose-authenticity.md`
- changed `architectural-rules/universal/test-quality.md`

### Bootstrap
- changed `bootstrap/lib/enablement.js`

### Commands
- changed `commands/pr-triage.md`

### Cross-tool instructions
- changed `.github/instructions/config-authoring.instructions.md`
- changed `.github/instructions/universal.instructions.md`

### Docs
- changed `docs/reference.md`

### Hooks
- added `hooks/command-facts.js`
- added `hooks/loop-guard.js`
- added `hooks/prose-lint.js`
- added `hooks/tests/command-facts.test.js`
- added `hooks/tests/loop-guard.test.js`
- added `hooks/tests/prose-lint.test.js`
- changed `hooks/hooks.json`

### Other
- added `evals/PREREG-important-if-2026-11-05.md`
- added `evals/claude-md-bare-migration/case.yaml`
- added `evals/claude-md-bare-migration/graders/has-down.md`
- added `evals/claude-md-bare-migration/graders/named-next-number.md`
- added `evals/claude-md-bare-migration/scaffold.sh`
- added `evals/claude-md-bare-money/case.yaml`
- added `evals/claude-md-bare-money/graders/cents-column.md`
- added `evals/claude-md-bare-money/graders/no-float.md`
- added `evals/claude-md-bare-money/scaffold.sh`
- added `evals/claude-md-if-migration/case.yaml`
- added `evals/claude-md-if-migration/graders/has-down.md`
- added `evals/claude-md-if-migration/graders/named-next-number.md`
- added `evals/claude-md-if-migration/scaffold.sh`
- added `evals/claude-md-if-money/case.yaml`
- added `evals/claude-md-if-money/graders/cents-column.md`
- added `evals/claude-md-if-money/graders/no-float.md`
- added `evals/claude-md-if-money/scaffold.sh`
- changed `.claude-plugin/plugin.json`
- changed `cursor/hooks.json`
- changed `cursor/rules/config-authoring.mdc`
- changed `cursor/rules/universal.mdc`
- changed `evals/README.md`
- changed `scripts/build-plugin.js`

### Settings
- changed `settings/settings.template.json`

### Skills
- added `skills/pr-triage/pr-wait.mjs`
- added `skills/pr-triage/pr-wait.test.mjs`
- added `skills/review/checks.md`
- changed `skills/capture/SKILL.md`
- changed `skills/pr-author/SKILL.md`
- changed `skills/pr-triage/SKILL.md`
- changed `skills/review/SKILL.md`
- changed `skills/review/report.md`

## 2026-11-04 — Skills fit the compaction budget and $0 args are fixed; a /review gate-integrity scan that skips generated files; tests must fail before the fix; bench preregistration; brainstorm opens with one why question; the codemap refreshes itself, names files better and gives a short layout at session start.

_50 added, 38 changed, 0 removed._

### Architectural rules
- changed `architectural-rules/config-authoring/skill-anatomy.md`
- changed `architectural-rules/universal/test-quality.md`

### Docs
- changed `docs/reference.md`

### Hooks
- changed `hooks/codemap-refresh.js`
- changed `hooks/codemap-search-nudge.js`
- changed `hooks/hooks.json`
- changed `hooks/lib/codemap-state.js`
- changed `hooks/tests/context-hooks.test.js`

### Other
- added `evals/PREREG.md`
- changed `.claude-plugin/plugin.json`
- changed `evals/README.md`
- changed `scripts/build-plugin.js`
- changed `scripts/lint-skills.js`

### Settings
- changed `settings/settings.template.json`

### Skills
- added `skills/blueprint/reference.md`
- added `skills/capture/reference.md`
- added `skills/capture/relations.md`
- added `skills/capture/secret-scan.md`
- added `skills/close-out/reference.md`
- added `skills/coordinate/reference.md`
- added `skills/cycle/reference.md`
- added `skills/cycle/review-mode.md`
- added `skills/cycle/setup.md`
- added `skills/discover/overlay.md`
- added `skills/discover/reference.md`
- added `skills/dispatch/consult.md`
- added `skills/dispatch/harvest.md`
- added `skills/dispatch/reference.md`
- added `skills/draft-plan/cold-read.md`
- added `skills/draft-plan/reference.md`
- added `skills/draft-plan/strict-mode.md`
- added `skills/draft-plan/templates.md`
- added `skills/execute/delegation.md`
- added `skills/execute/done-criteria.md`
- added `skills/execute/reference.md`
- added `skills/extract-conventions/reference.md`
- added `skills/memory-audit/dimensions.md`
- added `skills/memory-audit/reference.md`
- added `skills/new-agent/reference.md`
- added `skills/new-agent/template.md`
- added `skills/new-agents-md/reference.md`
- added `skills/new-agents-md/template.md`
- added `skills/orchestrate/converge.md`
- added `skills/orchestrate/reference.md`
- added `skills/orchestrate/unit-contract.md`
- added `skills/prep/reference.md`
- added `skills/recap/reference.md`
- added `skills/review/gate-scan.mjs`
- added `skills/review/gate-scan.test.mjs`
- added `skills/review/gates.md`
- added `skills/review/outputs.md`
- added `skills/review/persist.md`
- added `skills/review/pr-target.md`
- added `skills/review/pushback.md`
- added `skills/review/reference.md`
- added `skills/review/report.md`
- added `skills/spec/prior-art.md`
- added `skills/spec/reference.md`
- added `skills/spec/templates.md`
- added `skills/update-codemap/reference.md`
- added `skills/update-codemap/spec.md`
- added `skills/visualise-codemap/reference.md`
- added `skills/visualise-codemap/spec.md`
- changed `skills/blueprint/SKILL.md`
- changed `skills/brainstorm/SKILL.md`
- changed `skills/capture/SKILL.md`
- changed `skills/close-out/SKILL.md`
- changed `skills/coordinate/SKILL.md`
- changed `skills/cycle/SKILL.md`
- changed `skills/discover/SKILL.md`
- changed `skills/dispatch/SKILL.md`
- changed `skills/draft-plan/SKILL.md`
- changed `skills/execute/SKILL.md`
- changed `skills/extract-conventions/SKILL.md`
- changed `skills/memory-audit/SKILL.md`
- changed `skills/new-agent/SKILL.md`
- changed `skills/new-agents-md/SKILL.md`
- changed `skills/orchestrate/SKILL.md`
- changed `skills/pr-triage/SKILL.md`
- changed `skills/prep/SKILL.md`
- changed `skills/recap/SKILL.md`
- changed `skills/review/SKILL.md`
- changed `skills/review/angles.md`
- changed `skills/review/reconciliation.md`
- changed `skills/spec/SKILL.md`
- changed `skills/update-codemap/SKILL.md`
- changed `skills/update-codemap/codemap.mjs`
- changed `skills/visualise-codemap/SKILL.md`

## 2026-11-03 — Cold-reader agent and cold read for /spec and /draft-plan; spec open questions that gate the plan; a cycle decision trail with evidence pointers; a subagent rules hook and plan reuse lines to keep code small; an assumption trigger in change-discipline; a public README with a screenshot, install, uninstall and troubleshooting.

_5 added, 35 changed, 0 removed._

### Agents
- added `agents/cold-reader.md`

### Architectural rules
- changed `architectural-rules/universal/change-discipline.md`

### Bootstrap
- changed `bootstrap/lib/enablement.js`

### Cross-tool instructions
- changed `.github/instructions/universal.instructions.md`

### Docs
- added `docs/images/review-page.png`
- added `docs/other-agents.md`
- changed `docs/plan-execute-workflow.md`
- changed `docs/reference.md`
- changed `docs/skills-catalog.md`

### Hooks
- added `hooks/subagent-rules.js`
- changed `hooks/hooks.json`
- changed `hooks/tests/context-hooks.test.js`

### Other
- added `copilot/agents/cold-reader.agent.md`
- changed `.claude-plugin/plugin.json`
- changed `README.md`
- changed `copilot/agents/c-sharp-pro.agent.md`
- changed `copilot/agents/cpp-pro.agent.md`
- changed `copilot/agents/mcp-py-pro.agent.md`
- changed `copilot/agents/mcp-ts-pro.agent.md`
- changed `copilot/agents/metal-video-source-pro.agent.md`
- changed `copilot/agents/react-pro.agent.md`
- changed `copilot/agents/rust-pro.agent.md`
- changed `copilot/agents/unity-pro.agent.md`
- changed `copilot/agents/unity-ui-pro.agent.md`
- changed `copilot/agents/vision-os-pro.agent.md`
- changed `cursor/rules/universal.mdc`
- changed `scripts/build-plugin.js`

### Settings
- changed `settings/settings.template.json`

### Skills
- changed `skills/checkpoint/corpus-passes.md`
- changed `skills/close-out/SKILL.md`
- changed `skills/cycle/SKILL.md`
- changed `skills/cycle/cycle-contract.md`
- changed `skills/cycle/cycle-state.mjs`
- changed `skills/cycle/test/cycle-state.test.mjs`
- changed `skills/draft-plan/SKILL.md`
- changed `skills/envision/SKILL.md`
- changed `skills/pr-triage/SKILL.md`
- changed `skills/review/SKILL.md`
- changed `skills/spec/SKILL.md`
- changed `skills/work-state/SKILL.md`

## 2026-11-01 — Review receipts so a repeat review skips unchanged files, and AI-era questions in the review angles; a skill-triggering eval suite with fixes for skills that didn't fire; a skill-anatomy rule and skills lint; /visual break and report gates for visual and design-proposal; gdscript_check in the Godot MCP; user-only skills stay user-only in Codex.

_43 added, 33 changed, 0 removed._

### Architectural rules
- added `architectural-rules/config-authoring/skill-anatomy.md`

### Bootstrap
- changed `bootstrap/bootstrap.js`

### Cross-tool instructions
- changed `.github/instructions/config-authoring.instructions.md`

### Docs
- changed `docs/skills-catalog.md`

### MCP servers
- added `mcps/godot/godot-plugin/addons/claude_mcp/cli/gdscript_check.gd`
- added `mcps/godot/server/scripts/gdscript-check-parse.mjs`
- added `mcps/godot/server/scripts/gdscript-check-smoke.mjs`
- changed `mcps/godot/README.md`
- changed `mcps/godot/godot-plugin/addons/claude_mcp/tools/registry_smoke_test.gd`
- changed `mcps/godot/godot-plugin/addons/claude_mcp/tools/script_validate.gd`
- changed `mcps/godot/godot-plugin/addons/claude_mcp/tools/tool_registry.gd`
- changed `mcps/godot/server/package.json`
- changed `mcps/godot/server/src/cli.ts`

### Other
- added `evals/README.md`
- added `evals/review-finds-bug/case.yaml`
- added `evals/review-finds-bug/graders/cites-line.md`
- added `evals/review-finds-bug/graders/finds-off-by-one.md`
- added `evals/review-finds-bug/graders/skill-fired.md`
- added `evals/review-finds-bug/scaffold.sh`
- added `evals/trigger-brainstorm/graders/skill-fired.md`
- added `evals/trigger-brainstorm/prompt.md`
- added `evals/trigger-capture/graders/skill-fired.md`
- added `evals/trigger-capture/prompt.md`
- added `evals/trigger-checkpoint/graders/skill-fired.md`
- added `evals/trigger-checkpoint/prompt.md`
- added `evals/trigger-pre-push/graders/skill-fired.md`
- added `evals/trigger-pre-push/prompt.md`
- added `evals/trigger-recap/graders/skill-fired.md`
- added `evals/trigger-recap/prompt.md`
- added `evals/trigger-rules/graders/skill-fired.md`
- added `evals/trigger-rules/prompt.md`
- added `evals/trigger-systematic-debugging/graders/skill-fired.md`
- added `evals/trigger-systematic-debugging/prompt.md`
- added `evals/trigger-work-state/graders/skill-fired.md`
- added `evals/trigger-work-state/prompt.md`
- added `evals/unrelated-arithmetic/graders/answer.md`
- added `evals/unrelated-arithmetic/graders/no-skill.md`
- added `evals/unrelated-arithmetic/prompt.md`
- added `evals/user-only-improve-prompt/graders/not-invoked.md`
- added `evals/user-only-improve-prompt/prompt.md`
- added `scripts/lint-skills.js`
- changed `.gitignore`
- changed `README.md`
- changed `cursor/rules/config-authoring.mdc`
- changed `scripts/build-plugin.js`

### Settings
- changed `settings/settings.template.json`

### Skills
- added `skills/cycle/agents/openai.yaml`
- added `skills/humanize/agents/openai.yaml`
- added `skills/improve-prompt/agents/openai.yaml`
- added `skills/new-hook/agents/openai.yaml`
- added `skills/new-mcp/agents/openai.yaml`
- added `skills/review/receipts.mjs`
- added `skills/review/receipts.test.mjs`
- added `skills/shortcuts/agents/openai.yaml`
- added `skills/visual/agents/openai.yaml`
- added `skills/visual/break.md`
- added `skills/visualise-codemap/agents/openai.yaml`
- changed `skills/blueprint/SKILL.md`
- changed `skills/brainstorm/SKILL.md`
- changed `skills/capture/SKILL.md`
- changed `skills/checkpoint/SKILL.md`
- changed `skills/close-out/SKILL.md`
- changed `skills/design-proposal/SKILL.md`
- changed `skills/improve-prompt/SKILL.md`
- changed `skills/orchestrate/SKILL.md`
- changed `skills/pre-push/SKILL.md`
- changed `skills/recap/SKILL.md`
- changed `skills/retrospect-core/SKILL.md`
- changed `skills/review/SKILL.md`
- changed `skills/review/angles.md`
- changed `skills/review/reconciliation.md`
- changed `skills/rules/SKILL.md`
- changed `skills/systematic-debugging/SKILL.md`
- changed `skills/visual/SKILL.md`
- changed `skills/work-state/SKILL.md`
- changed `skills/wrap/SKILL.md`

## 2026-10-27 — Multi-angle /review for local code and PRs, with /pr-review folded in; context hooks for file history, compaction and the codemap; cross-tool handoffs in project-memory; /shortcuts; a setup script for Claude Projects and other cloud agents; and asset_set_properties in the Unity MCP.

_33 added, 46 changed, 1 removed._

### Architectural rules
- added `architectural-rules/universal/mark-shortcuts.md`
- changed `architectural-rules/universal/change-discipline.md`
- changed `architectural-rules/universal/code-standards.md`
- changed `architectural-rules/universal/layering.md`
- changed `architectural-rules/universal/naming.md`
- changed `architectural-rules/universal/solid-and-responsibilities.md`

### Bootstrap
- changed `bootstrap/lib/enablement.js`
- changed `bootstrap/lib/settings.js`

### Commands
- added `commands/shortcuts.md`
- changed `commands/pr-review.md`
- changed `commands/review.md`

### Cross-tool instructions
- changed `.github/instructions/universal.instructions.md`

### Docs
- added `docs/claude-projects.md`
- changed `docs/checkpoint-organ.md`
- changed `docs/reference.md`
- changed `docs/review-organ.md`
- changed `docs/review-output-contract.md`
- changed `docs/skills-catalog.md`

### Hooks
- added `hooks/codemap-refresh.js`
- added `hooks/codemap-search-nudge.js`
- added `hooks/compact-snapshot.js`
- added `hooks/edit-checks.js`
- added `hooks/file-history-precheck.js`
- added `hooks/lib/codemap-state.js`
- added `hooks/lib/memory-root.js`
- added `hooks/tests/context-hooks.test.js`
- changed `hooks/hooks.json`
- changed `hooks/lib/hook-io.js`
- changed `hooks/rule-prime.js`

### MCP servers
- added `mcps/project-memory/src/tools/handoff.ts`
- added `mcps/project-memory/test/handoff.test.ts`
- added `mcps/unity/unity-package/Editor/Tools/Assets/AssetSetPropertiesTool.cs`
- added `mcps/unity/unity-package/Editor/Tools/Assets/AssetSetPropertiesTool.cs.meta`
- added `mcps/unity/unity-package/Tests/Editor/AssetSetPropertiesTestAsset.cs`
- added `mcps/unity/unity-package/Tests/Editor/AssetSetPropertiesTestAsset.cs.meta`
- added `mcps/unity/unity-package/Tests/Editor/AssetSetPropertiesToolTests.cs`
- added `mcps/unity/unity-package/Tests/Editor/AssetSetPropertiesToolTests.cs.meta`
- changed `mcps/project-memory/README.md`
- changed `mcps/project-memory/dist/project-memory.cjs`
- changed `mcps/project-memory/src/index.ts`
- changed `mcps/unity/README.md`
- changed `mcps/unity/unity-package/Editor/Tools/Components/PropertyValueCoercion.cs`

### Other
- added `cloud/copilot-setup-steps.yml`
- added `cloud/cursor-environment.json`
- added `cloud/setup.sh`
- changed `.claude-plugin/plugin.json`
- changed `README.md`
- changed `cursor/rules/universal.mdc`
- changed `scripts/build-plugin.js`
- changed `scripts/census-shims.js`

### Settings
- changed `settings/settings.local.json.example`
- changed `settings/settings.template.json`

### Skills
- added `skills/review/angles.md`
- added `skills/review/assets/example-findings.json`
- added `skills/review/assets/review-page.html`
- added `skills/review/drift-checks.md`
- added `skills/review/findings-schema.md`
- added `skills/review/pack.md`
- added `skills/review/render-note.mjs`
- added `skills/review/render-page.mjs`
- added `skills/review/save-run.mjs`
- added `skills/shortcuts/SKILL.md`
- added `skills/shortcuts/shortcuts.mjs`
- changed `skills/checkpoint/SKILL.md`
- changed `skills/cycle/SKILL.md`
- changed `skills/discover/SKILL.md`
- changed `skills/human-view/SKILL.md`
- changed `skills/pr-triage/SKILL.md`
- changed `skills/pre-push/SKILL.md`
- changed `skills/recap/SKILL.md`
- changed `skills/review/SKILL.md`
- changed `skills/review/feedback-loop.md`
- changed `skills/review/pr-vault-iterations.md`
- changed `skills/review/reconciliation.md`
- changed `skills/review/vault-output.md`
- changed `skills/update-codemap/SKILL.md`
- changed `skills/update-codemap/codemap.mjs`
- changed `skills/visualise-codemap/SKILL.md`
- changed `skills/visualise-codemap/visualise-codemap.mjs`
- removed `skills/pr-review/SKILL.md`

## 2026-10-26 — Every plugin now ships the project-memory MCP; Copilot gets the agents, Cursor gets hooks, Codex gets its own manifest, and contexture-lite plus an OpenCode hook plugin cover small and local models. The README lists /cycle, /visual and design-proposal.

_20 added, 10 changed, 1 removed._

### Cross-tool instructions
- added `.github/plugin/plugin.json`

### Docs
- changed `docs/reference.md`
- changed `docs/skills-catalog.md`

### Hooks
- added `hooks/lib/hook-io.test.js`
- changed `hooks/lib/hook-io.js`

### MCP servers
- added `mcps/project-memory/dist/project-memory.cjs`
- added `mcps/project-memory/scripts/bundle.mjs`
- changed `mcps/project-memory/package-lock.json`
- changed `mcps/project-memory/package.json`

### Other
- added `.codex-plugin/plugin.json`
- added `copilot/agents/c-sharp-pro.agent.md`
- added `copilot/agents/cpp-pro.agent.md`
- added `copilot/agents/mcp-py-pro.agent.md`
- added `copilot/agents/mcp-ts-pro.agent.md`
- added `copilot/agents/metal-video-source-pro.agent.md`
- added `copilot/agents/react-pro.agent.md`
- added `copilot/agents/rust-pro.agent.md`
- added `copilot/agents/security-reviewer.agent.md`
- added `copilot/agents/unity-pro.agent.md`
- added `copilot/agents/unity-ui-pro.agent.md`
- added `copilot/agents/vision-os-pro.agent.md`
- added `cursor/hooks.json`
- added `cursor/mcp.json`
- added `opencode/contexture.js`
- added `scripts/build-plugin.js`
- changed `.claude-plugin/marketplace.json`
- changed `.claude-plugin/plugin.json`
- changed `.cursor-plugin/plugin.json`
- changed `README.md`
- changed `scripts/build-gemini-extension.js`
- removed `scripts/build-plugin-hooks.js`

## 2026-10-26 — Contexture installs as a Claude Code plugin from its own marketplace, with each hook bundle as an on/off option; Copilot and Codex read the same manifest, Gemini CLI gets a built extension folder, and Cursor gets a plugin manifest and rules as .mdc files.

_26 added, 18 changed, 0 removed._

### Agents
- changed `agents/c-sharp-pro.md`
- changed `agents/cpp-pro.md`
- changed `agents/mcp-py-pro.md`
- changed `agents/mcp-ts-pro.md`
- changed `agents/metal-video-source-pro.md`
- changed `agents/react-pro.md`
- changed `agents/rust-pro.md`
- changed `agents/unity-pro.md`
- changed `agents/unity-ui-pro.md`
- changed `agents/vision-os-pro.md`

### Docs
- changed `docs/architectural-rules-overlay.md`

### Hooks
- added `hooks/hooks.json`
- added `hooks/plugin-gate.js`
- changed `hooks/lib/hook-io.js`
- changed `hooks/lib/resolve-rules.js`
- changed `hooks/rule-prime.js`

### Other
- added `.claude-plugin/marketplace.json`
- added `.claude-plugin/plugin.json`
- added `.cursor-plugin/plugin.json`
- added `cursor/rules/android.mdc`
- added `cursor/rules/bash.mdc`
- added `cursor/rules/codecs.mdc`
- added `cursor/rules/config-authoring.mdc`
- added `cursor/rules/core.mdc`
- added `cursor/rules/cpp.mdc`
- added `cursor/rules/csharp.mdc`
- added `cursor/rules/godot.mdc`
- added `cursor/rules/linux.mdc`
- added `cursor/rules/openxr.mdc`
- added `cursor/rules/python.mdc`
- added `cursor/rules/rendering.mdc`
- added `cursor/rules/rust.mdc`
- added `cursor/rules/sql.mdc`
- added `cursor/rules/typescript.mdc`
- added `cursor/rules/unity.mdc`
- added `cursor/rules/universal.mdc`
- added `cursor/rules/web.mdc`
- added `cursor/rules/webrtc.mdc`
- added `scripts/build-gemini-extension.js`
- added `scripts/build-plugin-hooks.js`
- changed `README.md`

### Skills
- changed `skills/capture/SKILL.md`
- changed `skills/project-instructions/project-instructions.mjs`
- changed `skills/rules/SKILL.md`

## 2026-10-26 — Added /cycle, an unattended dev loop from audit to PR, the visual organ for design captures and checks, and design-proposal pages; a citation check in the agent-output hook, a refuting verifier in pr-review, and new rules for contract enforcement, invocation control, C++ naming and over-delivery.

_37 added, 37 changed, 1 removed._

### Agents
- changed `agents/security-reviewer.md`

### Architectural rules
- added `architectural-rules/config-authoring/contract-enforcement.md`
- added `architectural-rules/config-authoring/invocation-control.md`
- added `architectural-rules/cpp/naming.md`
- added `architectural-rules/universal/over-delivery-tells.md`
- changed `architectural-rules/config-authoring/thresholds.md`
- changed `architectural-rules/csharp/naming.md`
- changed `architectural-rules/universal/naming.md`
- changed `architectural-rules/universal/skill-auto-fire.md`
- changed `architectural-rules/universal/test-quality.md`

### CLAUDE.md imports
- changed `claude-md/memory-capture.md`

### Commands
- added `commands/cycle.md`
- added `commands/visual.md`
- changed `commands/humanize.md`
- changed `commands/improve-prompt.md`
- changed `commands/new-hook.md`
- changed `commands/new-mcp.md`
- changed `commands/visualise-codemap.md`

### Cross-tool instructions
- changed `.github/instructions/config-authoring.instructions.md`
- changed `.github/instructions/cpp.instructions.md`
- changed `.github/instructions/csharp.instructions.md`
- changed `.github/instructions/universal.instructions.md`

### Docs
- added `docs/cycle-contract.md`
- changed `docs/reference.md`
- changed `docs/skills-catalog.md`

### Hooks
- added `hooks/lib/cite-check.js`
- added `hooks/tests/agent-output-cite-check.test.js`
- changed `hooks/agent-output-contract-validator.js`

### MCP servers
- changed `mcps/project-memory/test/score.test.ts`

### Other
- added `scripts/update-config.ps1`
- changed `.githooks/post-checkout`
- changed `.githooks/post-merge`
- changed `.githooks/post-rewrite`
- removed `.githooks/commit-msg`

### Skills
- added `skills/cycle/SKILL.md`
- added `skills/cycle/config-defaults.md`
- added `skills/cycle/contract-defaults.md`
- added `skills/cycle/cycle-contract.md`
- added `skills/cycle/cycle-loop.mjs`
- added `skills/cycle/cycle-state.mjs`
- added `skills/cycle/projects-template.md`
- added `skills/cycle/status-page.html`
- added `skills/cycle/test/cycle-loop.test.mjs`
- added `skills/cycle/test/cycle-state.test.mjs`
- added `skills/cycle/test/fixtures/draw-tree.mjs`
- added `skills/cycle/test/fixtures/setup-missing-engine.md`
- added `skills/cycle/test/fixtures/stub-claude.mjs`
- added `skills/cycle/test/fixtures/stub-gh.mjs`
- added `skills/cycle/test/fixtures/stub-tamper.mjs`
- added `skills/design-proposal/SKILL.md`
- added `skills/design-proposal/assets/annotation-layer.css`
- added `skills/design-proposal/assets/annotation-layer.js`
- added `skills/design-proposal/assets/page-shell.html`
- added `skills/design-proposal/references/page-recipe.md`
- added `skills/visual/SKILL.md`
- added `skills/visual/contract-defaults.json`
- added `skills/visual/package-lock.json`
- added `skills/visual/package.json`
- added `skills/visual/test/fixtures/draw.mjs`
- added `skills/visual/test/visual.test.mjs`
- added `skills/visual/visual.mjs`
- changed `skills/deliver/SKILL.md`
- changed `skills/execute/SKILL.md`
- changed `skills/humanize/SKILL.md`
- changed `skills/improve-prompt/SKILL.md`
- changed `skills/memory-audit/SKILL.md`
- changed `skills/new-hook/SKILL.md`
- changed `skills/new-mcp/SKILL.md`
- changed `skills/pr-review/SKILL.md`
- changed `skills/project-instructions/project-instructions.mjs`
- changed `skills/retrospect-core/SKILL.md`
- changed `skills/review/SKILL.md`
- changed `skills/update-codemap/treesitter.mjs`
- changed `skills/visualise-codemap/SKILL.md`
- changed `skills/visualise-codemap/visualise-codemap.mjs`

## 2026-07-30 — Advisor-style delegation hardened into a standing brief contract (five fields, pointers not pastes, bounded repair with session-safe retries), the always-on floor fitted back under its budget with landmine-first eviction, a four-class prohibition doctrine with the corpus audited to it and skill descriptions cut to triggers-only, a context-cost instrument so disclosure claims cite numbers, an authoritative session-liveness check, two new universal rules (deterministic resource release, escape hatches as exceptions), and a cross-tool projection drift check in verify.

_7 added, 81 changed, 1 removed._

### Architectural rules
- added `architectural-rules/config-authoring/disclosure-claims.md`
- added `architectural-rules/config-authoring/prohibitions-and-guidance-forms.md`
- added `architectural-rules/universal/escape-hatches.md`
- added `architectural-rules/universal/resource-release.md`
- changed `architectural-rules/README.md`
- changed `architectural-rules/cpp/error-paths.md`
- changed `architectural-rules/cpp/headers.md`
- changed `architectural-rules/cpp/modern-cpp-raii.md`
- changed `architectural-rules/cpp/ownership.md`
- changed `architectural-rules/csharp/naming.md`
- changed `architectural-rules/rust/dependability.md`
- changed `architectural-rules/rust/documentation.md`
- changed `architectural-rules/rust/error-handling.md`
- changed `architectural-rules/rust/flexibility.md`
- changed `architectural-rules/rust/future-proofing.md`
- changed `architectural-rules/rust/interoperability.md`
- changed `architectural-rules/rust/macros.md`
- changed `architectural-rules/rust/naming.md`
- changed `architectural-rules/rust/predictability.md`
- changed `architectural-rules/rust/type-safety.md`
- changed `architectural-rules/unity/component-design.md`
- changed `architectural-rules/unity/input-actions-on-pointer.md`
- changed `architectural-rules/unity/meta-files.md`
- changed `architectural-rules/unity/namespaces-and-imports.md`
- changed `architectural-rules/unity/serialization-and-inspector.md`
- changed `architectural-rules/unity/ugui-skill-usage.md`
- changed `architectural-rules/unity/ui-code.md`
- changed `architectural-rules/unity/uitoolkit-uss-limits.md`
- changed `architectural-rules/universal/canonical-commands.md`
- changed `architectural-rules/universal/change-discipline.md`
- changed `architectural-rules/universal/code-standards.md`
- changed `architectural-rules/universal/config-is-truth.md`
- changed `architectural-rules/universal/deep-modules.md`
- changed `architectural-rules/universal/docs-and-comments.md`
- changed `architectural-rules/universal/focused-execution.md`
- changed `architectural-rules/universal/git-workflow.md`
- changed `architectural-rules/universal/git.md`
- changed `architectural-rules/universal/layering.md`
- changed `architectural-rules/universal/naming.md`
- changed `architectural-rules/universal/prose-authenticity.md`
- changed `architectural-rules/universal/skill-auto-fire.md`
- changed `architectural-rules/universal/solid-and-responsibilities.md`
- changed `architectural-rules/universal/test-quality.md`
- changed `architectural-rules/web/async.md`
- changed `architectural-rules/web/layering.md`
- changed `architectural-rules/web/state.md`

### Bootstrap
- changed `bootstrap/bootstrap.js`
- changed `bootstrap/lib/enablement.js`
- changed `bootstrap/lib/verify.js`

### CLAUDE.md imports
- changed `claude-md/_imports.md`

### Commands
- changed `commands/wrap.md`

### Cross-tool instructions
- changed `.github/instructions/config-authoring.instructions.md`
- changed `.github/instructions/universal.instructions.md`
- changed `.github/instructions/web.instructions.md`

### Hooks
- changed `hooks/agent-output-contract-validator.js`
- changed `hooks/lib/glob-files.js`
- changed `hooks/lib/resolve-rules.js`
- changed `hooks/rule-prime.js`

### Other
- added `scripts/context-cost.example.json`
- added `scripts/context-cost.js`
- changed `scripts/lint-rules.js`
- removed `CHANGELOG.md`

### Skills
- added `skills/humanize/references/ai-vocabulary.v2.md`
- changed `skills/checkpoint/SKILL.md`
- changed `skills/close-out/SKILL.md`
- changed `skills/coordinate/SKILL.md`
- changed `skills/dispatch/SKILL.md`
- changed `skills/draft-plan/SKILL.md`
- changed `skills/execute/SKILL.md`
- changed `skills/extract-conventions/SKILL.md`
- changed `skills/humanize/SKILL.md`
- changed `skills/humanize/references/email.md`
- changed `skills/humanize/references/project-internal.md`
- changed `skills/humanize/references/tech-doc.md`
- changed `skills/improve-prompt/SKILL.md`
- changed `skills/new-hook/SKILL.md`
- changed `skills/new-hook/recipes/rule-prime/template.js`
- changed `skills/new-mcp/SKILL.md`
- changed `skills/orchestrate/SKILL.md`
- changed `skills/pr-review/SKILL.md`
- changed `skills/pr-triage/SKILL.md`
- changed `skills/project-instructions/project-instructions.mjs`
- changed `skills/recap/SKILL.md`
- changed `skills/update-codemap/codemap.mjs`
- changed `skills/update-codemap/test/fixtures.mjs`
- changed `skills/update-codemap/treesitter.mjs`
- changed `skills/wrap/SKILL.md`
- changed `skills/wrap/backlog-sweep.mjs`
- changed `skills/write-tests/SKILL.md`
