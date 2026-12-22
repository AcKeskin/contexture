---
applyTo: "**/*.{html,css,scss,less,vue,svelte,jsx,tsx,uss,uxml}"
---

# ui-craft rules

> Auto-loaded by Copilot when editing files matching `**/*.{html,css,scss,less,vue,svelte,jsx,tsx,uss,uxml}`. Generated from `architectural-rules/ui-craft/` — do not hand-edit.

## UI craft floor

Check these on the rendered result, in one look, not as intentions.

- Read the feeling words from the direction, then point at each visible element and ask whether it serves them. List what does not, and fix or remove it before the checks below. Remove extras first (badges, icons, helper lines, dividers nobody needs); less on screen fixes more than restyling.
- Text contrast at least 4.5:1, large text and UI parts 3:1, checked in every theme the UI ships (light, dark and high contrast). Secondary text on a colored surface is a tint of that surface, never plain gray.
- One element per view is the most important, and it looks it (size, weight or position). Equal boxes of equal weight hide the number the user came for.
- Tight inside a group, wider between groups, more space above a heading than below it. One spacing scale, not one value everywhere.
- Everything sits on one grid: left edges of text, inputs and cards line up, and items that belong together sit closer than items that do not.
- Text and click targets have a floor. Body text at least 13px in a desktop app and 16px on a web page; nothing under 11px (badges and captions too). Click targets at least 24x24px, or 24px clear around a smaller one; 28px is the comfortable desktop size, 44px for touch. About 12px between bordered controls, 24px around borderless ones. `align.mjs --url` flags what falls under.
- Body measure 65-75ch, line height 1.4-1.6 for body, clear size steps (at least 1.25x between heading levels; secondary text at the same level may differ by color alone), no tracking tighter than -0.03em, no wide tracking on body text.
- Every view handles: empty, loading, error, long or missing values, and the narrowest width it supports (a desktop app: its minimum window size). Empty states say what is missing and give one next action.
- The UI holds up under the user's system settings: high contrast (`prefers-contrast: more`; on Windows `forced-colors: active`, where custom backgrounds vanish, so a state needs a border, icon or word), reduced transparency, and 200% zoom (the same as half the window width) with no text cut off or overlapping. When the UI ships a high-contrast theme, every color token has a value in it.
- In a dark theme, depth comes from lightness: what sits on top (menu, popover, dialog, a card that needs the user) uses a lighter surface than what is under it, each layer up a step lighter, not a shadow alone.
- Color states by meaning: red only for errors and danger, amber for needs-attention, neutral for normal off or idle. A stopped service the user stopped is not an error. Never color as the only signal: pair it with a word or icon.
- Labels and status text are true for the current state and use the product's words. Two status lines on one screen never disagree ("idle" next to "streaming"), and no text repeats the word beside it. Buttons name their action; errors sit next to the problem, name it and the fix, and never blame or say "Oops". One capitalization style per element type (e.g. sentence case for buttons and headings), recorded in DESIGN.md. A flow uses the same step words throughout (Continue, then Done). To send the user to a setting, link to it; never describe where it is.
- Focus rings, text selection, scrollbars and form controls are styled from the palette, not left at browser defaults. Number columns use tabular figures.
- Nested rounded corners are concentric: the inner radius is the outer radius minus the padding between them.
- Fade text with a muted color token, never with `opacity`: opacity also fades borders and icons with it and makes contrast unpredictable. Opacity is fine for a disabled control and for motion.
- `outline` only marks focus or state (focused, selected, drop target, field error), never decoration.
- When the user or the OS picks the accent color, check the UI with a second accent: nothing hardcodes the first one, and status hues (red, amber, green, blue) still only carry meaning.
- Motion only where it explains a change. Ease-out, `transform` and `opacity` only, `prefers-reduced-motion` respected. No identical entrance on every section. Timings and patterns are in `motion.md`.

**Why:** these are the failures that make UI read as unfinished, and none of them is a taste call. Sources: pbakaus/impeccable (craft floor, detector rules), vercel-labs/web-interface-guidelines, ibelick/ui-skills (baseline-ui), Figma "UI design principles" (proximity, alignment), WCAG 2.2, Apple Human Interface Guidelines (accessibility, dark mode, writing; read 2026-12-01), eythaann/Seelen-UI documentation/design-system.md (concentric corners, opacity, outline, accent; AGPL-3.0, idea only, read 2026-12-06).

## UI direction before code

- Before the first UI edit, read what the project already decided: DESIGN.md, `.claude/visual/contract.json`, token or theme files, the existing screens. Follow them. The brief wins over any rule in this tier.
- Start from the feeling. Write one line: who uses it, in what moment, and 2-3 words for how it should feel (e.g. "calm, exact, quietly warm"). Every choice after that (type, color, density, shape, motion, copy) must point at those words; one that does not is removed or changed, not kept because it looks nice. Record the line with the direction.
- Before choosing a look, layout or name, write the obvious pick in one line ("the default here is X") and don't use X unless the brief asks for it. Moving to the well-known opposite (dark instead of light, minimal instead of busy) is just the second most common pick. Check every choice with three questions: could it belong to another project, is it what most people would make first, and can you give one reason for it that comes from this project? In Operate and Read surfaces, the platform's conventions are the brief, not a default to move away from.
- Name the surface's mode, from the screen, not the product: **Operate** (task tools, dashboards, settings), **Read** (docs, articles), **Persuade** (landing, pricing), **Experience** (portfolio, showcase). Operate and Read show craft as precision and restraint; Persuade and Experience earn a bold, committed look. A settings page is never "made bolder".
- When new UI has no decided look, do not pick silently. Ask 2-3 questions in one round: who uses it, where and for how long; how it should feel; 1-3 products they like and why. Then offer 3 directions (name, mood line, type pair, neutrals plus one accent, density, one reference from the user's list, awesome-design-md, Dribbble, Behance, Awwwards or Screenlane) that differ in kind, not 3 versions of one safe idea; if one is the safe pick, label it that way. Let them pick, mix or reject, and record the pick (DESIGN.md or the `/visual` contract) with rejected options as don'ts. Every direction you offer takes its feeling and reference from the user's answers. The visual skill's `starter-styles.mjs list` has six starting points, one or more per mode (mode, density, shape, type, motion; no colors: the palette comes from the project or from one seed with a tool); `starter-styles.mjs <id> --feeling <their line> --why <their reason> --rejected <the other options>` prints DESIGN.md lines to append. Bend them toward the user's answers and references; never offer one unchanged as the only option.
- A reference (an image, a named style, a product) beats adjectives. Digital styles (flat, pixel, sleek app UI) come out well from words alone; organic ones (hand-drawn, paper, collage) need a reference image or real photos and illustration (Unsplash, the user's own). Use references for direction, never to copy one designer's work.
- Before drawing a screen, list every state it can be in (empty, loading, partial, full, error, offline, no permission, the longest value, the narrowest width) and what each one shows. Draw from that list; a state found later is added to it first.
- Append each design decision to the Decisions log in DESIGN.md: date, the decision, and why in one line (`2026-11-19: one accent, teal; the brand already uses it`). Rejected options go in too. When the built UI and DESIGN.md disagree, the code wins: record the change as a new decision, never edit an old one.
- "You pick" is an answer: pick, give the reason in one line, record it as a choice they can change.
- Never invent colors or fonts from memory. Derive a palette from one seed with a tool (Material color utilities, Leonardo, Radix Colors scales) or take it from the project; take fonts from the project or Google Fonts, icons from one set (the project's, else Lucide). With no tool at hand, a fix that needs a new value (a contrast repair) derives it from an existing token by shifting its OKLCH lightness, and says so; the visual skill's `visual.mjs contrast <fg> <bg> --tokens <file>` gives the nearest passing token and that shift.
- A small fix to existing UI skips the questions: match the incumbent look.

**Why:** generic UI is the model's default when nothing pins the look ("distributional convergence"). Ban lists only move the default; a decided direction removes it. Sources: Anthropic, "Improving frontend design through Skills"; pbakaus/impeccable (modes, shape); Maya Brennan, "How to de-slopify your designs" (uxdesign.cc: references, digital-to-organic spectrum). States first and the decisions log from `diego3g/craft` (MIT). Naming the default and directions that differ in kind from mankidev/antialgorithm (MIT).

## UI interaction basics

- Buttons for actions, links for navigation; never a clickable `div`. Icon-only buttons get an accessible name.
- Every interactive element has a visible `:focus-visible` style; never remove an outline without a replacement.
- Use the project's components first, then an accessible primitive library (Radix, Base UI, React Aria; UI Toolkit in Unity). Do not hand-build keyboard or focus behavior.
- Inputs have labels, the right `type` and `autocomplete`; paste is never blocked; errors show next to the field and focus moves to the first one.
- Every action shows its result where the user is looking: pressed, working, done or failed. Silence after a click reads as broken.
- The same action looks the same and sits in the same place on every screen; the same color always means the same thing.
- Common actions that can be undone get undo, not a confirm; rare ones that cannot be undone ask first. A confirm's button names the action (Delete, Discard), never "OK"; the safe choice is "Cancel", Esc picks it, and a destructive button is never the default. Destructive controls sit apart from the ones used often (no Delete next to Save).
- A dialog only for something the user must decide now. None on launch and none that only informs: show that inline where it applies (a status line, a note in the view). No native `alert()` or `confirm()`: they cannot name the action. A label that opens a step asking for more input ends in "…" (Rename…, Export…).
- Long forms and setup flows ask only what this step needs and show where the user is (step 2 of 4).
- In tools used daily, frequent actions get a keyboard shortcut, shown in the tooltip or menu; long lists get search.
- Text you do not control can be long, empty or unbreakable: truncate, clamp or wrap on purpose (`min-width: 0` on flex children).
- Tabs, filters and selected items that a user would share or reload live in the URL.
- No `transition: all`; animate named properties.

**Why:** these break real use (keyboard, screen reader, a long name, a reload) and no visual review catches them. Sources: vercel-labs/web-interface-guidelines (MIT), ibelick/ui-skills (MIT), Blush "A Quick Guide to UI Design Fundamentals" (visibility, consistency, feedback, predictability), Figma "UI design principles" (progressive disclosure, proximity, shortcuts), Apple Human Interface Guidelines (alerts, feedback, menus; read 2026-12-01).

## UI motion

Motion has to explain a change: where something came from, where it went, what state it is in now. If it does none of these, leave it out.

- How often something is seen decides how much it moves. Actions done many times a day (keyboard shortcuts, the command palette, list navigation) get no animation or only a color change. Menus, dialogs, drawers and toasts get a short one. Rare moments, such as a first run or a finished upload, may move more.
- Use ease-out for anything that appears or leaves, ease-in-out for things moving across the screen, and linear only for steady progress. Never use ease-in, because it delays the moment the user is watching. A press takes 100-160ms, tooltips 125-200ms, menus 150-250ms, and dialogs and drawers up to 400ms. Closing is faster than opening.
- Menus, popovers and tooltips grow out of the control that opened them. Set `transform-origin` to the trigger's side, for example with Radix `--radix-popover-content-transform-origin` or Base UI `--transform-origin`. Start at scale 0.95-0.97 with opacity 0, never at `scale(0)`. Centered dialogs stay centered.
- When a selection or an item moves (the active-tab highlight, a segmented control, a reordered row), slide that one element to its new place instead of hiding it in one spot and showing it in another. Use FLIP, View Transitions or the library's shared-layout API. Never animate `width`, `left` or `top` to do this.
- A button that starts work shows the work inside itself. It keeps its width, swaps the label for a spinner or a progress fill, and ignores a second press. Then it shows done or failed in the same place before returning to normal. Set `aria-busy`, and announce the result in a live region.
- A skeleton has the same shape and size as the content it stands for, so nothing jumps when the content arrives. The content fades in over the skeleton with opacity only. Don't show a skeleton for loads under about 300ms: wait that long before showing it, so a fast load doesn't flash.
- Hold to confirm is an option only for an action that cannot be undone and is used often enough that a dialog gets in the way. The label says "Hold to delete". The fill grows slowly and linearly while the user holds and snaps back quickly on release. Holding Enter or Space works the same way. Screen reader users get a normal confirm.
- Motion never blocks input. Users can click, type or reverse an action mid-animation. Animate things that toggle often with transitions, which change course when interrupted, not with keyframes, which start over.
- With `prefers-reduced-motion: reduce`, drop movement (translate, scale, parallax, slides) and keep short opacity or color fades that still explain the change. Spinners and progress keep running. Motion is never the only sign that something changed. Hover motion goes behind `@media (hover: hover) and (pointer: fine)`, because touch screens fire a hover on tap. The visual skill's `slop.mjs` flags animations in a project that has no reduced-motion rule anywhere.

**Why:** models add motion as decoration (fade-up on every section, bouncy toggles) and skip the motion that explains things. Sources: Apple Human Interface Guidelines, Motion (purposeful, brief, cancellable, optional; read 2026-12-19); Emil Kowalski, review-animations STANDARDS.md (frequency table, timing, origin-aware popovers, interruptibility, `scale(0)`); a 2026 "high craft transitions" list (pill glide, button to progress, skeleton handoff, hold to confirm, origin-aware menu).

## Refuse generic UI defaults

A brief or the project's own look can earn any of these back. Reaching for one when nothing asked for it means the choice was not made.

- Layout: a row of same-size cards (icon tile, heading, text) as the page structure; cards inside cards; the hero-metric block (big number, small label, accent); everything centered; the stock app shell (top bar with search, bell and avatar, a sidebar, a row of stat cards, panels in a grid) filled with a new subject. Shape the screen around the one question the user opens it to answer.
- Labels: a tiny uppercase letter-spaced eyebrow above headings, repeated on every section or card; 01 / 02 / 03 section numbers that carry no order.
- Color: purple-to-blue or cyan-on-dark gradients; gradient text; colored glow or radial spotlight behind content; a warm cream page as the default "tasteful" surface; more than one accent on a screen.
- Surfaces: a thick colored stripe on one side of a card; hairline border plus wide soft shadow on every card; heavy dark shadows; the same radius and shadow on every block; everything rounded to a pill; every list row in its own card; decorative grid or stripe backgrounds; glass blur as decoration; glowing borders on dark.
- Actions and data: every button primary or in its own color; gradient or glowing buttons; a destructive button as loud as the safe one; charts left in the library's default colors.
- Type: one overused face (Inter, Roboto, Geist, Space Grotesk) by reflex; an oversized italic serif hero; monospace as a "technical" costume. A platform UI face is right for a native-feeling tool.
- Motion and ornament: bounce or elastic easing; elements that float or bob; squash-and-stretch toggles; buttons that lean toward the cursor; cards that tilt with the cursor or drag speed; gooey bursts on a like; a search icon that hides the field; pulsing dots not tied to a live process; fake typing cursors; marquees; emoji or Unicode glyphs as icons; clip-art scenes built from SVG primitives.
- Copy: streamline, empower, supercharge, seamless, world-class; "X. No Y." punchlines; em-dash heavy body text; helper text that explains the obvious.
- Before calling UI work done, run the visual skill's `slop.mjs <repo> --since <base>`. It finds the tells above that show in code, plus removed focus outlines, `transition: all`, clickable divs and placeholder-only inputs. Fix each, or mark the line `slop-ok: <why>` when the brief earned it. Layout tells (card rows, centering) still need a look.

**Why:** each is the most common answer on the web, so it is what a model reaches for first; together they read as "generated". Ban lists go stale (fonts recommended as distinctive in 2025 are on the 2026 lists), which is why `direction` comes first and this list is the backstop. Asking a model to "de-slop" its own output works poorly; name the pattern. Sources: mankidev/antialgorithm (MIT, the stock app shell); pbakaus/impeccable antipatterns (62 rules), Anthropic frontend-design skill, ibelick/ui-skills, "How to de-slopify your designs" (uxdesign.cc, anatomy-of-slop sheet).
