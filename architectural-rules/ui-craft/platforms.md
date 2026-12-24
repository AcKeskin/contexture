---
name: Platform and context lenses
description: Fit the UI to where and how it is used, from the audience's region and habits, mobile grips, desktop keys and density, XR comfort.
type: user
kind: architectural-rule
scope: [ui-craft]
relevance: when-domain-ui-craft
---

- <!-- id: ui-platform-context --> Know who reads the screen and where before choosing density, language and imagery: region, language, reading direction, how dense the screens they already use are. Infer it from the project (locale files, README, the market it names); ask when it isn't there. Western whitespace and an English-first layout are a default, not a neutral choice: a market used to dense screens may want more on one screen, a right-to-left language mirrors the layout, and longer translations need room.
- <!-- id: ui-platform-mobile --> Mobile: people hold phones one-handed, cradled or with two hands and change grip often, so no layout depends on one thumb zone. Keep the main action reachable at the bottom of tall screens, targets 44pt (iOS) or 48dp (Android) with space between them, and nothing that needs hover. Test the narrowest width, the keyboard open, and large system text.
- <!-- id: ui-platform-desktop --> Desktop: follow the OS's shortcuts and menus (Ctrl or Cmd, Esc, Tab order, right-click where people expect it) and keep focus visible. Offer the density a tool used all day needs, not a phone layout stretched wide. A web or Electron app still behaves like a native one: platform date formats, text selection, window resize.
- <!-- id: ui-platform-xr --> XR (visionOS, Meta Horizon): text at least 14px with 18px or more for reading, heavier weights over light ones, 4.5:1 contrast; text stays flat, never extruded or floating at its own depth. Use depth only where it clarifies (what is in front, what can be moved), keep panels at a comfortable distance and in front of the user, and let people work with hands resting rather than raised. Motion keeps a still frame of reference; nothing moves the world under the user. Let people change text size.

**Why:** a screen that looks right in the design tool can fail in the hand, at a desk or in a headset. Grip data from Steven Hoober (about 1,300 people: 49% one-handed, 36% cradled, 15% two hands; UXmatters 2013) and the later view that grips shift (Smashing Magazine, 2020). Desktop from Jeff Avery, "On web applications" (Waterloo) and the Electron debate (Gruber, Tao of Mac, mjtsai 2025). XR from Apple HIG (designing for visionOS, spatial layout, immersive experiences; WWDC23 "Principles of spatial design") and Meta Horizon design docs (typography, comfort, color, accessibility). Read 2026-12-23.
