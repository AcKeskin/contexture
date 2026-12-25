# The `--no-ask` contract

One flag for `/spec`, `/draft-plan`, `/execute`, `/review` and `/close-out`. It means: a program started this run, nobody reads the chat, and the program decides what comes next from the last line. Each skill's own `no-ask.md` says what it does at each of its gates; this page holds what they share. Without the flag nothing here applies.

## Rules

1. **Type no question and no offer.** No "want me to…", no suggested next command, no offer to log, commit or start a fresh session. The one exception is `/spec`'s question cards, for what only the user can decide.
2. **Take the recommended answer** at every question: the one marked recommended, else the prompt's default (`y/N` means no). When the default is to stop, stop. The skill's `no-ask.md` wins where it names another answer.
3. **Write down what you took**, one line each (what would have been asked, what you chose), in the file the step writes. A step that writes no file puts the lines in the reply, above the last line.
4. **Skills called from inside the run follow the same flag**: their questions and offers too. The autonomy contract's `ask` field reads as `until-blocked` for this run.
5. **An approval is never yours to assume.** `--approved` comes from whoever started the run. Never add it, and never treat this flag as one.

## The last line

Every run ends with exactly one of these, as the very last line of the reply, after any report other instructions ask for:

| Line | Written by |
| --- | --- |
| `Saved: <path>` | `/spec`, `/draft-plan`, `/review` |
| `Done: <plan path> (<counts>)` | `/execute` |
| `Closed: <archive path> (<spec>)` | `/close-out` |
| `Stopped: <why>` | all five, when the run did not finish |

- **The path** starts at the top of the repo (`git rev-parse --show-toplevel`; in a worktree, the worktree's top), with forward slashes: `.claude/plans/cart/v1.md`. Outside git it starts at the project folder.
- **Plain text**: no backticks, quotes, bold or link around the line or the path.
- **Extra facts** go after the path in one pair of parentheses.
- **`Stopped:`** gives the reason in one line, and what is needed to go on when you know it.
- A run that ends without this line did not finish.
