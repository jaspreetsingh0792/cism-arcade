---
name: night-street-ui
description: "Use when polishing or restyling a screen of an existing web app so it feels lit and finished without a redesign: quiz and practice sessions, dashboards, cards, results. Ten lighting passes borrowed from 3D scene work (parts, texture, lit states, baked light, depth, sheen, cheap repetition, glow, motion, grade), applied one at a time with a look after each."
---

# Night-street UI

A plain screen becomes a finished one the way a grey-box 3D street becomes a rainy night scene: not by redesigning it, but by adding one named technique at a time and looking after each. This skill maps ten such techniques from 3D scene building onto ordinary HTML and CSS.

The words matter. Asking for "make it nicer" gets decoration. Naming the technique ("baked light from the domain colour", "glow only on the selected option") gets one precise change that can be judged and undone.

## How to work

1. Start from the plain screen that already works. Take a screenshot at phone and desktop width, in every theme the app has.
2. Apply the passes below **in order, one at a time**. Later passes depend on earlier ones: glow needs something lit, grade needs everything else in place.
3. After each pass, look at new screenshots. Better: go on. Something broke: fix that before the next pass, without touching what already worked.
4. Stop a pass early when the screen has no use for it. Skipping is a fine result.
5. When an effect is "too much", halve it. Do not remove and re-add.

## The ten passes

| # | 3D technique | On a web screen it means |
|---|---|---|
| 1 | Procedural modeling | Build the screen from small parts by rule, from the data already there. A progress rail with one mark per question, drawn from the answer log, instead of a fixed bar. Vary by rule so repeated items are not identical where the data differs. |
| 2 | Procedural textures | Texture drawn in code, never an image file: an inline SVG noise filter for paper grain, a gradient for a soft sheet of light. Keep it under about 5% opacity. It should be felt, not seen. |
| 3 | Emissive materials | The thing the user chose, and the one action that moves them on, look switched on (filled, brighter). Everything else stays dim. If more than two things on screen look lit, none of them do. |
| 4 | Baked lighting | Work the light out once and store it, instead of animating it. A colour the data already carries (a category, a domain, a status) set as a CSS custom property on the container tints an edge and the background behind the content. No JavaScript per frame. |
| 5 | Exponential fog | Depth: things that no longer matter step back. After an answer is checked, the options that were neither picked nor right lose their fill and border weight. Never fade text below the contrast it had. |
| 6 | Planar reflection | A faint sheen: a one-pixel lighter top edge on dark surfaces, a one-pixel soft shadow under light ones. Half strength of whatever looks right at first. |
| 7 | GPU instancing | Repetition must stay cheap. Many identical marks share one class and no per-item script. Animate only `opacity` and `transform`. No new library, font or image for an effect. |
| 8 | Bloom | A soft glow, only on the brightest one or two things (the selection, the right answer, the current step). Wide, low-alpha `box-shadow` in that element's own colour. Words inside a glowing thing must read as easily as before. |
| 9 | Motion blur | Motion follows the user's action and stops when they stop: new feedback settles in once, about 200 ms. Nothing loops. Anything tapped straight away must not move under the finger: fade it, do not slide it. A redraw must not replay it. `prefers-reduced-motion` turns all of it off. |
| 10 | Color grade | The last pass over the whole screen: shadows a little cool, highlights a little warm, no pure black, no pure white on dark. Use the app's existing tokens. Check every theme. |

## Rules that hold through every pass

- Reading comes first. Body text, labels, focus outlines, tap sizes and contrast stay at least as good as they were.
- Colour never carries meaning alone. A missed mark is also a different shape or size; a wrong answer also has a word.
- Use the existing design tokens and class names. Add custom properties before adding colours.
- State changes only: no effect may leak information the screen is not meant to show (a timed mock exam's rail shows "answered", not right or wrong).
- Keep each pass in the stylesheet as one commented block, so a pass can be halved or removed alone.
- Light and dark themes both get checked after every pass; `color-mix()` values need a plain fallback above them when older browsers matter.

## When something goes wrong

- Blank or broken screen: read the console error first, then undo the last pass only.
- Slow or janky: find the animated property. If it is not `opacity` or `transform`, change it or drop the effect.
- A pass broke an earlier one: revert the pass, re-apply it scoped to a narrower selector.
- It looks gaudy: halve glow radius and alpha, halve texture opacity, cut motion distance to a few pixels.

## What to hand back

Before and after screenshots at phone and desktop width, the list of passes applied and skipped with one line of reason each, and anything seen but left alone.
