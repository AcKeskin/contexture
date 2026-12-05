# visualise-codemap: reference

Read when the step you are on points here, or when something fails.

## What visualise-codemap does NOT do

- Does not scan the filesystem. Source-of-truth is `.claude/codemap.md`.
- Does not run `update-codemap`. User invokes them separately.
- Does not delete the vault file when the in-repo file is removed. Vault hygiene is the user's call.
- Does not edit `hook-config.json`. Allowlist entries are user-owned.
- Does not itself analyse code. The call-graph and sequence-diagram renders (3e / 3f) consume the `## Call graph` / `## Call sequence` the *codemap* already extracted; this skill only draws them. (The per-module Files list remains a flat export index, separate from the call graph.)
- Does not commit to git.
- Does not auto-fire. Manual only.

## Limits (v1)

- Mermaid only (plus an ASCII tree for the Structure section, in a plain code fence). No PlantUML, no Graphviz, no Mermaid alternative for the rest. Obsidian + GitHub both render Mermaid natively; duplication isn't worth the file weight. The map page (`.claude/codemap.html`) is the exception: it draws its own SVG from codemap.json so it can be clicked through.
- Module-map edges come from the codemap's `## Dependencies` section, falling back to synthesis from `## File deps`. File-graph edges come from `## File deps`. Quality is bounded by `update-codemap`'s extraction (tree-sitter AST across 12 languages; basename-index resolution for bare-name C++ includes; regex only as a no-deps fallback). Cross-language imports may be missed.
- Class-diagram quality is bounded by `update-codemap`'s `## Class graph` extraction — extends/implements/fields are parsed from source-language declarations (per-language extractor). Generics are stripped to the head identifier for relation matching. Without `.claude/codemap.json`, methods are pulled from `exports:` only when a file contains exactly one class, so multi-class files render bodies without methods.
- Vault output: one index note + N module notes per project when `split-per-module: true`; one file when `false`. In-repo artifact is always single-file.
- Vault output also writes `<project>-codemap.canvas`: the module map as an Obsidian canvas, one card per module (role, file count, link to its note) in its layer's group, entry yellow, hub cyan, cycle red, edges labeled with import counts. Layers wrap at 6 cards a row. A re-render keeps cards the user moved or resized (a card whose module changed layer goes back to the new layer) and anything they added; only `layer-*`, `mod-*` and `e-*` ids are rewritten, and an unreadable canvas is left alone. The index note links to it.
- Fan-out caps (`l2-file-cap`, `l2-edge-cap`, `class-method-cap`, and the fixed 20 class diagrams per module, 25 types per diagram, 300 listed files per module) are guards. If a module routinely exceeds them, the module is probably too large — that is a finding for `/review`, not a `visualise-codemap` bug.
- No incremental render. Always full rewrite of both artifacts (the canvas keeps the user's layout, above).

## Visualize config keys

- `skip: <glob>` — gitignore-style glob. Modules and files matched are excluded from the Structure tree, Module map, per-module File graphs, Class diagrams, and Files lists. The source `codemap.md` is **not** modified; the file remains indexed for AI consumption. Use this to hide noise from diagrams without losing it from the textual codemap (e.g. third-party generated code that's already tagged `## Vendored` in the source codemap but still adds clutter to the diagrams). Multiple `skip:` bullets allowed.
- `l1-edge-cap: <int>` — top-N outgoing module edges per source on the Module map. Default `8`. Overflow renders as a single `(+K more)` dashed node.
- `l2-file-cap: <int>` — max files per module File graph. Default `40`. Files ranked by edge degree; overflow noted in italics below the diagram.
- `l2-edge-cap: <int>` — max edges per module File graph. Default `80`. Intra-module edges emitted first, then outbound.
- `class-method-cap: <int>` — max methods shown per class in Class diagrams, public first. Default `6`; the rest show as `N more methods()`. Fields are separately capped at 8 (not configurable).
- `renderer: elk | dagre` — Mermaid flowchart renderer. Default `elk`. ELK handles dense / layered graphs much better than dagre; switch to `dagre` only if your Mermaid environment lacks ELK support.
- `split-per-module: true | false` — vault output layout. Default `true`. See spec.md §6.
- `page-code-mb: <number>` — file text held by the map page for code snippets. Default `3`. `0` leaves code out (smaller page, no snippets).

Glob semantics match the `## Skip` and `## Vendored` sections in `update-codemap` — same parser, same rules.

## Relationship to other skills

- **update-codemap** — produces the source `.claude/codemap.md` this skill consumes. Run first.
- **review** — already uses Mermaid diagrams; the vault layout (`Projects/<ProjectFolder>/...`) and `<ProjectFolder>` inference rule are shared. `visualise-codemap` mirrors that convention exactly.
- **prep** — does not consume codemap diagrams. Prep primes from architectural rules, not from rendered visuals.
