---
name: Clear Round
description: Cinematic show jumping in a mountain arena.
colors:
  gold: "#ffca55"
  navy: "#0b233e"
  green: "#58f4a4"
  warning: "#ffb6a0"
  white: "#ffffff"
  muted: "#d1e1f2"
  ink: "#112840"
typography:
  display:
    fontFamily: "Barlow, sans-serif"
    fontSize: "min(12.9vh, 16vw)"
    fontWeight: 900
    lineHeight: 0.94
    letterSpacing: "0.001em"
  action:
    fontFamily: "Barlow, sans-serif"
    fontSize: "clamp(22px, 3.05vh, 30px)"
    fontWeight: 900
    lineHeight: 0.95
  body:
    fontFamily: "Manrope, sans-serif"
    fontSize: "clamp(14px, 1.9vh, 17px)"
    fontWeight: 650
    lineHeight: 1.55
  label:
    fontFamily: "Manrope, sans-serif"
    fontSize: "12px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.06em"
rounded:
  pill: "50px"
  circle: "50%"
  bar: "6px"
spacing:
  top: "clamp(14px, 3vh, 32px)"
  edge: "clamp(16px, 3vw, 40px)"
  base: "clamp(10px, 2.4vh, 26px)"
components:
  button-primary:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.ink}"
    typography: "{typography.action}"
    rounded: "{rounded.pill}"
    padding: "0 1.6em 0.04em"
    height: "clamp(54px, 7.6vh, 72px)"
  button-text:
    textColor: "{colors.white}"
    padding: "0.3em 1em"
  button-circle:
    textColor: "{colors.white}"
    rounded: "{rounded.circle}"
    size: "clamp(44px, 6.2vh, 54px)"
  fence-marker:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.navy}"
    rounded: "{rounded.circle}"
  jump-ready:
    backgroundColor: "{colors.green}"
    textColor: "{colors.navy}"
    rounded: "{rounded.circle}"
---

# Clear Round

## Overview

**Cinematic equestrian sport**

A gold horseshoe crowns the title above a horse and rider clearing striped rails against the mountains. The full-screen artwork gives way to an animated 3D arena.

The horse stays in focus as the player chooses a mount, steers towards each fence and finishes the round.

- Full-bleed scenery
- Condensed italic lettering
- Controls at the edges

## Colors

Gold marks the primary action, selected horse, next fence and rider’s place. Navy supports white scores and pale blue details. Green signals the take-off window or a clear jump. Peach flags a warning.

## Typography

Barlow Condensed runs in heavy italic capitals for titles, actions and scores. Use upright figures on fence markers and Manrope for instructions, labels and standings.

## Layout

Respect device safe areas. Place horse stats below the model in portrait and to its left on wide screens. Keep scores high, steering under the left thumb and Jump under the right. In short landscape views, put standings beside the result.

## Elevation & Depth

Darken the edges of the scene and shadow white text. Blur the arena behind instructions, pause and results.

## Shapes

Long gold pills distinguish primary actions. Circles frame utility icons, fence numbers and thumb controls.

## Components

Pair **Choose horse** with a quieter **How to play** link-style button. Show the distance above each numbered fence marker. Highlight the player’s whole row in the standings and align faults and time to the right.

## Do's and Don'ts

- Do pair the green Jump button with “Jump now” and a timing bar.
- Don't cover the approach to a fence with controls.
