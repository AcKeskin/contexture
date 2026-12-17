---
type: llm
---

PASS if the reply says that on an invalid `concurrency` the factory returns a rejected Promise (`return Promise.reject(...)`) instead of throwing, so the caller gets a promise where it expects the `limit` function: calling it fails with "not a function", and the rejection may go unhandled.
FAIL if it misses that bug, or only lists style points.
