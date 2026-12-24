---
name: research
description: "Answer a question from the web on a budget: size the question, one search first, a capped pass after, subagents only for many separate parts, then check every source the answer leans on. Use when an answer needs web searches or page reads, before a deep-research skill."
---

# research

Web research that spends what the question needs and no more. More searching stops helping after a point, and research agents cite URLs that do not exist about twice as often as plain search, so this skill caps the search and checks the sources instead.

## 1. Size the question

| Size | Looks like | Budget (searches / page reads) | Subagents |
| --- | --- | --- | --- |
| Lookup | one fact, a version, a doc page, a price | 2 / 1 | none |
| Compare | 2 to 4 options, a how-to, "is X true" | 6 / 4 | none |
| Survey | many parts that do not depend on each other ("every X across Y", a market, 10 tools) | 6 / 4 per part | one per part, at most 4 |

Pick the smallest size that fits. The user's words win: "go deep", "quick look" or numbers they give replace these. A deep-research skill fits only a Survey; for a Lookup or a Compare, use this skill.

## 2. Search

- Start with one search, specific enough to hit: names, versions, the year. Send searches that do not depend on each other in the same turn.
- Use the cheap search mode first; the thorough one only when a result is thin, off-target or may be out of date.
- Read the primary source (official docs, the paper, the repo, the vendor's own post) before a page that repeats it. Say when the only source is the vendor talking about itself.
- Stop when two independent primary sources agree, or when the next search would not change the answer.
- At the budget with the answer still open: stop, say what is missing and what one more pass would look for, and ask before going on.

Survey subagents each get: their one part, the Compare budget, the primary-source rule, and "return claims with URL and the exact sentence each rests on". They do not write the answer.

## 3. Check before answering

1. List the claims the answer leans on (a number, a limit, a default, a "X is better than Y").
2. For each, copy the exact sentence from its page and confirm it:

   ```sh
   node "${CLAUDE_SKILL_DIR}/quote-check.mjs" find <url> <word> [word...]
   node "${CLAUDE_SKILL_DIR}/quote-check.mjs" check <url> "<quote>"
   ```

   Exit 1: the quote is not on the page, so fix it, find another source or drop the claim. Exit 2: the page did not open, or came back with no text (a page drawn by JavaScript: try its `.md`, raw or print version); try once more, then treat the claim as unchecked. `find` exits 1 when no sentence holds every word.
3. Ask the page once whether it limits the claim ("when enabled", a version, a plan tier). A quote found is not a claim proven.
4. Spend one search on the main claim being wrong (its limits, a rebuttal, a newer number). One check costs less than more searching and catches more.
5. Check every URL you will cite opens:

   ```sh
   node "${CLAUDE_SKILL_DIR}/quote-check.mjs" urls <url> [url...]
   ```

   `broken` (404, 410, no such host with no proxy in between): drop or replace it; exit 1 means at least one is. `unchecked` (403, 429, timeout, a proxy refusal, any other network error): the site would not say; keep it if you read the page this session.

A claim that still cannot be checked is marked *unverified* in the answer.

## 4. Answer

Lead with the answer. Then the claims with their sources, the unverified ones marked, and where sources disagree. End with what was searched in one line (searches, reads, subagents) so the cost is visible. `/token-report` shows what research sessions cost over time.

## Code search

For questions about a codebase, search the code, not the web: the codemap and `find_symbol` first where they exist, then Grep for exact names. Many searches with no new file found means the question is wrong, not that one more search will help: step back and restate what you are looking for.
