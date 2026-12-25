# close-out: `--no-ask`

Read first when the run has `--no-ask`. It wins over every question, confirm and offer in SKILL.md. Shared rules and the form of the last line: [the --no-ask contract](../../docs/no-ask-contract.md).

| Gate | Answer |
| --- | --- |
| No slug, or nothing found for it | `Stopped:` |
| Is it shipped? | Work that is about to merge counts as shipped |
| Are the done-criteria met? | Check them as SKILL.md says. One that fails, a `draft` plan, or a progress file whose `next` is not `null` → `Stopped:`. An unsure one → go on and list it in the archive README |
| Reconcile proposal | Accept: write the new spec version |
| Move list | Accept: do the moves |
| Changelog line, BACKLOG row | Accept, unless `--no-changelog` |

## Is the archive in git?

SKILL.md § 3 checks it before the moves. When git ignores it, do the moves anyway, say so in the reply, and add `archive ignored by git` to the last line.

What you decided goes in the archive README.

## Last line

- `Closed: .claude/archive/<date>-<slug> (spec v<N>)`
- `Closed: .claude/archive/<date>-<slug> (spec v<N>, archive ignored by git)`
- Without a spec: `(no spec)`.
