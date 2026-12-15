---
version: alpha
name: Signal
description: A quiet interface for powerful tools.
colors:
  primary: "#234FF2"
  background: "#FAFBFD"
  surface: "#FFFFFF"
  ink: "#101623"
  muted: "#4F5C70"
  night: "#0C1019"
  raised: "#141B29"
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

Make workflows easy to compare. The blue halftone trefoil identifies Home; reuse its dot pitch in small signals rather than repeating the illustration. Keep official artwork intact.

## Colors

Use ink for reading, muted ink for explanations and blue for selection, links and focus. Pair light and dark semantic roles in global.css. Never invert multicolor host logos.

## Typography

Use local Manrope for 56–88px display, 40–64px titles and 26–36px sections. Use local Inter at 16–18px for prose, 14–16px for rows and system monospace at 13–14px for commands. Let the display shrink further on narrow screens.

## Layout

A 1160px field splits into twelve tracks. A hero usually spans seven plus five. Readable paragraphs stop at 65–75 characters. Preserve 4px increments and 8px groupings. Collapse rows to stacked content before labels clip.

## Elevation & Depth

Only lift surfaces that group related actions. Keep lists flat. Never place a pattern behind body text.

## Shapes

Use 7px controls and 14px panels. Keep corners quieter than the illustrations.

## Components

Use native links for navigation, buttons for filters, disclosures for optional commands. Keep program names and installation hosts distinct. Copy faces are 32px with extended touch areas. Expose status without relying on motion or hue.

## Do's and Don'ts

Respond in 120ms, switch state in 180ms, expand in 240ms and explain a diagram path in 600ms. Never delay text for decoration. Stop continuous artwork outside the viewport. Respect reduced motion, explicit pause and no-script access.
