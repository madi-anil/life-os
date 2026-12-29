---
okf_version: "0.3"
type: module
title: "Vision Studio"
description: "Multi-board 2027 vision studio with 4 themes, 5-step Vision Coach wizard, and 9:16 phone plus A2 print exports."
status: active
tags:
  - vision
  - vision-coach
  - wallpaper
  - themes
  - export
  - a2
resource: "/modules/vision-studio.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# Vision Studio

Route: `/vision` (plus Vision Coach inside `/ai?mode=vision-coach`) | API: `/api/vision`, `/api/ai/vision-coach` | Tables: `vision_boards` (legacy single-board preserved), `vision_multi_boards`, `vision_templates` (see [Migrations Map](/contracts/migrations-map.md)).

## Multi-Board Architecture & 4 Themes

- Locked export `PRESET_VISION_TEMPLATES` preserves the original 3 presets; `ALL_VISION_TEMPLATES` exposes all 4 themes:
  1. `editorial-clean` — Structured magazine layout with warm beige, charcoal, olive, navy, and gold accents.
  2. `soft-scrapbook` — Warm cream, blush, lavender, and champagne scrapbook with serif display hierarchy.
  3. `minimalist-neutral` — Calm stone, crisp white, slate, and sage grid.
  4. `near-black-editorial` — Gallery canvas (`#0B0D12`) with thin even gaps, central ~4x North Star hero tile, and subtle serif quote.
- Locked `WALLPAPER_MODES` preserves `collage`, `dots`, `hybrid`; `VISION_STUDIO_MODES` adds `north-star`.
- Users can create custom templates with 1–5 focus areas while keeping reserved `Colors & Mood`, `Anchor Word`, and `Visual Framing` prompts.

## 5-Step Vision Coach Wizard

1. **Interview** — One stereotype-free question at a time (12 questions), clarification nudge for short replies, non-destructive Skip, and topic jumping.
2. **Have / Do / Be Review** — Classifies goals into `have`, `do`, and `be`, flags imbalances (missing BE/DO or excess HAVE) and competing goals (travel vs. strict training, saving vs. major buy, calm rest vs. heavy ambition), with inline editing.
3. **North Star** — Three quiet-truth reflection prompts generating three candidate center scenes.
4. **Scene Prompt Builder** — Six concrete prompts, shared style line, and framing choices (`from-behind`, `environment`, `reference-photo`) enforcing no-invented-face and anti-stereotype rules.
5. **Build & Copy Prompts** — Produces the 9:16 master prompt and bonus arrange prompt (`center.png` ~4x larger on near-black `#0B0D12`) and creates the saved multi-board.

## 9:16 & A2 Wallpaper Exports

Exports render client-side via pure HTML5 Canvas 2D (no `html-to-image` dependency), resetting canvas dimensions afterward to free memory:

- **Phone 9:16**: `1290×2796` and `1080×1920` (plus legacy `1320×2868`), leaving top ~20% clear for lockscreen clock and bottom ~18% clear for controls.
- **Desktop**: `1920×1080`.
- **A2 Wall Print**: `4961×7016` with desktop memory guard warning.

See also [Blueprint v1 Contract](/contracts/blueprint-v1.md) and [2027 Life-OS Knowledge Index](/index.md).
