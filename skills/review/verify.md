# review: verify prompt

What §4 step 3 sends each verifier, after the target, `file:line`, the one-line claim, the expected failure and the refs:

*"Try to refute this from the source. Look for a guard, a caller or a type that makes it impossible. Return `verdict: confirmed | plausible | rejected`, the `file:line` evidence, one sentence of reason. Confirm only if you can say what breaks, for whom, and how this change causes it; a real defect you cannot tie to a harm is `plausible`. Reject it if the trigger it names cannot happen."*

A Critical or High with no harm statement (what breaks, for whom, how) is not a blocker. From garrytan/gstack #5669 (read 2026-12-20).
