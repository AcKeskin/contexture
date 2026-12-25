# draft-plan: reference

## Spec pinning

A plan's `spec:` frontmatter pins the exact spec version it was drafted against. If the spec evolves to a higher version after the plan is written, the plan does NOT silently update — it stays pinned. This is deliberate: a plan reflects decisions made against a specific spec snapshot. To rebuild the plan against a newer spec, run `/draft-plan <slug>` again, which produces a new plan version pinned to the new spec version.

## Comments on a draft plan

`/draft-plan <slug> --comments "<text>"` changes the slug's `draft` plan in the same `v<N>.md`. No new version: nobody has approved this one yet. A plain message with comments on a draft, in the thread that wrote it, is the same thing.

1. The current version must be `status: draft`. Else stop: *"Plan <slug> v<N> is `<status>`, not a draft. Run /draft-plan <slug> for a new version."*
2. Apply the comments as [feedback-page.md](feedback-page.md), *Apply*, says. The answer to a question also goes in Notes, under `Answers`.
3. Check each changed step against step 8 again: files, verification, criteria.
4. Show the changes and ask *accept / edit / reject* before writing. With `--no-ask`, write at once.
5. Keep `version`, `status: draft`, `created` and `base`. Update the INDEX row. Touch no code.

## What /draft-plan does not do

- Does not implement anything.
- Does not run `/execute`.
- Does not modify spec files.
- Does not silently overwrite an existing plan version. Every write creates a new `v<N>.md`; the one exception is comments on a draft plan.
- Does not write the plan without confirmation. The review gate (step 9) presents the drafted plan and waits for *accept* before anything lands on disk — no silent write, no draft scratch file. With `--no-ask` it writes a `status: draft` plan instead, which `/execute` refuses until it is approved.

See also: [`docs/plan-execute-workflow.md`](../../docs/plan-execute-workflow.md).
