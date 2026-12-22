# 3D in a template

A product the shopper can turn, and on a phone place in their room. Read `motion.md` first: 3D is the heaviest moving thing a page can have, and every rule there applies.

## What exists

- **A template's `model` setting** (field kind `model`, a file id like a picture's): the editor offers the workspace's models the team made; the API takes only a ready one (`not_a_model`), lists those the settings name in the site's `models`, and serves only those through the same address as a picture. A template gets the address from `model(fileId)` beside `picture(fileId)`. In a preview an empty setting gets the template's sample model, with `sample: true`: pass `text("model.sample")` to the viewer as `sampleNote` so it is labelled. The fill never writes it (its note's source is `merchant`).
- **The viewer**: `ProductModel` in `kit/motion/product-model.tsx`, exported from `@orvistra/templates/view` only. It draws the picture it is given as a plain `<img>` (the server's markup, and what stays if the model fails), loads `three` (MIT) only when the stage is within 300px of the screen, fades the model in over it, swings it once to one side and back as it appears and then turns it on its own until touched (never under reduced motion), shows a "Drag to turn it" chip under it until it is first turned (a stage that only looks like a picture is not seen as something to drag), optionally turns it a little with the page's scroll, lets a sideways drag turn it (`touch-action: pan-y` keeps the page's scroll), shows a grab cursor, draws only while on screen, and frees everything when it leaves. Its `data-model` says `waiting`, `ready` or `failed`: the thumbnails script waits for `ready`.
- **A sample model of our own**: Showcase's jug (`scripts/sample-model.mjs`), turned from a profile and then made uneven (a wobble, throwing ridges, handles, a painted band as a texture, a saucer). A model that is perfectly round looks the same from every side, so a drag seems to do nothing: give a sample model something that shows it turning. Its pictures are rendered from it (`scripts/sample-pictures.mjs`).
- **The team makes 3D models.** The media capability makes GLB models of a product from its photos, as a preview or in full (`apps/api/src/infra/providers/media/media.port.ts`, `docs/features/ai-media.md`). A made model is a workspace file like a picture (`model/gltf-binary`).

## What a store still needs (not built)

Follow "A new case" in `SKILL.md`:

1. **A product's model.** The catalog keeps which model shows a product (one per product, optional), set in the dashboard's product page; the Store manager may propose one, a person approves.
2. **A public copy.** Like pictures (`docs/features/sites/pictures.md`), a worker job copies the model of a public store's product into `public/`: compressed, with a poster picture made from it, and a size limit decided with it. A preview asks through the API.
3. **A `uses` value.** `models: true` in `kit/uses.ts`, with its sentence in `describeUses`, so a template says it draws models and the Web designer is told a store has them. The platform hands a product's model (its address, its poster, its size) only to a template that uses it.

## The rules

- **A picture first.** The server's HTML shows the poster as an ordinary `<img>`; the viewer replaces it once loaded. With no script, no model or an old phone, the shopper sees the product.
- **The shopper starts it.** A model may turn slowly by itself until it is touched, and stays still under reduced motion. It leaves the page's scroll alone: dragging turns it, scrolling scrolls the page.
- **Where it goes.** On the product's page, beside or in place of its first picture, and in a home section. Lists of products and two models on one screen are best avoided for the phone's sake.
- **In your room.** On phones that can, the viewer offers to place the product in the room (AR); the button's words are the platform's.
- **Light and ground** come from the store's colours, so a model sits on the page's own background.
- **Weight:** the viewer's library loads only for a page that has a model, after the main picture; a model above the public copy's size limit shows its poster instead.

## Turning a model into frames

A model can also make a frame sequence (`motion.md`): a worker renders the product turning, in a landscape and a portrait set, and the scroll plays it. This is the way to a scroll film the platform can make for any product with a model, since the media generator makes no video. Not built; it is a worker job of its own, with its own cost decision.

## Library

`three` (MIT, the same version the dashboard's model viewer uses), named in the kit only; templates use `<ProductModel>`. Placing the product in the room (AR) would need another library or three's own WebXR: check its licence when that is built.
