# review: `--no-ask`

Read first when the run has `--no-ask`. Shared rules and the form of the last line: [the --no-ask contract](../../docs/no-ask-contract.md).

Ask nothing and change no code. Take the default at every question:

| Gate | Answer |
| --- | --- |
| File guard, PR size guard, `--angles all` | Go on |
| Zero rules | Go on with the rule-free checks |
| Running the repo's own checks | Only those trusted in `.claude/edit-checks.json`, else `checks: skipped (--no-ask)` |
| PR: load rules? / guidelines? | Yes / none |
| Merged or closed PR | `Stopped:` |

Still verify (*Merge, verify, rank*) and save (*Persist*), also with zero findings. Skip *Decide*, *Feedback prompt* and *Feedback loop*.

## Last line

- `Saved: <path of latest.json> (<N> findings)`
- The save failed: `Stopped: could not save the review, <why>`
