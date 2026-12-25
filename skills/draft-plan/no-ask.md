# draft-plan: `--no-ask`

Read first when the run has `--no-ask`. It wins over every question, confirm and offer in SKILL.md. Shared rules and the form of the last line: [the --no-ask contract](../../docs/no-ask-contract.md).

**Write the plan at once, with `status: draft`.** Skip the review gate (step 9) and go from the drafted steps to step 10. The user approves the file elsewhere; until `/execute --approved` nobody has.

| Gate | Answer |
| --- | --- |
| Triviality check | Confirmed: plan anyway |
| Use-case check | Accepted as they stand. Drafted for a plan without a spec: mark them *(assumed)*, no interview |
| Smaller options | Pick none. Keep each `Smaller option` line in its step for the user to see |
| A step that serves no criterion | Drop it. If other steps need it, keep it and say why in Notes |
| A use case no step serves | Add the step |
| Autonomy question; human view, page, blueprint and changelog offers | Skip |
| Cold read (`--cold`) | Apply the `fix` rows; list `escalate` rows in Notes |
| Several active slugs and none given, stale INDEX, provisional done-criteria, a `blocks: plan` question, a path you cannot resolve | `Stopped:` |

**Notes** gets one more line, `Decided without asking: <list, or "nothing">`.

## Versions

- A new plan is still `v<N+1>.md`, with `supersedes:` as usual.
- An **active** older version stays active and untouched: the new one is only a draft. `/execute --approved` makes the switch.
- An older **draft** is marked `superseded` now; nobody approved it.
- The INDEX row shows the new version with status `draft`.

Comments on the draft change the same file: [reference.md](reference.md), *Comments on a draft plan*.

## Last line

`Saved: .claude/plans/<slug>/v<N>.md`, also after comments.
