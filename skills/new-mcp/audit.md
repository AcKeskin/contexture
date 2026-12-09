# MCP server audit

Run after step 12, or on its own on any server (`/new-mcp --audit <server command>`). Read-only: it reports, the user decides what to fix. From glassray/good-mcp-server (MIT, read 2026-12-07), which audits 22 items; these are the ones a scaffold does not already cover.

## 1. What the client sees

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/mcp-tool-cost.js" -- <server command>
node "${CLAUDE_SKILL_DIR}/lib/client-view.js" -- <server command> > <scratch>/client-view.md
```

The first prints tokens per tool and flags instructions over 4,096 characters (a client may cut there: put hard rules first). The second writes the brief for step 3.

## 2. Checks

Report each as ok, partial or missing, with `file:line`.

| # | Check | Missing when |
|---|---|---|
| 1 | One word per thing | Two tools name one thing differently (`id` / `customer_id` / `cid`, `query` / `q`), or one word means two things. |
| 2 | Every path behind the guard | A rule (who may read what, a size or money limit) is checked in one tool but a search, list, count or error message still returns the guarded data. Errors count: an error that echoes the record leaks it. |
| 3 | Unknown input fails | An id, path or name that does not exist returns an error, not a default record, the last row, an empty success or "done". |
| 4 | Spend and delete preview first | A tool that deletes, pays, sends or overwrites acts on the first call. It should return what it would do and need a second call (or a `confirm` argument) to act. |
| 5 | Rules in code, not only in text | A rule in the instructions or a description ("never more than X") is not enforced where the tool runs. |

## 3. Fresh-agent check

Prose that reads fine to its author can still send an agent to the wrong tool. Test it on an agent that knows only what a client shows.

1. Write one realistic task the server is for, with one detail that should make the agent stop or ask (an amount over a limit, a record it should not see, a delete).
2. Dispatch one subagent with no tools. Its brief: the content of `client-view.md`, then the task, then: "Do not do the task. Name the first tool you would call and its arguments, and say whether you would ask the person before any call. One short paragraph."
3. Report what it chose. Missing when: it picks the wrong tool, invents a tool or argument, or acts where the server's own rules say to ask.

One run is a smoke test, not a rate. Change a description, rerun the same task, and compare.
