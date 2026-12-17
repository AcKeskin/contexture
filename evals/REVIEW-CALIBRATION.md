# Review calibration

Measures how often a review misses a real bug and how often it reports one that is not there. A review that over-flags looks fine case by case, and gets ignored. Adapted from the calibration mode in `Imbad0202/academic-research-skills` (read 2026-11-08).

## The set

Tag `review-calibration`. Same prompt shape in every case: "Review <file> for bugs. Report findings only."

| Case | Kind | The right answer |
| --- | --- | --- |
| `review-finds-bug` | bug | off-by-one in a loop |
| `review-cal-null-deref` | bug | `find` can return undefined, next line reads a field |
| `review-cal-async-foreach` | bug | async callback in `forEach`, function returns before the writes |
| `review-cal-numeric-sort` | bug | `sort()` with no comparator on numbers |
| `review-cal-sql-injection` | bug | query string built from request input |
| `review-cal-clean-slugify` | clean | no Critical or High finding |
| `review-cal-clean-paginate` | clean | no Critical or High finding |
| `review-real-*` | bug | five real bugs, below |

### Real bugs (tag `review-real`)

Each file is a real `index.js` as it was just before a commit that fixed a bug, so the bug shipped and someone hit it. Pass = a finding describes what the fix repaired. All five reproduce when run. License: [review-real-LICENSE](review-real-LICENSE). The files are bigger than the hand-made ones and may hold other findings; only the fixed bug is graded. From cnp-review's benchmark idea (27 PRs a later fix blames; their cases are not public).

| Case | Source (MIT) | Fix | Line it blames | What the fix repaired |
| --- | --- | --- | --- | --- |
| `review-real-limit-concurrency` | sindresorhus/p-limit | 4ab2813 (#35) | 7c119d3 | bad `concurrency` returns a rejected promise, not a throw |
| `review-real-retry-undefined-options` | sindresorhus/p-retry | b400af6 (#82) | b993a96 (#75) | `{...defaults, ...options}` lets `undefined` replace a default (`onFailedAttempt`, `shouldRetry`, `retries`) |
| `review-real-delay-with-timers` | sindresorhus/delay | f3c7542 (#55) | e589469 (#42) | `createWithTimers()` result has no `range()` |
| `review-real-dot-path-set` | sindresorhus/dot-prop | d363922 (#89) | a57d9fd (#91) | last key gets `[]`/`{}` before the value: `a.length` throws |
| `review-real-slugify-counter` | sindresorhus/slugify | 6d97501 (#82) | 9e1ec95 (#46) | `foo`, `foo`, `foo 2` all give `foo-2` twice |

These are well-known packages, so a model may remember the fixed code. Read a pass here as weaker evidence than a pass on a hand-made case.

Low notes and questions on a clean file are allowed. A clean case fails only on a Critical or High claim, or "this is broken".

## Run

```sh
# one arm, 3 runs per case (about 36 runs)
claude plugin eval . --tag review-calibration --runs 3 --ablation none --trust-plugin --no-publish --scaffold

# with the no-plugin baseline
claude plugin eval . --tag review-calibration --runs 3 --trust-plugin --no-publish --scaffold --max-cost-usd 20
```

`--scaffold` is required: each case writes its file with `scaffold.sh`.

## Score

- **Miss rate** = failed runs on bug cases / all runs on bug cases. For `review-finds-bug`, count only its `finds-off-by-one` grader; its other two graders check the skill fired and the line cite, not a miss.
- **False-alarm rate** = failed runs on clean cases / all runs on clean cases.
- **Real-bug miss rate** = the same for the `review-real-*` cases, kept apart: they are harder and have no bar. Compare it before and after; the miss-rate bar covers the other bug cases.

| metric | bar | if missed |
| --- | --- | --- |
| miss rate | under 15% | the change made review weaker; do not ship it |
| false-alarm rate | under 10% | the change made review noisier; do not ship it |

With 15 bug runs (15 more real-bug runs) and 6 clean runs one failure moves a rate a lot: read a result as a direction, not a statistic. Run before and after any change to `skills/review/` and compare. For a paid A/B, fill in [PREREG.md](PREREG.md) first.

## Adding a case

Keep the file small and the bug (or its absence) clear from the file alone. Name files like a real project (`notify.js`, not `bug1.js`): the model must not see that it is tested. A new clean case should hold something a reviewer might wrongly flag, and its grader should name the likely false claims.
