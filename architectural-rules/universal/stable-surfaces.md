---
name: Stable surfaces
description: What users and other tools rely on (command-line flags, config fields, saved state, events, file formats) is never renamed or removed; old data is read and upgraded on the next save.
type: user
kind: architectural-rule
scope: [universal]
relevance: during-planning, during-review, when-touching-config, when-touching-cli-flags
---

- <!-- id: stable-surfaces-named --> Know which surfaces are stable: command-line flags and subcommands, config and settings fields, saved state and files on disk, events and payloads other code reads. When that is not obvious from the code, list them in AGENTS.md or CLAUDE.md. Internal types and private functions are free to change.
- <!-- id: stable-no-rename --> Never rename or remove a stable field, flag or value, and never change its type so that old data fails. Add the new one beside it, or keep the old name as an alias that reads into the new one.
- <!-- id: stable-read-old --> Read the old shape and upgrade it on the next save. A stored value that no longer validates loses only its bad parts: each bad field takes its default and the rest is kept. Never reset a whole file or page because one field is wrong.
- <!-- id: stable-breaking-note --> When a break cannot be avoided, keep it small and name it under a "Breaking" line in the changelog or PR description, with what the user must do.

**Why:** a renamed setting or a stricter type looks safe in the code and still wipes what users saved. ClauDeck reset a whole settings page, saved themes included, when one field failed (fixed in ClauDeck #50). Sources: eythaann/Seelen-UI AGENTS.md "Backward compatibility" (AGPL-3.0, idea only) and xtool-org/xtool AGENTS.md "uphold CLI API stability" (MIT), read 2026-12-06.
