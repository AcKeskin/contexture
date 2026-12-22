---
name: UI craft floor
description: Checks every built UI must pass on the rendered result - contrast, spacing rhythm, type, states, state meaning, browser surfaces, copy.
type: user
kind: architectural-rule
scope: [ui-craft]
relevance: when-domain-ui-craft
---

Check these on the rendered result, in one look, not as intentions.

- <!-- id: ui-floor-coherence --> Read the feeling words from the direction, then point at each visible element and ask whether it serves them. List what does not, and fix or remove it before the checks below. Remove extras first (badges, icons, helper lines, dividers nobody needs); less on screen fixes more than restyling.
- <!-- id: ui-floor-contrast --> Text contrast at least 4.5:1, large text and UI parts 3:1, checked in every theme the UI ships (light, dark and high contrast). Secondary text on a colored surface is a tint of that surface, never plain gray.
- <!-- id: ui-floor-hierarchy --> One element per view is the most important, and it looks it (size, weight or position). Equal boxes of equal weight hide the number the user came for.
- <!-- id: ui-floor-spacing --> Tight inside a group, wider between groups, more space above a heading than below it. One spacing scale, not one value everywhere.
- <!-- id: ui-floor-alignment --> Everything sits on one grid: left edges of text, inputs and cards line up, and items that belong together sit closer than items that do not.
- <!-- id: ui-floor-sizes --> Text and click targets have a floor. Body text at least 13px in a desktop app and 16px on a web page; nothing under 11px (badges and captions too). Click targets at least 24x24px, or 24px clear around a smaller one; 28px is the comfortable desktop size, 44px for touch. About 12px between bordered controls, 24px around borderless ones. `align.mjs --url` flags what falls under.
- <!-- id: ui-floor-type --> Body measure 65-75ch, line height 1.4-1.6 for body, clear size steps (at least 1.25x between heading levels; secondary text at the same level may differ by color alone), no tracking tighter than -0.03em, no wide tracking on body text.
- <!-- id: ui-floor-states --> Every view handles: empty, loading, error, long or missing values, and the narrowest width it supports (a desktop app: its minimum window size). Empty states say what is missing and give one next action.
- <!-- id: ui-floor-settings --> The UI holds up under the user's system settings: high contrast (`prefers-contrast: more`; on Windows `forced-colors: active`, where custom backgrounds vanish, so a state needs a border, icon or word), reduced transparency, and 200% zoom (the same as half the window width) with no text cut off or overlapping. When the UI ships a high-contrast theme, every color token has a value in it.
- <!-- id: ui-floor-elevation --> In a dark theme, depth comes from lightness: what sits on top (menu, popover, dialog, a card that needs the user) uses a lighter surface than what is under it, each layer up a step lighter, not a shadow alone.
- <!-- id: ui-floor-state-meaning --> Color states by meaning: red only for errors and danger, amber for needs-attention, neutral for normal off or idle. A stopped service the user stopped is not an error. Never color as the only signal: pair it with a word or icon.
- <!-- id: ui-floor-copy --> Labels and status text are true for the current state and use the product's words. Two status lines on one screen never disagree ("idle" next to "streaming"), and no text repeats the word beside it. Buttons name their action; errors sit next to the problem, name it and the fix, and never blame or say "Oops". One capitalization style per element type (e.g. sentence case for buttons and headings), recorded in DESIGN.md. A flow uses the same step words throughout (Continue, then Done). To send the user to a setting, link to it; never describe where it is.
- <!-- id: ui-floor-browser-surfaces --> Focus rings, text selection, scrollbars and form controls are styled from the palette, not left at browser defaults. Number columns use tabular figures.
- <!-- id: ui-floor-concentric --> Nested rounded corners are concentric: the inner radius is the outer radius minus the padding between them.
- <!-- id: ui-floor-de-emphasis --> Fade text with a muted color token, never with `opacity`: opacity also fades borders and icons with it and makes contrast unpredictable. Opacity is fine for a disabled control and for motion.
- <!-- id: ui-floor-outline-meaning --> `outline` only marks focus or state (focused, selected, drop target, field error), never decoration.
- <!-- id: ui-floor-accent-swap --> When the user or the OS picks the accent color, check the UI with a second accent: nothing hardcodes the first one, and status hues (red, amber, green, blue) still only carry meaning.
- <!-- id: ui-floor-motion --> Motion only where it explains a change. Ease-out, `transform` and `opacity` only, `prefers-reduced-motion` respected. No identical entrance on every section. Timings and patterns are in `motion.md`.

**Why:** these are the failures that make UI read as unfinished, and none of them is a taste call. Sources: pbakaus/impeccable (craft floor, detector rules), vercel-labs/web-interface-guidelines, ibelick/ui-skills (baseline-ui), Figma "UI design principles" (proximity, alignment), WCAG 2.2, Apple Human Interface Guidelines (accessibility, dark mode, writing; read 2026-12-01), eythaann/Seelen-UI documentation/design-system.md (concentric corners, opacity, outline, accent; AGPL-3.0, idea only, read 2026-12-06).
