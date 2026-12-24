# Looking closely (`look.mjs`)

`look.mjs` next to [SKILL.md](SKILL.md) prepares images so small details survive Claude's resize (see the vision rule). Every command prints JSON; it exits 2 on a bad argument. The first image command runs `npm ci` here for pngjs.

- `size <png> [--tier standard|high]`: the size each model tier sees, and how much it is shrunk. `standard` (1568px, 1568 tokens) is safe on every model; `high` is Claude 4.7 and later (2576px, 4784 tokens).
- `crop <png> x,y,w,h --out <png> [--scale 2]`: copy a region and enlarge it with sharp edges. The scale drops (down to 1) when the enlarged crop would be shrunk; `scale` in the output says what was used.
- `tile <png> --out <dir> [--tier] [--overlap 48]`: split a tall or wide capture into parts that are not shrunk; each part's `x,y` maps positions back.
- `grid <png> --out <png> [--cols 8] [--rows N]`: grid lines with cell names (A1 top-left, letters are columns), so a finding can name a cell.
- `marks <png> <boxes.json> --out <png> [--scale 1] [--list <json>] [--max 60] [--min 12]`: numbered boxes on the elements from `align.mjs` boxes (CSS pixels, so pass the capture's device scale). Skips boxes under `--min` px, off the frame, or covering most of it; the list maps each number to its selector.
