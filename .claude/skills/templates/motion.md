# Motion and scroll in a template

How a template moves: entrances, scroll scenes, reels, frame sequences. Read `SKILL.md` first; for shopping behaviour see `behaviour.md`, for 3D `three-d.md`, for checking `visual-checks.md`.

## Where motion lives

A template is React: server components that draw the whole page, and, only where something must run in the browser, client components at the leaves.

- **The page is complete without script.** The server's HTML has every word, picture, price, link and form. A shopper on an old phone, a search engine, a reader of the preview with scripts off and a person who asked for reduced motion all get a page they can read and buy from. Motion is added on top of that page, never something the page waits for.
- **The motion kit** (`packages/templates/src/kit/motion/`, exported through `@orvistra/templates/view` only, never the package root the API imports) holds the client components every template uses, so the hard rules are written once. A template may write its own client component for a moment the kit lacks, under the same rules below; when a second template needs it, it moves into the kit.
- **Client components read only their props.** No fetch, no API, no browser storage, no clock for content. They may read the scroll position, the viewport, `matchMedia` and the pointer.
- **CSS first.** What CSS can do alone (entrances on view, a scroll-linked fade or move with `animation-timeline: view()`/`scroll()`, hovers, sticky pinning) is done in CSS. Script is for what CSS cannot: a frame sequence, a scene with several steps that must stay in step, 3D. CSS scroll timelines are not in every browser: where one is missing the element simply shows in its final state.

### The kit (status)

These are the kit's parts, in the order to build the rest, each with its test; update this table as they land.

| Part | Kind | Does | Built |
| --- | --- | --- | --- |
| `motion.css` | CSS | The entrance, scroll-linked and reduced-motion rules, imported by the sites app beside `theme.css` | yes: `s-reveal` (enters once as it comes into view, by `animation-timeline: view()`; whole where unsupported or motion is reduced), `s-draw` (a line drawn down as it is read) |
| `<Reveal>` | server | Marks an element to enter once when seen (CSS); visible without script | the class `s-reveal` does it; no component needed yet |
| `<ProductModel>` | client | A 3D model over its picture (`three-d.md`) | yes |
| `<StoreVideo>` | client | A video of the store (one the team made, a `video` setting or a custom page's video block; `docs/features/videos.md`, "On the store"): the server draws its poster and nothing of the video is read until it is near the screen; always inline, and muted when it starts: one that has sound (`video.sound`) gets a button that turns it on (`soundLabels`: the store's words `video.unmute`, `video.mute`), and a video to watch (`controls`) keeps its sound in the browser's controls. Without `controls` it plays by itself while on screen and stays still under reduced motion, with a button that plays it; with `controls` it waits for the visitor. With no script it is the same video with the browser's controls (`kit/motion/store-video.tsx`) | yes |
| `<ScrollScene>` | client | A tall section whose progress is written as CSS variables, one per step (`--p`, `--title`…), on the section; with `reel`, a row inside passed through sideways (`--reel-x`, and `--off`/`--dim` per item), mirrored in Arabic. Each scene runs its own loop, only while near the screen and only when the scroll moved; the variables are removed when it stops, so the markup falls back to its finished state (`kit/motion/scroll-scene.tsx`, the arithmetic in `scene-math.ts`) | yes (Horizon) |
| `<TopBar>` | client | A header that stays in view, with nothing behind it at the page's top and a pane once the page scrolls; with no script the pane is always there | yes |
| `<ScrollFilm>` | client | A film moved by the scroll ("A film", below) | yes |
| `useScrollLoop` | client | One loop for the whole page, if several scenes ever share a screen | no: one loop per `ScrollScene` so far |
| `<ScrollFrames>` | client | A frame sequence played by the scroll, loaded coarse to fine | no |
| `<Layers>` | client | Pictures stacked and moved at their own rates in a pinned stage | no |

## The rules

**One moment per page, as a rule of thumb.** A page reads best with one scroll scene that performs (a stage, a reel, a sequence, a 3D model) and everything else entering quietly or staying still. Name it in `forDesigner` as a fact ("the home page opens on a pinned scene of three layered pictures"). Two heavy things on one screen compete and cost the phone twice; keep them apart.

**The content decides, not the motion.** Every store fills the template differently: long and short texts, any colours and fonts from the brand kit, Arabic, a missing picture, no products. Each moving part has a still version for when its content is not there (a scene with one picture is a picture; a reel with two items is a row), and the template draws that version itself from what it is handed.

**Right to left.** Sideways motion follows the reading direction: a reel that travels left in English travels right in Arabic. Write it with the direction (`dir` on the root, logical properties, a sign read once), never two code paths.

**Reduced motion.** Under `prefers-reduced-motion: reduce`: entrances show their final state at once, ambient loops stop, a frame sequence or a stage still follows the scrollbar (the visitor drives it) but with no smoothing, and nothing moves by itself. Pointer effects are off under `(hover: none)`.

**The scroll is the browser's.** Pinning is `position: sticky`, and the page scrolls the way the shopper's phone always does: no scroll-jacking, and no smooth-scroll library unless a template has a reason that outweighs the script it adds. The one exception is the kit's own `SmoothScroll` (owner, 2026-12-22, for Horizon, whose pages are told as they scroll): it glides only a mouse wheel or a trackpad on the page, leaves a finger, the keyboard, the scrollbar, links, the router and any part that scrolls by itself to the browser, and does nothing under reduced motion. A template places it once in its `Page`; no library.

**Nothing hidden by default.** An element that enters is hidden only once script has run (a class the kit sets on the store's root), so a failed script never leaves a blank section. Elements inside a pinned stage are driven by the stage, not by entrances.

**The editor's preview redraws in place** as the merchant types (`LivePreview`). A client component keeps its state across a redraw with new props: it does not replay its entrance, reset its scroll or reload its frames because a setting changed. Key state on what it shows (the pictures), not on every prop.

**In-place navigation** (soft navigation in the sites app) swaps the page without a reload: a client component starts on mount and stops everything (loop subscription, observers, timers) on unmount.

## Timing

Timed motion (entrances, hovers, a state that changes):

| Use | Duration | Curve |
| --- | --- | --- |
| Hover, press | 150–200 ms | `ease-out` |
| A control's state (open, chosen, added) | 250–350 ms | `cubic-bezier(0.2, 0.8, 0.2, 1)` |
| An entrance | 500–700 ms, siblings 60–80 ms apart | `cubic-bezier(0.16, 1, 0.3, 1)` |
| A small confirmation (added to cart) | 300–450 ms | a slight overshoot, `cubic-bezier(0.34, 1.4, 0.64, 1)` |

These are starting points; a template may tune them to its character. Entrances read best when they move little (around 12–24 px with a fade). A property the scroll loop writes each frame takes no CSS transition, or the two fight.

Scroll motion is not timed: it is arithmetic on the section's progress.

## Scroll scenes

A pinned stage is a tall section (`height` in `svh`, so phone toolbars do not change its length) whose child sticks for the length of it. Its progress `p` runs from 0, when its top reaches the top of the screen, to 1, when the child unsticks. Each step of the scene is a window of progress, written once at the top of the component with a line per step:

```ts
/** Steps of the opening scene, as windows of its progress (0–1). */
const STEPS = {
  title: [0.05, 0.3], // the store's name settles in
  rise: [0.1, 0.6], // the front picture climbs past the title
  leave: [0.75, 1], // the scene lifts away to the page below
} as const;

const within = (p: number, [from, to]: readonly [number, number]) => Math.min(1, Math.max(0, (p - from) / (to - from)));
const settle = (t: number) => 1 - (1 - t) ** 3;
```

- The loop reads every position first, then writes every style, once per frame, straight to the elements (refs), never through React state. State changes only when a discrete step changes (a chapter label).
- Lengths, as a starting point: one pinned step around 200–300 svh, a whole scene around 450 svh; much longer tends to feel like scrolling for its own sake.
- Under a pinned stage, the next section's ground colour continues below the last layer, so the stage leaves with no seam.
- No ancestor of a sticky element may have `overflow: hidden`/`auto` (the pin stops); stop sideways scroll with `overflow-x: clip` on the root.

## Layered scenes

Depth from stills: a few pictures stacked in a pinned stage, the far ones moving slowly and the near ones fast, the title placed between the middle and front layers so the front passes before it.

- Layers come from one composition, so they stay lined up at every width: every layer has the same size with everything but its own part transparent, and one shared crop (`object-fit: cover` and one `object-position`).
- A landscape set for wide screens and a portrait set for phones, never one crop of the other.
- Each layer is a picture setting the Designer can make (`source: "brand"`, its `purpose` saying which layer and that it needs a transparent ground). Whether the image model in use can make a transparent ground decides if this can be filled by the team; if not, the scene's still version (one picture) is what a store without its layers shows.

## A row that goes on

`<Rail>` (Bazaar's shelves): a list that scrolls sideways by touch, wheel or keyboard with no script, and gets two buttons once the browser knows there is more on that side. The caller's `li`s set how many stand across; hide the buttons on touch screens with its `buttonClassName`.

## Frame sequences

A product turning, a camera moving, played by the scroll: a film from the Videographer moved by its `currentTime` (`ScrollFilm`, below), or numbered frames drawn on a canvas.

- Frames are WebP, kept small (tens of KB each), fewer on a phone than on a wide screen; a portrait set for phones. Measure the total a page downloads and tune the count to it.
- Load the frames a scene rests on first, then every 16th, 8th, 4th… so a fast scroller always has a near frame; keep image elements, not decoded bitmaps (a phone runs out of memory).
- The first frame is an ordinary `<img>` in the server's HTML: the still version, and what shows before script.
- Frames come from turning a product's 3D model (`three-d.md`) or from the merchant's own, so a template offers a sequence only where the platform can fill it.

**A film** (`<ScrollFilm>`, Premiere; decided 2026-12-26). An ordinary video lags when its `currentTime` is moved, as most of its pictures are only changes from another one. A film made for a scroll has every picture whole and is fetched whole before it is moved, so it does not: never hand `ScrollFilm` a video that was not made with `scroll: true`.

- The template says what the film is in the setting's note (`video: VideoPlan`), for the Videographer: the shape, up to 3 moments and a note. Write each moment as what the camera sees, with a way out when the photos do not show it ("if a photo shows it open… otherwise…"). Never assume what the product is.
- One film for wide screens and one for phones. Words over it stand where the plan keeps calm space. The store's top bar lies over the film too: the plan's `note` says which strip at the top stays empty, so no part of the product is behind the menu. The product stands whole and centred, about half the frame's height with a clear fifth above and below (`SCROLL_NOTE` says it for every such film), because a screen of another shape cuts the frame's edges; `ScrollFilm` stops growing past a screen twice as wide as it is high, so little is ever cut at the top and bottom. A `note` holds 300 characters at most (`VIDEO_NOTE_MAX`); a longer one is cut.
- Under reduced motion, with no script or while it loads, its first picture is the page.

## Budgets

For phones in Egypt on mobile data. The numbers are starting points to measure against, not fixed limits; record a real limit in the kit once one is decided.

- Script a template adds to a page, beyond the platform's: aim for around 25 KB compressed; a 3D viewer is loaded only when its model comes into view.
- The page's main picture is never behind an animation, a canvas or a script: it is an `<img>` with its sizes, loaded first.
- Lists of products stay light: a card may react to hover, and scenes, sequences and 3D belong on a product's page or the home page.
- A frame sequence's frames are fetched only once its stage is near the screen.
