# How a store behaves

The shopping parts of a template: what a shopper touches on the way to an order. Each has two versions: the one the server draws, which works with no script (a link, a form, the platform's own pages), and the one a client component makes better. The first is never left out. Read `motion.md` for where client code lives and its rules.

## What the platform already does

Do not build these again in a template:

- **In-place navigation**: the store's links open without a reload (soft navigation in the sites app).
- **Live lists**: a list's sort, filters and pages are asked of the store's host and drawn in the browser.
- **The cart, the checkout, an account, an order** are the platform's pages, drawn inside the template's header and footer (`ViewProps.platform`, `PLATFORM_PAGES`).
- **The cart page** may be drawn by the template in its own look: it is handed `ViewProps.cart` (`CartPageView`, everything ready) and places the kit's forms (`CartForms`, `CartQuantityForm`, `CartRemoveForm`, `CartCodeForm`), giving them its classes. Without its own, it places `platform` (the kit's plain `CartPage`). Horizon's `view/cart.tsx` is the example.
- **The cart's count**: put the kit's `CartCount` inside the cart's link with `catalog.cartCount`. It draws the number only when the cart holds something, asks the store's host in the browser (a kept page is the same for everyone) and shows nothing with no script.
- **Every price and total** is the API's, written by `formatMoney`. A template never adds, rounds or converts.

## The parts

**A product's pictures.**
- Server: every picture in `product.pictures`, the first one large, the rest as a row of buttons-that-are-links (or a plain list).
- Better: a gallery that swipes on a phone (scroll snapping on a row, no library), arrows and the keyboard on a wide screen, the chosen one marked, and zoom on a press or a pinch where the picture is larger than shown. The order follows the reading direction in Arabic.

**Choosing a variant.**
- Server: each option value is a link to the product's one address with the variant chosen (`VARIANT_PARAM`); the page comes back with its price, picture and availability.
- Better: the same links, opened in place, so the price, the main picture and the buy button change without the page jumping; the address still changes, so the choice can be shared. A value that cannot be bought is shown as such, never hidden.

**Adding to the cart.**
- Server: `product.buy` is a form posted as it is; the platform answers with the cart.
- Better: the same form, with the button showing it is working while the platform answers, then a short confirmation (the cart's link in the header reacts, a line says what was added, with the way to the cart). The shopper stays on the product. Every answer the platform gives is shown: added, fewer left than asked, no longer available, failed with a way to try again.
- The kit has it: `QuickAdd` on a card, `BuyBox` on a product, and one `AddInPlace` for the page (`addInPlace(catalog, text)` gives its words), which also opens a dialog for a card with something to choose. Bazaar's `view/index.tsx` is the example.
- Never a quantity the platform did not answer, never a total worked out in the browser.

**A buy bar on phones.** Once the product's own buy button has scrolled away, a bar at the bottom carries the price and the button; it leaves when the original is back on screen, never covers the footer's links, and is not there on a wide screen.

**Filters on phones.** The filters open in a sheet from the edge (the start edge in Arabic), with how many products a choice leaves, and close back to the list. On a wide screen they stay beside it.

**The header.** It may shrink or hide on the way down and come back on the way up; the cart's link and the menu are always one gesture away. The menu on a phone opens as a sheet, traps focus while open and gives it back when closed.

**Search.** Results as they are typed only after a short pause, drawn from the store's own list call; the form still submits to the search page.

## For every part

- **Every state shown** (`CLAUDE.md`): working, done, failed with what happened and a way on, empty with what to do next. Never a button that does nothing or a spinner that never ends.
- **Focus**: visible, never removed; after an action it lands where the shopper's attention is (the confirmation, the opened sheet, the first result), and a sheet gives it back on close. `Escape` closes what opened.
- **Touch**: every control at least 44 px; nothing that works only on hover.
- **Words** are the platform's (`text(key)`), in both languages; a new one is added to `STORE_TEXT_KEYS` with its English and Egyptian Arabic, never written in a template.
- **The look** is the store's: theme classes only, so the parts fit any brand kit.
- **A test** renders the server version with no script and finds the link or form that does the job (`renderToStaticMarkup`, as `every-template.test.tsx` does).
