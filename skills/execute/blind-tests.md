# execute: blind spec tests

Read at step 4a when the run has `--blind-tests`. Off by default.

Tests written by the agent that wrote the code check what it meant to build, so they share its mistakes. A blind test is written from the spec alone, by an agent that has not seen the change. Example: `ttl || 60` and `ttl ?? 60` both pass "a missing ttl gives 60", but only a test written from the criterion "an explicit 0 stays 0" tells them apart. From chen9965/shift (Arena "blind spec-test author").

Skip, and say why in one line, when the spec has no command-shaped or artifact-shaped criteria, or the project has no test runner.

## Brief

Dispatch one fresh `general-purpose` agent (never `fork`: it would carry this session). Give it only:

- the spec's intent paragraph and its `done_criteria` list, word for word;
- the public interface the criteria name: module paths and signatures as the plan or spec gives them, no bodies;
- the test framework, the test folder, and one existing test file as the house example;
- the changed files by path, as files it must not open.

Ask it for one test file, `<name>.blind.test.<ext>` (or the runner's pattern) in the test folder, one test per criterion it can check, named after the criterion. A criterion it cannot test from the spec alone gets a one-line note, not a guess. It reports the files it read.

Not in the brief: the diff, the plan's step notes, earlier test output, this session's view of the code. The "must not open" list is an instruction, not a sandbox: if its report shows it opened a changed file, drop the tests and say so in the 4a table.

## Run

Run the file with the project's test command through `check-run.mjs -- <cmd>`. Add one row to the 4a table:

```
| B | Blind tests (<file>) | ✓ N pass / ✗ M fail | <failing test names, output> |
```

A failing blind test is a question, not a verdict: the code is wrong, the criterion is unclear, or the test misread it. Show the test and its output, and offer:

1. code is wrong: abort completion, fix, re-run `/execute --from N`
2. criterion is unclear: note it for the spec (`/spec <slug>` later); drop the test
3. test misread the criterion: drop the test, with the reason in the summary

Never edit a blind test to make it pass. A partial-met override names each dropped or failing blind test.

## After

The blind test file is not committed by execute. In 4b, ask once: keep it in the repo (it becomes a normal test), or delete it.
