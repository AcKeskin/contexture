---
name: Reading images
description: How to look at a screenshot, render, diagram or game view so small details survive - size, crop before claims, describe first, measure counts and positions, read the source.
type: user
kind: architectural-rule
scope: [vision]
relevance: when-domain-vision
---

Claude shrinks every image before it sees it: Claude 4.7 and later to at most 2576px on the long edge and 4784 tokens (28x28px each), older models to 1568px and 1568 tokens. What a shrunk image loses first is what UI checks need: small text, 1px lines, a 2px offset.

- <!-- id: vision-size --> Send images at a size that is not shrunk: a 1x capture, not 2x, of the part that matters. Split a tall page into parts that each fit, instead of one long shot. The visual skill's `look.mjs size <png>` says what the model will see, and `look.mjs tile` splits.
- <!-- id: vision-order --> Put the image before the question. With several images, label each one ("Image 1: before", "Image 2: after") and say which is which.
- <!-- id: vision-describe-first --> Before judging, write what is on the image: the regions, the text you can read, what each control shows. Then judge against that list. A verdict written first gets "confirmed" by whatever you look at next.
- <!-- id: vision-crop-before-claim --> Crop and enlarge a region before any claim about small text, thin lines, icons, overlap or a few pixels of offset: `look.mjs crop <png> x,y,w,h`. Crop first, decide after; a crop taken to back a verdict already made proves nothing. To point at a place, draw a grid (`look.mjs grid`) or numbered marks on the elements (`look.mjs marks`) and name the cell or the number.
- <!-- id: vision-measure --> Never judge counts, alignment, sizes, contrast or "do these touch" by eye; models get these wrong on shapes people never miss. Measure them: computed styles, element boxes (the visual skill's `align.mjs`), a pixel diff, the engine's own bounds. The image is for layout, hierarchy and what looks wrong; numbers come from a script.
- <!-- id: vision-source-beside-render --> When the picture has a source (Mermaid, SVG, chart data, a scene or UI hierarchy, the DOM), read the source beside it. Values and labels come from the source; the image checks only how it came out.
- <!-- id: vision-say-unseen --> Say what you could not see: text too small even after a crop, a part cut off, a state not captured. Never fill it in from what the code should do.

**Why:** models read layout and meaning well and small exact things badly, and a shrunk image hides the small things. Sources: Claude vision and vision-coordinates docs (resize tiers, image before text, label images; read 2026-12-23); "Vision language models are blind" (best model 74% on line and circle tasks people get 100%); DeepEyes, Zoom-Refine and ZoomBench (zoom helps fine detail) and "Learning to Focus and Precise Cropping" (models decide before they crop); Mark-Grid scaffold (5.5% to 72% on ScreenSpot-v2, authors' numbers) and Set-of-Mark; VDGD (describe first cuts hallucination).
