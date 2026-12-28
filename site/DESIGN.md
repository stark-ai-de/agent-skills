---
version: alpha
name: Signal
description: A quiet interface for powerful tools.
colors:
  primary: "#234FF2"
  background: "#F5F6F8"
  surface: "#FFFFFF"
  ink: "#101623"
  muted: "#4F5C70"
  night: "#0A0D12"
  raised: "#181D25"
  paper: "#F4F8FF"
  subdued: "#AAB9C9"
  signal: "#7FA0FF"
typography:
  display:
    fontFamily: Manrope
    fontSize: 5rem
    fontWeight: 740
    lineHeight: 1.04
  body:
    fontFamily: Inter
    fontSize: 1rem
    lineHeight: 1.55
  command:
    fontFamily: monospace
    fontSize: 0.875rem
rounded:
  control: 7px
  surface: 14px
spacing:
  unit: 4px
  row: 16px
  panel: 24px
components:
  canvas:
    backgroundColor: "{colors.background}"
    textColor: "{colors.ink}"
  canvas-dark:
    backgroundColor: "{colors.night}"
    textColor: "{colors.paper}"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    rounded: "{rounded.surface}"
  panel-dark:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.subdued}"
    rounded: "{rounded.surface}"
  action:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
  action-dark:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.night}"
    rounded: "{rounded.control}"
---

## Overview

Make workflows easy to compare. The interactive helmet identifies Home. Keep the helmet in its catalog slot and the catalog usable without the renderer. Keep official artwork intact.

## Colors

Use ink for reading, muted ink for explanations and blue for selection, links and focus. Pair light and dark semantic roles in global.css. Never invert multicolor host logos.

## Typography

Use local Manrope for 56–88px display, 40–64px titles and 26–36px sections. Use local Inter at 16–18px for prose, 14–16px for rows and system monospace at 13–14px for commands. Let the display shrink further on narrow screens.

## Layout

A 1160px field splits into twelve tracks. A hero usually spans seven plus five. Readable paragraphs stop at 65–75 characters. Preserve 4px increments and 8px groupings. Collapse rows to stacked content before labels clip.

## Elevation & Depth

Only lift surfaces that group related actions. Keep lists flat. Keep the fine page grain consistent across the header and canvas. Keep reading panels solid.

## Shapes

Use 7px controls and 14px panels. Keep corners quieter than the illustrations.

## Components

Use native links for navigation, buttons for filters, disclosures for optional commands. Keep program names and installation hosts distinct. Copy faces are 32px with extended touch areas. Expose status without relying on motion or hue.

### Interactive helmet

Use unframed 18px playback and sound icons with 44px touch targets and visible keyboard focus.

Configure `InteractiveHelmet` on Home (`src/pages/index.astro`). Set `background` to `boxed` (default, rounded square), `full-page` (the same changing shader behind the site, softened under text), or `none` (transparent artwork and fallback). Use only one full-page backdrop per page.

`controls` accepts `false` to disable everything or individual `playback`, `drag`, `dragHint` and `sound` booleans. Turning off drag removes both pointer and arrow-key interaction and its hint. Turning off just the hint keeps rotation interactive. The `sound` prop offers the sound button; `controls.sound` can also enable it unless `sound` is explicitly false. Sound starts muted, loads on first opt-in and follows playback and visibility. Hide the sound button when playback is stopped and there is no play control.

```astro
<InteractiveHelmet
  background="none"
  effectSpeed={3}
  rotationPeriod={9}
  sound
  controls={{ playback: true, drag: true, dragHint: false, sound: true }}
/>
```

`autoplay` and `autoRotate` default to true. A grab stops only rotation; pause stops both clocks. `rotationPeriod` defaults to 27 seconds, `effectSpeed` to 1, `dragSensitivity` to a full turn per width and `maxTilt` to 0.6 radians. Pass an integer `seed` for repeatable effects. Reduced motion starts on the still; keep playback available for users to start or stop the loop.

The homepage compresses the 27-second score into a nine-second turn. A hot faceted impact cuts to refractive glass, thermal scanning, plate separation, typography, a lime-to-black silhouette with vertical streaks and a trailing burn. Dark titanium with neon eyes appears briefly before the next impact. The optional synthesized hard techno loop spans 24 beats at 160 BPM. Dragging deflects the plates and particles. The lens draws the internal structure only while scanning. The cooling trails use two 320 × 320 feedback textures during active scenes. Keep the outer 7% of transparent presets clear for the edge fade, except during the brief low-poly close-up. Restore the fitted view before the ASCII transition.

The homepage balances the helmet against the introduction in two columns above 760px. On smaller screens the helmet sits below the actions and scales with both width and available height. High-density displays start at up to 1.5× CSS resolution and can reach 2× when frame pacing allows.

## Do's and Don'ts

Respond in 120ms, switch state in 180ms, expand in 240ms and explain a diagram path in 600ms. Never delay text for decoration. Stop continuous artwork outside the viewport. Respect reduced motion, explicit pause and no-script access.
