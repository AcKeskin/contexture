# execute: reference

Not needed during a run. How execute relates to the other organs, and what to check when it misbehaves.

## Code gate

When the project has `.claude/code-gate.json`, run `node ../update-codemap/gate.mjs` after a command-shaped check passes. A new import cycle or a file over a limit fails the step like a failing test. Its fix goes in the code; adding an `accept` entry is weakening the check.

## New build check

When a check runs against something already built or running (a dev server, an installed plugin or mod, a desktop app, a deployed service, an open editor), first show that it runs this change: a version or build id it reports, a hash of the file it serves, or a reload or restart after the build. A check of an old build is not a pass. Report the step as `unverified: could not show the new build ran` and ask, as for a user-attested check. Learned when a mod was tested in a desktop app that bundled an older Claude Code. From Ilexpwh/istack `prove-it-live`.

## Draft plans

A plan with `status: draft` was written without anyone approving it (`/draft-plan --no-ask`). In a run with no slug, a draft row in the INDEX counts like an active one, and then stops here:

> Plan <slug> v<N> is a draft: nobody has approved it yet. Read <plan path>. To approve it and run it: /execute <target> --approved. To change it first: /draft-plan <slug> --comments "<text>".

`<target>` is what this run was given, slug or path, with every other flag of the run kept (`--from`, `--strategy`, `--no-ask`…), so the line can be run as it stands. With no argument, use the resolved slug.

With `--approved`, before the drift check:

1. Set `status: active` in the draft.
2. Mark any other active version of the slug `superseded`, with `superseded_by`.
3. Regenerate `.claude/plans/INDEX.md` from the frontmatter.

Then run it. The plan stays active when the run stops later. On an active plan the flag does nothing, and it never revives a `superseded` or `abandoned` one.

## Relationship to other organs

- **prep** — re-invoked on module boundary crossings; prep loads rules, execute honours them per-step.
- **discover** — not called directly; prep handles that. Mid-run memory lookups are the user's own `/discover` call.
- **review** — the post-completion prompt nudges `/review`; not an execute sub-step.
- **capture** — a step's surfaced lesson is the user's own `/capture` call; execute does not auto-capture. **The scratch tier is a carve-out, not an exception to this** (§3d.1): a scratch write is session-scoped, TTL'd and disposable, produces no durable artefact, and is deleted un-promoted at session end — so it is not a capture. Everything that becomes a *durable* memory still passes capture's accept/edit/reject gate, reached through the session-end reflection pass, never from inside this loop.
- **security hooks** — execute runs inside the hook-protected tool surface; no special-casing around hooks.
- **work-state** — reports a slug's chain position and owns the stale-pin check. Inside execute, the superseded-status warning (Edge cases) is the pin guard.
- **close-out** — the scope chain's terminus; execute offers `/close-out <slug>` on done-criteria-met (§4b). Invitation only; close-out never auto-fires.
- **update-changelog** — `/close-out` subsumes it whenever close-out runs; the bare ship line (§4b) is the fallback when the user declines close-out.

## Debug

- **"no recognisable steps"** — the plan file's heading shape is off. Check for `## Step 1: <goal>` exactly. Re-run `/draft-plan` if unsure.
- **Execute keeps re-prepping between every step** — boundary detection is over-triggering (files share a parent directory within 2 levels). Flag via `/capture`.
- **Subagent delegation asks on every step** — more than one step is tagged `[delegate]` or `[research]`. That's by design. If the user finds it noisy, they decline individually; don't auto-change the criteria silently. Note that `[mechanical]` tier routing does *not* ask — if you are being prompted per step, the steps are tagged for delegation, not routing.
- **Plan edited mid-run.** Abort (3e option 2), edit, re-run `/execute <slug> --from N`. No in-flight plan edits. Typo/verification fixes may edit the active version directly; shape changes go through `/draft-plan <slug>` for a new version.
- **Verification output too long** — cap the shown output at ~50 lines and summarise the rest. The user can request more.
- **User-attested verification loop** — if a user-attested step fails and the user picks "fix and retry," the skill must re-verify with the same user-attestation, not advance on author's word.

## What execute does not do

- Does not draft plans (plan's job).
- Does not load the architectural rules itself (prep does, via 3a).
- Does not run review or capture (separate user-invoked organs).
- Does not save state between invocations. If the user aborts mid-run, re-running `/execute --from N` is how to resume. No hidden progress file, except the one `--no-ask` writes for the program that started it ([no-ask.md](no-ask.md)); after compaction the compact-snapshot hook restores the last verified step from the ✓ lines.
- Does not trust subagent self-reports — every step still goes through local verification (3d).
- Does not auto-confirm done-criteria assessment (4a). The user is the final judge of whether the spec's intent was actually achieved. Per-step verification passing is necessary but not sufficient.
