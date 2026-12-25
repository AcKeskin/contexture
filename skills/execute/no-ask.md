# execute: `--no-ask`

Read first when the run has `--no-ask`. It wins over every question, confirm and offer in SKILL.md. Shared rules and the form of the last line: [the --no-ask contract](../../docs/no-ask-contract.md).

## Before the first step

- Every stop in *Load the plan* and *Edge cases* is a `Stopped:`, with the same reason. That includes a `superseded` or `abandoned` plan, and a draft without `--approved`.
- **Drift check finds changes** → `Stopped: files in the plan changed since <base>: <files>`. Add how to go on: `--from <next>` when the progress file shows a run that got partway, else `--from 1` to run the plan as it is.
- **Strategy**: sequential. `--strategy multi-agent` asks along the way, so run it sequentially and say so.
- Then start the progress file (below).

## During a step

| Gate | Answer |
| --- | --- |
| Delegate a `[delegate]` or `[research]` step? | No, run it here. `[mechanical]` routing works as usual |
| The step needs a file outside its Files | Touch it only if the step cannot work without it, and list it under *Also changed*. Anything more is `Stopped:` |
| User-attested check, or a new build you could not show ran | Record the step as `unsure`, say what a person must look at, go on. Never call it passed |
| A check fails | Fix the code and check again, at most twice. After the second failed fix: `Stopped:` |
| The check or the plan is wrong, not the code | `Stopped:` at once. Change neither |

Each fix needs a new cause, not the same edit again. The retries of a routed step count toward the two. Never skip a step. When you stop, leave the code as it is and say what state it is in.

## Progress file

`progress.mjs` writes `v<N>.progress.json` beside the plan, with the clock's time. A program reads it for "step 3 of 7", and a restart reads it for `--from`. Run it with the Bash tool, once per event:

```
node <skill dir>/progress.mjs <plan file> start [--from N]     # after the gates, before the first step
node <skill dir>/progress.mjs <plan file> done N               # step N's check passed
node <skill dir>/progress.mjs <plan file> unsure N             # a person must judge step N
node <skill dir>/progress.mjs <plan file> stopped N "<why>"    # before a Stopped: line at step N
```

Record step N **before** you start step N+1, never several at the end. If the script fails, say so once and go on. Never write the file by hand.

```json
{ "plan": "v1.md", "total": 3, "next": 2, "updatedAt": "<ISO time>",
  "steps": [{ "step": 1, "state": "done", "at": "<ISO time>" }] }
```

`next` is the step to run now or to go on from, and `null` after the last one.

## After the last step

- **Done-criteria**: show the table, don't wait. A failed criterion gets the same two fixes, then `Stopped: criterion <n> not met, <why>`. An `unsure` one stays unsure; nobody confirmed it.
- **Blind tests**: a failing one is fixed in the code within the same two tries, or listed as unsure. Never edit it. Keep the file and name it.
- List *Also changed* files, `unsure` items and what you decided.
- No offers, and don't start `/review`, `/close-out` or a changelog line.

## Last line

- `Done: .claude/plans/<slug>/v<N>.md (3 of 3 steps, 4 of 5 criteria met, 1 unsure)`. Leave the criteria out when the plan has none.
- `Stopped: step 2, <why>`
