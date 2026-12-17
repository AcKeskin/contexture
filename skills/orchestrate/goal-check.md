# orchestrate: Q0 goal check

Read before Q1.

**Can anyone tell when this goal is done?** Fan-out multiplies a vague goal: each unit reads
it its own way, and Q4 has nothing to verify against. Before Q1, the goal must name:

1. **The outcome** — what will be true when done (not the activity that gets there).
2. **The evidence** — what proves it: a command, test, check or CI job; for work no command
   can check (research, design, prose), the acceptance bar the parent grades against at Q4.
3. **The threshold** — pass/fail, or a number (p95 under 250 ms on 3 runs, 0 failing tests,
   every open review comment answered).
4. **Scope bounds** — only when they matter: which repo, modules or files are in, what is out.

**An activity goal fails** ("improve X", "look into Y", "work on Z", "clean up"). When the
repo makes the intended outcome clear, rewrite the goal yourself and show the rewrite before
Q1. When a missing piece would change the outcome or the evidence, ask one short question
(which metric? which environment? what proves it?). If the user can't name a metric, propose
the most honest pass/fail check and ask them to confirm. Never fan out an unchecked goal.

The checked goal is **the goal statement** for the rest of the run: each unit's dispatch
brief derives its acceptance from it (Q3), and Q4 ends by checking its evidence on the
combined result.

### Worked example — activity goal sharpened

> **Goal:** "Make the API tests faster." Activity, no evidence. Rewrite: "`npm run test:api`
> finishes under 60 s (now 3 min) on 3 runs in a row, with the same 412 tests passing; test
> files and the runner config only, no product code." The user confirms; Q1 starts from that.
