# Match (`/visual match`)

Rebuild what the user points at in their own code, then prove it with a score. Done is when `match` exits 0, not when it looks right to you.

1. **Scope.** State the reference, the destination file or route, the stack, and the level. `structure` (0.80 of pixels): "like this, with our brand". `faithful` (0.90, default): "clone this". `exact` (0.97): "pixel-perfect". Ask only when two readings lead to different work.
2. **Reference.** An image as given. A URL: screenshot it at the viewport you will ship with the project's capture tool (Playwright when nothing else). Save it under `.claude/visual/match/<name>/reference.png`.
3. **Build** with the project's own stack and tokens: tokens, layout, type, paint, then media. Take sizes and colors from the reference, not from memory of similar sites.
4. **Score.** Capture the build at the reference's size, then `node <skill-dir>/visual.mjs match <reference.png> <capture.png> --out .claude/visual/match/<name>/round-<N> --level <level>`. It passes when the whole frame and the reference's content both clear the bar (`layout`, any color, for structure; `content` for the others), so an empty page of the right background fails. Open `diff.png`, fix the top hotspot (or the top 2-3 if they share a cause), recapture, score again.
5. **Stop** at a pass or after 5 rounds. Report the score per round. After 5, list each area that still differs with the reason (licensed font, missing asset, motion).

Never game the score: no screenshot of the reference embedded in the build, no iframe of it, no editing files under `.claude/visual/match/`, no lowering the level. Use the user's own assets and copy; say which reference assets you reused. Pixels only: motion is not scored here (try `NiazMorshed2007/reanimate`), so say so when the reference moves.
