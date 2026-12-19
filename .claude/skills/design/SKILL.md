---
name: design
description: Orvistra's visual identity in code, for the landing, dashboard and admin. Covers the design references in design/, the brand tokens (@orvistra/brand), the shared theme and components (@orvistra/ui), colors and status tones, type and Arabic type, radius and sizes, the logo, voice in UI copy, light and dark mode, and how to check a screen. Use when styling, restyling or reviewing any page or component, choosing a color, badge or alert tone, adding a shadcn component, or when a value seems missing from the identity.
---

# Design

Where components live and how forms work is in the `frontend` skill. This skill is how things look.

## Sources, in order

1. `design/Identity.dc.html`: logo, palette, type, voice, agents. Current; it wins every conflict.
2. `design/Components.dc.html`: component states (buttons, fields, pills, alerts, switch, tabs) in light and dark, English and Arabic. Use its values; its screens are not final.
3. `design/Tables.dc.html`: the table variants, built as `Table` and its parts in `@orvistra/ui/ui/table` (the file's header lists which part makes which variant). The side bar of `design/AdminDashboard.dc.html` is the admin's layout (`AppShell layout="side"`, `sideNavLinkClassName`).
4. `design/Main.dc.html`: a draft of the landing. The landing app is the implementation to follow.
5. The other `design/*.dc.html` screens: identity reference only. Do not build their layouts without the owner's OK (`design/README.md`).

Never invent a brand value. A color, size or font that is in none of these files: ask the owner. Values reach code only through `packages/brand/src/tokens.css`, which names the file each one comes from.

## How values flow

`@orvistra/brand/tokens.css` (`--orvistra-*`) → `@orvistra/ui/globals.css` (shadcn variables and Tailwind colors) → components. In app code, use the Tailwind names, never a hex or an `--orvistra-*` variable:

| Use | Class |
| --- | --- |
| Page ground, cards | `bg-background`, `bg-card` |
| Soft fill (segmented control, hover, disabled field) | `bg-subtle` |
| Text, secondary text | `text-foreground`, `text-muted-foreground` |
| Main action, focus, selected | `bg-primary` (Orvistra blue) |
| Blue text on a light ground | `text-brand-text` |
| Field error border and text | `border-error`, `text-error` |
| Status | `Badge` / `Alert` variants (below), not raw tone colors |

Exceptions: the logo's own colors live in `LogoTile` / `LogoMark`. Agent colors come from `agents` in `@orvistra/brand`.

## Status tones

One tone per meaning, the same in pills (`Badge`) and alerts (`Alert`):

| Tone | Badge | Alert | Means |
| --- | --- | --- | --- |
| info (blue) | `info` | `default` | working, queued, running, edited |
| ok (green) | `ok` | `success` | approved, live, published, done |
| warn (yellow) | `warn` | `warning` | needs review, unpublished changes |
| bad (red) | `bad` | `destructive` | failed, rejected, down |
| off (grey) | `off` | — | not started, never published, disabled, skipped |

`Badge variant="chip"` is the yellow eyebrow label above a heading. Do not use a tone for decoration.

## Type

- English headings: Space Grotesk, letter-spacing -0.03em. `h1`–`h3` and `.font-display` get it from the theme; do not set `tracking-*` on them.
- English interface and body: Inter.
- All Arabic, headings included: IBM Plex Sans Arabic, letter-spacing 0. The theme switches on `:lang(ar)`; never pick a font by hand for Arabic.
- Weights: 400 text, 500 labels, 600 buttons, pills and headings, 700 the wordmark and big numbers.
- Sizes from the sheet: labels 14px, fields 15px, help and error text 13px (error semibold), pills 13px.

## Shape and size

| Thing | Radius | Height |
| --- | --- | --- |
| Buttons, fields, selects | `rounded-lg` (10px) | sm 36, default 44, lg 52 |
| Alerts, toasts, menus, segmented control | `rounded-xl` (12px) | — |
| Tables | `rounded-table` (16px) | rows 14px padding, compact 9px; row actions 40px (36 compact) |
| Cards, dialogs, product panels | `rounded-2xl` (20px) | — |
| Large brand cards (landing, identity) | `rounded-3xl` (28px) | — |
| Pills | `rounded-full` | — |

Any control you can click or tap is at least 36px, 44px where there is room (the sheet's minimum). No shadows on cards; a 1px border separates surfaces. Dialogs and popovers may keep a shadow.

## Components

`@orvistra/ui` components already carry the identity. Use their variants, not class overrides for color, radius or height:

- `Button`: `default` (blue, the one main action of a screen), `highlight` (yellow, standout on dark or brand grounds), `dark`, `outline` (every other action), `secondary` (soft, inside dense lists), `ghost`, `destructive`, `link`. Hover darkens; disabled is flat grey. While an action runs, pass `loading` (not `disabled`): a spinner takes the place of the button's own icon (decided 2026-12-16; `spinIcon` turns the icon itself instead, only for an icon that is already a circle of arrows: the logs' Refresh), it keeps its color, cannot be pressed, and stays busy at least 500 ms so a fast answer still shows. For an action that can answer in milliseconds (a refresh), set the busy state in the click handler, not from the query.
- Fields (`Input`, `Textarea`, `SelectTrigger`) share `lib/field-classes.ts`: focus is a 2px blue border with a 4px halo, error a 2px red border, disabled a grey fill. Wrap them in `Field` / `TextField` for label, hint and error.
- `Switch`: 44×26 track, blue when on.
- Loading: `PageLoader` for a page's first load, `Loader` inside a panel (`@orvistra/ui/app/loader`): the logo tile with its ring drawing in and out and the dot pulsing, still under reduced motion. Tables load with `TableLoadingRows`, buttons with `loading`. Never "Loading…" text alone.
- After `shadcn add`, restyle the new component to the sheet before using it: radius, heights, tones, no opacity-based disabled state. Then do the fixes the `frontend` skill lists.

## Logo

- `LogoTile` (`@orvistra/brand`): the white ring and yellow dot on the deep blue tile. Use it in headers (32–34px) and on sign-in (44px). It thickens the ring and enlarges the dot on small tiles, as the identity's icon sizes do.
- Next to the written name, pass `decorative` so screen readers read the name once.
- `LogoMark` alone (blue ring, darker yellow dot on light grounds) for large brand moments only.
- Never recolor, stretch, rotate or outline the mark.

## Light and dark, English and Arabic

- Dark mode is `data-theme="dark"` on `<html>`; every token has a dark value. Never write `dark:` colors in app code; if a dark value is missing, add it to the tokens from the sheet.
- Check every dashboard and landing screen in Arabic (the admin is English only): logical classes only (`ms-`, `pe-`, `text-start`, `start-`), icons that point a direction flip (`rtl:rotate-180`), numbers and Latin names stay left to right inside Arabic text.

## Voice in UI copy

Calm, clear, in control. Short sentences, no hype, no exclamation marks. Say "your team" and "you approve"; never "AI-generated". Name what happened and what to do next ("The landing didn't answer in time." then a Retry button).

## Checking a screen

Look at it, do not trust class names. Screenshot it at 1280px and 390px wide, in English light and Arabic dark (admin: English light and dark), and compare with the sheet. In the admin or dashboard without the API, serve the API answers from Playwright (`page.route`) with the same shapes the unit tests use. Contrast: text at least 4.5:1 (the tokens already meet it; a new color must too).
