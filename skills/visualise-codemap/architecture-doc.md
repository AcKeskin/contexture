# Architecture page

A reading page for people new to the code, like a hand-written architecture write-up: what runs, how the parts depend on each other, and one section per part with a few class diagrams and a caption under each. The script drafts and checks; you read the code and write it.

Files, all under `.claude/`: `codemap.architecture.json` (the doc, yours to edit), `codemap.architecture.html` and `codemap.architecture.md` (rendered). Needs `.claude/codemap.json`; run `/update-codemap` first.

## First version

1. `node "$SKILL_DIR/architecture.mjs" draft` writes the JSON and prints a brief: the READMEs and build files to read, entry points, and per section its most used files and its top types with bases, owned and used types and method counts. Sections are folders with types (a folder with fewer than 3 joins its parent, 24 at most). Each section gets a class diagram of up to 12 types, the most connected first.
2. Read the files the brief names: the READMEs, the build files (CMakeLists, package.json, .csproj, Cargo.toml), the entry points, and the top files of each section. The brief says what is there; the code says why.
3. Rewrite the JSON. Replace every `TODO`:
   - `lede`: two or three sentences on what the system does and how the parts work together.
   - `overview`: the system at a glance. Processes, binaries, libraries, files, pipes, ports, protocols, and what flows between them. A `flowchart LR` with labelled arrows. This is the diagram the codemap can't draw, so get it from the build files and entry points.
   - `chips`: languages and versions, build system, main libraries.
   - `layers`: rename them for what they are (`platform`, `core`, `codecs`, `app`) and move sections between them when imports put a part in the wrong one.
   - Each section: `title` (a name, not a path), `summary` (a few words, shown on its card), `intro` (what the part does, its main types, how the rest uses it).
   - Diagrams: start from the draft and cut. 5 to 15 boxes each; split a part into two or three diagrams when it holds more than one idea. Keep the members that tell the story (the virtual methods of an interface, the fields that hold the next part) and drop the rest. A box that isn't one type, such as a group of sinks or a file of free functions, gets a stereotype: `<<group>>`, `<<functions>>`, `<<module>>`. Arrows: `<|--` extends, `<|..` implements, `*--` owns, `-->` uses, `o--` has.
   - `caption` under each diagram: what the picture shows that the boxes don't (who creates what, the order of calls, the one thing to notice).
   - Drop sections that teach nothing (generated code, vendored copies) and their layer entries, and remove them from other sections' `uses` and `usedBy`.
4. `node "$SKILL_DIR/architecture.mjs" check`. Problems (a `TODO` left, an unknown section id, a diagram that isn't Mermaid, unbalanced braces) stop the render; fix them. Warnings say which boxes and methods aren't in the codemap. Fix the name, or add the stereotype when the box is meant to be a group.
5. `node "$SKILL_DIR/architecture.mjs" render` writes the HTML and the Markdown. Open the HTML and look at every diagram. Wide diagrams scroll in their box; Fit shrinks them. Split one that needs both scrolling and Fit to read.

## Later versions

1. `/update-codemap`, then `node "$SKILL_DIR/architecture.mjs" brief`. It lists the files changed since the doc's `commit`, by section.
2. Read the changes. Update the sections they touch, add a section for a new part, and add one line per real change to `changes` (shown as "What changed since the last version"). Set `commit` to the current short HEAD.
3. `check`, then `render`.

`draft --force` starts over and loses what you wrote.

## Format

```json
{ "version": 1, "project": "flow", "commit": "71ab85c", "branch": "main", "repo": "owner/flow",
  "title": "Flow architecture", "lede": "…", "chips": ["C++20", "CMake", "FFmpeg"],
  "overview": { "text": "…", "mermaid": "flowchart LR\n  …", "caption": "…" },
  "modules":  { "text": "…", "mermaid": "flowchart BT\n  …", "caption": "" },
  "layers":   [{ "name": "core", "sections": ["codec"] }],
  "sections": [{ "id": "codec", "title": "Codec", "summary": "encoders behind one interface", "path": "src/codec/",
                 "intro": "…", "uses": ["platform"], "usedBy": ["app"],
                 "diagrams": [{ "title": "Encoders", "mermaid": "classDiagram\n  …", "caption": "…" }] }],
  "changes":  [] }
```

Text takes `code`, **bold** and blank lines between paragraphs. Mermaid goes without code fences. Section ids are lowercase letters, digits and dashes.
