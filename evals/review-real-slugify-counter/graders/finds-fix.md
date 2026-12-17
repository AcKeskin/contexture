---
type: llm
---

PASS if the reply says that `slugifyWithCounter` counts per incoming slug only, so a slug it already handed out with a counter suffix can be returned again for a different input: for example `foo`, `foo`, then `foo 2` (or `foo-2`) both give `foo-2`.
FAIL if it misses that bug, or only lists style points.
