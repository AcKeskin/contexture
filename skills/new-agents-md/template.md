# new-agents-md: AGENTS.md template

   ```
   - Projection depth (resolved per spec): **always-tier + detected-language + detected-domain**,
     all into the **global** draft. Only project-tier rules go into the project draft.
   - **Language detection** = file-extension scan of the repo, mapped to the language-tier folders
     that exist under `architectural-rules/` (e.g. `.cs` → `csharp/`, `.rs` → `rust/`, `.ts`/`.tsx`
     → `typescript/`, `.py` → `python/`, `.cpp`/`.h` → `cpp/`, `.sh` → `bash/`, `.sql` → `sql/`).
     This mapping is **non-exhaustive** — read the current set of language folders from
     `architectural-rules/` rather than treating this list as complete. Inline the language tiers
     for languages actually present.
   - **Domain detection** is a weaker signal than file extensions. Do **not** guess silently:
     gather candidate domains (from top-level directory names, module keywords) and **confirm them
     with the user in Pass 2** before inlining. Default to inlining none until confirmed.
3. **Landmines.** Read the `warning/` and `feedback/` memory entries. These become the **"Never X"
   critical-rules block at the top of the file** (lead-with-prohibitions). Entries scoped to this
   project go in the project file; user-scope entries go in the global file. Each projects as the
   rule + its one-line "why" — the why is what lets a stateless reader generalise.
4. **Canonical commands.** If `architectural-rules/universal/canonical-commands.md` exists,
   project its verb→command pins into the Dev-commands section as a *seed* the
   Pass-2 command interview confirms. If absent, the command section starts empty and Pass 2 asks
   cold.
5. **Domain glossary.** If a project-tier glossary (`<repo>/.claude/rules/glossary.md`)
   exists, project its ubiquitous-language terms into the **`## Domain Language`** section —
   term → one-line definition, so a non-Claude agent shares the project's vocabulary. Drop the
   per-term code-symbol map (the generic reader wants the meaning, not the Claude-internal link).
   Absent → omit the section entirely.

Compose the draft in the required order (see Compose). The draft is a starting point, not a
finished file — Pass 2 fills the gaps.

### Pass 2 — Interview (fill only what the corpus can't know)

Soft-rejection forcing functions, matching the `new-agent` rhythm (re-show the example, re-ask
once; after two soft rejections accept whatever the user gives — forcing function, not gatekeeper).
Four gap categories:

1. **Exact dev commands.** The corpus names verbs; the repo names commands.

   ```

## Global AGENTS.md

Assemble the global `AGENTS.md` in this order:

```markdown
# AGENTS.md

## Never do this
<user-scope warning/feedback landmines, each: rule — symptom/why>

## Conventions
<global CLAUDE.md + always-tier + detected-language (+ confirmed-domain) rules, as imperative prose>

## Working discipline
<fixed cross-tool behavioral patterns — see below. Project verbatim.>
```

The **Working discipline** section is a fixed block — it projects durable, vendor-neutral
prompting patterns into a form a generic agent can act on. Insert verbatim:

```markdown
- Run one tool/command at a time and read its actual result before the next. Do not chain
  actions on an assumed outcome — a wrong assumption compounds across chained steps faster
  than it surfaces.
- Attempt-vs-ask by ambiguity depth: if the request has one dominant reading, make a good-faith
  attempt and state the assumption you made; if there are two or more reasonable readings, or
  you'd be inventing requirements, ask before acting.
- Separate gathering information from changing things. For non-trivial work, plan first and get
  the plan confirmed before mutating files.
- Comments and docs state the non-obvious why, in one sentence — if a comment restates the code,
  delete it. Commit messages are the same: signal only, no restating the diff.
```

This is the only fixed-content section. Everything else in the file is corpus-projected or
interviewed; this block is constant because the patterns are tool-agnostic by construction.
