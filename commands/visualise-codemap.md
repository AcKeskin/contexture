---
description: Render Mermaid diagrams (L1 module map, L2 file graphs, L3 export index) from .claude/codemap.md to .claude/codemap.diagrams.md and the Obsidian vault
disable-model-invocation: true
---

Run the `visualise-codemap` skill on the current project. Reads `.claude/codemap.md` (must exist — run `/update-codemap` first if not), emits a three-tier Mermaid view, writes one copy in-repo and one to the Obsidian vault under `Projects/<ProjectFolder>/Codemap/`.

`/visualise-codemap --doc` writes the architecture page instead: system overview, layers, one section per part with curated class diagrams and captions (`.claude/codemap.architecture.html`). Claude drafts it from `codemap.json`, reads the code and writes it.

Does not rescan the filesystem. Manual trigger only.

See `~/.claude/skills/visualise-codemap/SKILL.md` for the full procedure, tier layout, and vault path inference.
