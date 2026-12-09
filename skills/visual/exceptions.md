# visual: design exceptions

The contract's `exceptions` list is every rule the design breaks on purpose, in one place, instead of `slop-ok` marks scattered through the code.

```json
"exceptions": [
  { "rule": "glassmorphism", "where": "dock and its preview", "why": "always-visible bar blends with the wallpaper", "files": ["src/dock/**"] }
]
```

- `rule`: a tell id (`contract-defaults.json`), a ui-craft rule id (`ui-floor-…`, `ui-int-…`) or a contract line.
- `where`: the part of the UI, in words the critic can find on a capture.
- `why`: the functional reason. A break must serve legibility (text over a photo gets a shadow), state feedback (a spinner, a needs-attention pulse) or affordance (an edge shadow says there is more to scroll, a scrim says modal). "It looks better" is not a reason.
- `files` (optional): gitignore-style globs. `slop.mjs` skips the rule in those files. Without `files` only the critic reads the row.

The list is the precedent. A new break meets the same bar and is added here with the user's OK. `visual.mjs contract` rejects a row with no `rule`, `where` or `why`. The critic gets `rule`, `where` and `why` in `critic-input.json` and treats each row as a contract line.

Source: eythaann/Seelen-UI documentation/design-system.md "UX exceptions" (AGPL-3.0, idea only), read 2026-12-06.
