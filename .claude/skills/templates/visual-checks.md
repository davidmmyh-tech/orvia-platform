# Looking at a template

Tests prove the markup; they do not see a scene stuck halfway, a reel that scrolls the page sideways in Arabic or a font that never loaded. Look at the template in a browser, all the way down each page, before calling it done.

## What to look at

The sample store (`http://demo.localhost:3001/<key>`, Arabic under `/ar`) with the sites app running, every page it has: home, about, contact, a policy, the products, a category, a product, search, the cart, the checkout, "not found".

For each page, in English and in Arabic:

- **Two widths:** 1280 and 390 px.
- **Down the page:** at 0, 25, 50, 75 and 100 % of its height, and more stops inside a pinned stage (every 10 % of it) so each step is seen.
- **Reduced motion:** the same stops with `reducedMotion: "reduce"`.
- **No script:** the top and the middle with JavaScript off.
- **Scroll, never one full-page capture:** a full-page screenshot does not scroll, so a section that enters as it is seen (`s-reveal`) is caught blank. Scroll to each stop and take the screen.
- **A 3D model drawn:** wait until its stage's `data-model` is `ready` (or `failed`, which is a failure) before taking it, then drag it sideways and check the picture changed.

Drive it with Playwright from `apps/sites` (import from `@playwright/test`), and collect what the browser says: page errors, console errors, failed requests, broken pictures, the page wider than the screen, a heading in a fallback font (`document.fonts`).

The script for this is not built yet: when it is, it lives in `apps/sites/scripts/` beside the thumbnails script and runs as one command. Until then, write it in the scratchpad and delete it after.

## What fails

Blocking, fix all of them:

- An error, a failed request or a broken picture.
- The page scrolls sideways at either width, in either language.
- With no script: a section blank, a price, a picture or the buy form missing.
- With reduced motion: anything still waiting to enter, or moving by itself.
- Two neighbouring stops inside a pinned stage that look the same: the stage is not moving (it is not sticking, its loop is not running, or its frames did not load).

Then, at every stop:

- Can every line be read, over pictures and in both languages? Nothing cut by the screen or by a pinned box.
- Is the subject in frame on the phone?
- Does each step of a scene reach a stop where it is fully shown?
- Does a pinned stage leave with no blank band and no jump in colour?
- Does sideways motion go the reading direction in Arabic?

## Report

Which pages and stops you looked at, what failed and what you changed, and what you could not check and why. Say plainly what was not looked at.
