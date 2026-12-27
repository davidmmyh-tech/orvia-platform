# The sample stores' pictures

The pictures each template's sample store shows (docs/features/sites/demo.md), kept here in the sizes a store's public copies have (`DEMO_PICTURE_FILES` in `src/kit/demo.ts`). Every photo is from Wikimedia Commons under CC0 or in the public domain, so it may be used, also commercially, with no credit; its source is kept here all the same. The logos are drawn for the samples (`<template>/logo/logo.svg`); the logo's other files are made from it.

Horizon's opening (`hero-sky`, `hero-moon`, `hero-dunes`) was made for Orvistra on 2026-12-22 with an image model through our provider account (FLUX.2 [pro]; the moon generated on black and keyed by its light, the dunes on white with the background removed, then graded to night and laid out as one 1920 × 1200 composition: the moon whole in the middle, the dunes' ridge near 60%). Its About picture (`about`, the oasis before dawn) was made the same way and day, one 1920 × 1200 picture cut to 1600 × 1000. Its other pictures (the bottles and the logo) are drawn from numbers by `scripts/horizon-pictures.mjs`. All of them are ours and need no credit.

Showcase's pictures and its 3D model are drawn by our own scripts, from numbers, so they are ours and need no credit: `scripts/sample-model.mjs` makes the model (`showcase/model/model.glb`) and `scripts/sample-pictures.mjs` takes every other picture of the sample from it, and draws its logo.

Premiere's lantern is our own: a lantern that does not exist, modelled in code by us, whose four pictures (`lantern-lit`, `lantern-closed`, `lantern-parts`, `lantern-close`) are renders of that model and stand for the product's photos. Its film (`film` for a wide screen, `film-tall` for a phone) was made for Orvistra on 2026-12-26 through our provider account, the way a store's is: the key moments drawn from those pictures with an image model (Nano Banana Pro), the movement between them with a video model (Kling O3 Pro), then played forward and back, faded to the lit moment and written with every picture whole. `lit-wide` is that last moment. The logo is drawn by us. All of them are ours and need no credit. The wide film was then drawn back by us, so the lantern keeps clear space above and below it on every screen.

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
