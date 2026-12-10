# Design reference

These files are copied from the "AI marketing portal" Design canvas in Claude (last updated 2026-12-10). Use them as a reference, not as the spec.

## Status

- **`Identity.dc.html`** is the brand reference: logo, colors, type, voice, agent set. It is the source for `packages/brand`. Treat it as current.
- **`Main.dc.html`** (landing page) is a draft of the public page. The Next.js landing app is the implementation to follow.
- **`UserDashboard.dc.html`, `AIReview.dc.html`, `AdminDashboard.dc.html`, `Checkout.dc.html`, `Components.dc.html`**: **not final.** These screens are an identity reference only. Their layouts, flows and copy may change before the product is built. Do not build from their layouts without confirming with the owner.

## Files

- `canvas.json`: the canvas index (screen titles and positions).
- `*.dc.html`: each screen as a self-contained file. Open in a browser or read the markup for the values.
