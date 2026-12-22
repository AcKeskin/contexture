---
name: UI motion
description: When and how UI moves - how often it is seen, easing and timing, where motion starts, continuity, buttons that show their work, skeletons, hold to confirm, reduced motion.
type: user
kind: architectural-rule
scope: [ui-craft]
relevance: when-domain-ui-craft
---

Motion has to explain a change: where something came from, where it went, what state it is in now. If it does none of these, leave it out.

- <!-- id: ui-motion-frequency --> How often something is seen decides how much it moves. Actions done many times a day (keyboard shortcuts, the command palette, list navigation) get no animation or only a color change. Menus, dialogs, drawers and toasts get a short one. Rare moments, such as a first run or a finished upload, may move more.
- <!-- id: ui-motion-timing --> Use ease-out for anything that appears or leaves, ease-in-out for things moving across the screen, and linear only for steady progress. Never use ease-in, because it delays the moment the user is watching. A press takes 100-160ms, tooltips 125-200ms, menus 150-250ms, and dialogs and drawers up to 400ms. Closing is faster than opening.
- <!-- id: ui-motion-origin --> Menus, popovers and tooltips grow out of the control that opened them. Set `transform-origin` to the trigger's side, for example with Radix `--radix-popover-content-transform-origin` or Base UI `--transform-origin`. Start at scale 0.95-0.97 with opacity 0, never at `scale(0)`. Centered dialogs stay centered.
- <!-- id: ui-motion-continuity --> When a selection or an item moves (the active-tab highlight, a segmented control, a reordered row), slide that one element to its new place instead of hiding it in one spot and showing it in another. Use FLIP, View Transitions or the library's shared-layout API. Never animate `width`, `left` or `top` to do this.
- <!-- id: ui-motion-button-progress --> A button that starts work shows the work inside itself. It keeps its width, swaps the label for a spinner or a progress fill, and ignores a second press. Then it shows done or failed in the same place before returning to normal. Set `aria-busy`, and announce the result in a live region.
- <!-- id: ui-motion-skeleton --> A skeleton has the same shape and size as the content it stands for, so nothing jumps when the content arrives. The content fades in over the skeleton with opacity only. Don't show a skeleton for loads under about 300ms: wait that long before showing it, so a fast load doesn't flash.
- <!-- id: ui-motion-hold --> Hold to confirm is an option only for an action that cannot be undone and is used often enough that a dialog gets in the way. The label says "Hold to delete". The fill grows slowly and linearly while the user holds and snaps back quickly on release. Holding Enter or Space works the same way. Screen reader users get a normal confirm.
- <!-- id: ui-motion-interruptible --> Motion never blocks input. Users can click, type or reverse an action mid-animation. Animate things that toggle often with transitions, which change course when interrupted, not with keyframes, which start over.
- <!-- id: ui-motion-reduced --> With `prefers-reduced-motion: reduce`, drop movement (translate, scale, parallax, slides) and keep short opacity or color fades that still explain the change. Spinners and progress keep running. Motion is never the only sign that something changed. Hover motion goes behind `@media (hover: hover) and (pointer: fine)`, because touch screens fire a hover on tap. The visual skill's `slop.mjs` flags animations in a project that has no reduced-motion rule anywhere.

**Why:** models add motion as decoration (fade-up on every section, bouncy toggles) and skip the motion that explains things. Sources: Apple Human Interface Guidelines, Motion (purposeful, brief, cancellable, optional; read 2026-12-19); Emil Kowalski, review-animations STANDARDS.md (frequency table, timing, origin-aware popovers, interruptibility, `scale(0)`); a 2026 "high craft transitions" list (pill glide, button to progress, skeleton handoff, hold to confirm, origin-aware menu).
