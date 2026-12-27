# The sample stores' pictures

The pictures each template's sample store shows (docs/features/sites/demo.md), kept here in the sizes a store's public copies have (`DEMO_PICTURE_FILES` in `src/kit/demo.ts`). Every photo is from Wikimedia Commons under CC0 or in the public domain, so it may be used, also commercially, with no credit; its source is kept here all the same. The logos are drawn for the samples (`<template>/logo/logo.svg`); the logo's other files are made from it.

Horizon's opening (`hero-sky`, `hero-moon`, `hero-dunes`) was made for Orvistra on 2026-12-22 with an image model through our provider account (FLUX.2 [pro]; the moon generated on black and keyed by its light, the dunes on white with the background removed, then graded to night and laid out as one 1920 × 1200 composition: the moon whole in the middle, the dunes' ridge near 60%). Its About picture (`about`, the oasis before dawn) was made the same way and day, one 1920 × 1200 picture cut to 1600 × 1000. Its other pictures (the bottles and the logo) are drawn from numbers by `scripts/horizon-pictures.mjs`. All of them are ours and need no credit.

Showcase's pictures and its 3D model are drawn by our own scripts, from numbers, so they are ours and need no credit: `scripts/sample-model.mjs` makes the model (`showcase/model/model.glb`) and `scripts/sample-pictures.mjs` takes every other picture of the sample from it, and draws its logo.

Premiere's lantern is our own: a lantern that does not exist, modelled in code by us, whose four pictures (`lantern-lit`, `lantern-closed`, `lantern-parts`, `lantern-close`) are renders of that model and stand for the product's photos. Its film (`film` for a wide screen, `film-tall` for a phone) was made for Orvistra on 2026-12-26 through our provider account, the way a store's is: the key moments drawn from those pictures with an image model (Nano Banana Pro), the movement between them with a video model (Kling O3 Pro), then played forward and back, faded to the lit moment and written with every picture whole. `lit-wide` is that last moment. The logo is drawn by us. All of them are ours and need no credit. The wide film was then drawn back by us, so the lantern keeps clear space above and below it on every screen.

Bazaar's products are public domain photos of single objects on white, all by one person (rows below), centred on white in one size by `scripts/bazaar-pictures.mjs`. The same script stands those objects together for its wide pictures (`hero`, `banner`, `about`) and draws its logo, so those are ours.

To change a picture: put the new one's files in its folder at the same names, change its row here, and raise `DEMO_PICTURE_VERSION` so no browser keeps the old one. Then take the thumbnails again (`pnpm --filter @orvistra/sites thumbnails`).

| Picture | Source | License | Author |
| --- | --- | --- | --- |
| essential/hero | [(Mokhfia) Ceramic Vessel LACMA M.2002.1.309 (1 of 2).jpg](https://commons.wikimedia.org/wiki/File:(Mokhfia)_Ceramic_Vessel_LACMA_M.2002.1.309_(1_of_2).jpg) | Public domain | unknown |
| essential/story | [Hedwig Grossman 02.jpg](https://commons.wikimedia.org/wiki/File:Hedwig_Grossman_02.jpg) | Public domain | Unknown authorUnknown author |
| essential/about | [Cairo, Jerusalem, and Damascus- (1912) (14596377799).jpg](https://commons.wikimedia.org/wiki/File:Cairo,_Jerusalem,_and_Damascus-_(1912)_(14596377799).jpg) | Public domain | Walter Spencer-Stanhope Tyrwhitt (W.S.S Tyrwhitt R.B.A.) 1859-1932 |
| essential/clay-water-jug | [Terracotta jug MET DP114292.jpg](https://commons.wikimedia.org/wiki/File:Terracotta_jug_MET_DP114292.jpg) | CC0 | unknown |
| essential/painted-clay-pitcher | [Terracotta jug MET DT245210.jpg](https://commons.wikimedia.org/wiki/File:Terracotta_jug_MET_DT245210.jpg) | CC0 | unknown |
| essential/olive-wood-board | [Le Napolitain (Lyon) - tiramisu (1).jpg](https://commons.wikimedia.org/wiki/File:Le_Napolitain_(Lyon)_-_tiramisu_(1).jpg) | CC0 | Benoît Prieur |
| essential/glazed-bowls-set | [Achthoekige kom met de 'drie vrienden van de winter', bloemranken en hoo-vogel, kakiemon, BK-1968-231-A.jpg](https://commons.wikimedia.org/wiki/File:Achthoekige_kom_met_de_%27drie_vrienden_van_de_winter%27,_bloemranken_en_hoo-vogel,_kakiemon,_BK-1968-231-A.jpg) | CC0 | Rijksmuseum |
| essential/palm-leaf-basket | [Apples in basket 2018 G1.jpg](https://commons.wikimedia.org/wiki/File:Apples_in_basket_2018_G1.jpg) | Public domain | George Chernilevsky |
| essential/brass-lantern | [Arabic lanterns.jpg](https://commons.wikimedia.org/wiki/File:Arabic_lanterns.jpg) | CC0 | https://pixabay.com/users/petto123-551639/ |
| essential/cotton-throw | [Blue, pink, white, purple crochet blanket 1.jpg](https://commons.wikimedia.org/wiki/File:Blue,_pink,_white,_purple_crochet_blanket_1.jpg) | CC0 | 999real |
| essential/bed-sheet | [Blanket.jpg](https://commons.wikimedia.org/wiki/File:Blanket.jpg) | Public domain | User:Yanachka |
| bazaar/desk-speakers | [Logitech-usb-speakers.jpg](https://commons.wikimedia.org/wiki/File:Logitech-usb-speakers.jpg) | Public domain | Evan-Amos |
| bazaar/vinyl-record | [12in-Vinyl-LP-Record-Angle.jpg](https://commons.wikimedia.org/wiki/File:12in-Vinyl-LP-Record-Angle.jpg) | Public domain | Evan-Amos |
| bazaar/usb-microphone | [USB-Microphone.jpg](https://commons.wikimedia.org/wiki/File:USB-Microphone.jpg) | Public domain | Evan-Amos |
| bazaar/folding-mouse | [MS-Arc-Mouse.jpg](https://commons.wikimedia.org/wiki/File:MS-Arc-Mouse.jpg) | Public domain | Evan-Amos |
| bazaar/solar-calculator | [Solar-calculator.jpg](https://commons.wikimedia.org/wiki/File:Solar-calculator.jpg) | Public domain | Evan-Amos |
| bazaar/cast-iron-pan | [Cast-Iron-Pan.jpg](https://commons.wikimedia.org/wiki/File:Cast-Iron-Pan.jpg) | Public domain | Evan-Amos |
| bazaar/cupcake-tin | [Cupcake-tin.jpg](https://commons.wikimedia.org/wiki/File:Cupcake-tin.jpg) | Public domain | Evan-Amos |
| bazaar/fine-strainer | [Kitchen-Strainer.jpg](https://commons.wikimedia.org/wiki/File:Kitchen-Strainer.jpg) | Public domain | Evan-Amos |
| bazaar/pizza-wheel | [Pizza-slicer.jpg](https://commons.wikimedia.org/wiki/File:Pizza-slicer.jpg) | Public domain | Evan-Amos |
| bazaar/ice-cream-scoop | [Kitchen-Scooper-Large.jpg](https://commons.wikimedia.org/wiki/File:Kitchen-Scooper-Large.jpg) | Public domain | Evan-Amos |
| bazaar/lucky-bamboo | [Bamboo-houseplant.jpg](https://commons.wikimedia.org/wiki/File:Bamboo-houseplant.jpg) | Public domain | Evan-Amos |
| bazaar/orange-scissors | [Fiskars-scissors.jpg](https://commons.wikimedia.org/wiki/File:Fiskars-scissors.jpg) | Public domain | Evan-Amos |
| bazaar/tape-dispenser | [Tape-dispenser.jpg](https://commons.wikimedia.org/wiki/File:Tape-dispenser.jpg) | Public domain | Evan-Amos |
| bazaar/wooden-clipboard | [Wood-clipboard.jpg](https://commons.wikimedia.org/wiki/File:Wood-clipboard.jpg) | Public domain | Evan-Amos |
| bazaar/tomato-pincushion | [Pincushion-Tomato.jpg](https://commons.wikimedia.org/wiki/File:Pincushion-Tomato.jpg) | Public domain | Evan-Amos |
| bazaar/claw-hammer | [Claw-hammer.jpg](https://commons.wikimedia.org/wiki/File:Claw-hammer.jpg) | Public domain | Evan-Amos |
| bazaar/tape-measure | [Measuring-tape.jpg](https://commons.wikimedia.org/wiki/File:Measuring-tape.jpg) | Public domain | Evan-Amos |
| bazaar/hacksaw | [Tool-hacksaw.jpg](https://commons.wikimedia.org/wiki/File:Tool-hacksaw.jpg) | Public domain | Evan-Amos |
| bazaar/slip-pliers | [Tool-pliers.jpg](https://commons.wikimedia.org/wiki/File:Tool-pliers.jpg) | Public domain | Evan-Amos |
| bazaar/spirit-level | [Tool-level.jpg](https://commons.wikimedia.org/wiki/File:Tool-level.jpg) | Public domain | Evan-Amos |
| bazaar/shaving-set | [Shaving-Set.jpg](https://commons.wikimedia.org/wiki/File:Shaving-Set.jpg) | Public domain | Evan-Amos |
| bazaar/shaving-brush | [Shaving-Brush.jpg](https://commons.wikimedia.org/wiki/File:Shaving-Brush.jpg) | Public domain | Evan-Amos |
| bazaar/safety-razor | [Chrome-Safety-Razor.jpg](https://commons.wikimedia.org/wiki/File:Chrome-Safety-Razor.jpg) | Public domain | Evan-Amos |
| bazaar/tweezers-trio | [Tweezers-variety.jpg](https://commons.wikimedia.org/wiki/File:Tweezers-variety.jpg) | Public domain | Evan-Amos |
| bazaar/colouring-pencils | [Colored-Pencils.jpg](https://commons.wikimedia.org/wiki/File:Colored-Pencils.jpg) | Public domain | Evan-Amos |
| bazaar/yo-yo | [Yo-Yo-Plastic-Toy-Green.jpg](https://commons.wikimedia.org/wiki/File:Yo-Yo-Plastic-Toy-Green.jpg) | Public domain | Evan-Amos |
| bazaar/spiky-ball | [Koosh-Ball-TriColor.jpg](https://commons.wikimedia.org/wiki/File:Koosh-Ball-TriColor.jpg) | Public domain | Evan-Amos |
| bazaar/cardboard-viewer | [Google-Cardboard.jpg](https://commons.wikimedia.org/wiki/File:Google-Cardboard.jpg) | Public domain | Evan-Amos |
| bazaar/brown-boots | [Brown-Mens-Boots.jpg](https://commons.wikimedia.org/wiki/File:Brown-Mens-Boots.jpg) | Public domain | Evan-Amos |
| bazaar/black-belt | [Belt-clothing.jpg](https://commons.wikimedia.org/wiki/File:Belt-clothing.jpg) | Public domain | Evan-Amos |
| bazaar/head-torch | [LED-headlamp.jpg](https://commons.wikimedia.org/wiki/File:LED-headlamp.jpg) | Public domain | Evan-Amos |
| bazaar/pocket-compass | [Plastic-compass.jpg](https://commons.wikimedia.org/wiki/File:Plastic-compass.jpg) | Public domain | Evan-Amos |
| bazaar/thin-frames | [Reading-Glasses.jpg](https://commons.wikimedia.org/wiki/File:Reading-Glasses.jpg) | Public domain | Evan-Amos |
| bazaar/coffee-beans | [Coffee-Beans.jpg](https://commons.wikimedia.org/wiki/File:Coffee-Beans.jpg) | CC0 | Evan-Amos |
| bazaar/red-apples | [Honeycrisp-Apple.jpg](https://commons.wikimedia.org/wiki/File:Honeycrisp-Apple.jpg) | CC0 | Evan-Amos |
| bazaar/farm-eggs | [6-Pack-Chicken-Eggs.jpg](https://commons.wikimedia.org/wiki/File:6-Pack-Chicken-Eggs.jpg) | Public domain | Evan-Amos |
| bazaar/cherry-tomatoes | [Cherry-Tomatoes-in-Pack.jpg](https://commons.wikimedia.org/wiki/File:Cherry-Tomatoes-in-Pack.jpg) | CC0 | Evan-Amos |
| bazaar/lemons | [Whole-Lemon.jpg](https://commons.wikimedia.org/wiki/File:Whole-Lemon.jpg) | CC0 | Evan-Amos |
