# The team's skills

Everything the marketing team knows how to make, and how, in one place. Written from the code; where the two differ, the code is right and this page is to be corrected. **Nothing here has been tried on real models yet.**

| Skill | Choices | Who does it | In the code |
| --- | --- | --- | --- |
| [Campaign looks](#1-campaign-looks) | 13 | Designer, Videographer | `campaign-styles.ts` |
| [Text and logo on a picture](#2-text-and-logo-on-a-picture) | 3 places, 9 post designs | Code, never a model | `picture-headline.ts`, `picture-marks.ts` |
| [One-shot videos](#3-one-shot-videos) | 12 | Videographer | `video-shots.ts` |
| [Longer videos and sound](#4-longer-videos-and-sound) | | Videographer | `video-rules.ts`, `video-sound-rules.ts` |
| [Kinds of post](#5-kinds-of-post) | 11 | Social manager | `post-kinds.ts` |
| [Campaign mixes](#6-campaign-mixes) | 5 | Team chat chooses | `post-kinds.ts` |
| [Writing a caption](#7-writing-a-caption) | 1 set of rules | Social manager | `post-kinds.ts` |
| [Product pictures and 3D models](#8-product-pictures-and-3d-models) | | Designer, Product designer | `docs/features/team-roles.md` |
| [Store and pages](#9-store-and-pages) | | Web designer, Store manager | `docs/features/sites/`, `docs/features/commerce/` |

The Team chat chooses among them and says so on the card or the plan. The person can change the choice before confirming.

## 1. Campaign looks

One look for a whole campaign, so its pictures and videos are one set. Each fixes the light, the setting, the colours, the lens and the finish; the brand's own colours stay. With none chosen, it is Natural daylight.

| Look | Arabic | What it is | Good for | Post designs, tone |
| --- | --- | --- | --- | --- |
| **Natural daylight** `natural` | ضوء نهار طبيعي | Soft window light, wood and linen | Everyday products, food, home, family; honest and warm | Wave, arch, frame; calm |
| **Clean studio** `minimal` | استوديو نضيف | One thing, a plain ground, lots of space | Premium, skincare, technology, one sharp idea; calm | Arch, frame, circle; elite, pale |
| **Bold colour** `bold` | ألوان جريئة | Strong flat colours, sharp shadows | Sales, launches, snacks, drinks, young audiences; loud and playful | Slant, podium, words first, full picture, circle; loud |
| **Dark and dramatic** `dark` | غامق ودرامي | One warm light, deep shadows | Perfume, coffee, watches, luxury, evening; dramatic | Arch, full picture, frame; elite, night |
| **Golden hour** `golden` | وقت الغروب | Low sun, outdoors, warm glow | Summer, travel, outdoors, fashion, feelings; hopeful | Wave, circle, arch; calm |
| **Magazine** `editorial` | مجلة | Composed, muted, lots of taste | Fashion, beauty, design, a brand with taste; confident | Frame, cut corners, arch; elite, pale |
| **Retro film** `retro` | فيلم قديم | Seventies colours, flash and grain | Nostalgia, soft drinks, sweets, music, humour | Circle, words first, arch, wave; loud |
| **City night** `night` | المدينة بالليل | Glowing lights, wet streets | Energy, delivery, nightlife, games, streetwear; fast | Full picture, slant, cut corners; tech, night |
| **Futuristic** `tech` | مستقبلي | A dark set, thin lines of light, glass and metal | Electronics, gadgets, phones, computers, apps, games; precise | Cut corners, full picture, podium; tech, night |
| **Fresh and icy** `fresh` | منعش ومتلج | Water drops, ice, bright cool light | Cold drinks, fruit, cosmetics, cleaning, summer offers; crisp | Wave, podium, circle; loud |
| **Paper craft** `paper` | ورق مقصوص | A small set made of cut paper | Services, children, schools, ideas and offers with no product to show; friendly | Arch, wave, frame; calm |
| **Handmade** `craft` | شغل إيد | Clay, linen, worn wood, earth tones | Handmade, organic, bakery, coffee, home and local making; close | Frame, arch, wave; calm, pale |
| **Festive** `festive` | احتفالي | Small warm lights, ribbons, gold | Seasons, gifts, holidays, new year, celebrations; joyful | Arch, words first, full picture, circle; loud |

## 2. Text and logo on a picture

Drawn by our own code in the brand's fonts and colours, so no model ever draws the letters.

- **Three places:** a designed post (the usual one), a band across the bottom, or a card in the corner.
- **A designed post** has one of nine designs, picked by the Team chat for each picture or by the person: slanted panel, soft wave, arch window, round window, framed picture, cut corners, full picture, on a podium, and words first (no product: a large headline on a backdrop decorated for the occasion). Its colours are the identity's only, with a fine grain on the ground (not on the futuristic tone, except the full picture design).
- **What can go on:** the product's name, the price, the offer, one free line of up to 60 characters, the store's address, WhatsApp, the phone and the business's address. Only the headline is needed. The logo is on every campaign picture, on a white plate. A missing value is left off and said, never made up.
- **Numbers** are a sign on a disc and the number, with no word.
- **Layout:** one margin all round, one large headline of 2 to 6 words, and at most two more items.
- **Tall pictures:** the top 14% and the bottom 20% stay free for the app's own buttons.

## 3. One-shot videos

One scene, one unbroken shot, one movement, 5 seconds: the simple video for a reel or a story. The product stands still; the camera, the light or the setting moves.

| Shot | Arabic | What happens | Good for | Can loop |
| --- | --- | --- | --- | --- |
| **Slow push in** `push` | قرب بالراحة | Starts wide, ends close | Any product; a launch, one clear message | No |
| **Slow pull back** `pull` | رجوع بالراحة | Starts close, shows the place | Showing where a product belongs: a table, a room, a gift among others | No |
| **Around the front** `arc` | لفّة قدّام المنتج | A short curve, background sliding | A product with a shape worth seeing: bottles, shoes, bags, devices | No |
| **Rising up** `rise` | طلوع لفوق | From the table up to the product | Tall products and a proud first look: bottles, boxes, lamps | No |
| **Sideways slide** `slide` | حركة بالجنب | Near things pass, depth behind | A set or a row of things, a shelf, a counter; calm and rich | No |
| **From above** `overhead` | من فوق | Laid out flat, turning slowly | Food, a set laid out, a gift box, small things | No |
| **Passing light** `light` | نور بيعدّي | Light glides over glass and metal | Glass, metal, jewellery, perfume, technology; premium | Yes |
| **Rising steam** `steam` | بخار طالع | For hot food and drinks | Hot food and drinks: coffee, tea, bread, soup | Yes |
| **Ice cold** `cold` | ساقع | Drops sliding, cold mist | Cold drinks, ice cream, anything fresh or chilled | Yes |
| **Light breeze** `breeze` | هوا خفيف | Leaf shadows and soft fabric | Skincare, fashion, fabric, home, natural products; soft | Yes |
| **Falling pieces** `settle` | حاجات بتنزل | Petals or paper, for an occasion | An occasion, a gift, an offer to celebrate | No |
| **Phone style** `held` | زي الموبايل | Natural, as a customer films it | Everyday, honest, as a customer would film it; home and local businesses | No |

## 4. Longer videos and sound

- **Scenes:** up to 6 pictures brought to life and 3 product scenes in one video, tall, square or wide. Each scene may have its own shot.
- **End card:** 3 seconds with the logo, the offer or how to reach the business.
- **Music:** light, instrumental and original, on unless the person says no or the video loops. It uses the default music model unless staff chose another.
- **Voiceover:** off unless asked for; the person's own words, or written to the video's length, in Egyptian Arabic when it is Arabic. It uses the default speech model unless staff chose another.
- **Film for a store page:** played by the visitor's scroll (the Premiere template).
- **Four rules, always:** no people, realistic, the product is the subject, and its look is never invented.

## 5. Kinds of post

| Kind | What it does | Opens with |
| --- | --- | --- |
| `tease` | Says that something is coming, and one true detail of it, without naming it. Asks for nothing but attention. | The detail itself, said plainly |
| `new` | Says what is new, what it is and who it is for, and how to get it. | The new thing by its name, with the one reason to care |
| `show` | Shows one product through one detail: what it is made of, how it feels, what is in it, how it is used. One detail, not a list. | That detail, as someone holding it would say it |
| `scene` | Puts the product in one real moment of the customer's day, and lets the moment sell it. | The moment: the hour, the place, what is going on |
| `tip` | Teaches one useful thing the reader can do today, even if they buy nothing. The product comes in at the end at most. | The thing they will be able to do, or the mistake it saves them |
| `worry` | Takes one thing that stops people from buying (whether it is original, whether it looks like its picture, the size, sending it back, how to pay, the delivery) and answers it with a fact. | The worry, in the customer's own words |
| `choose` | Helps the reader pick between two or three of the business's things, and says plainly who each one suits. | The choice they are stuck on |
| `made` | Tells how it is made, or who makes it and why, in one short true story from the brief. | One concrete moment or step of the making |
| `ask` | Asks one easy question that has something to do with the product and that people enjoy answering in a word or two. | The question |
| `offer` | Says the offer whole: what, how much, on what, until when, and how to get it. Everything needed to decide is in the post. | The offer itself, with its number |
| `last` | Reminds that the offer or the date is near its end, for people who already know of it. Short. | The day or the date it ends, as the task gives it |

A kind whose facts are missing is written as another, never made up.

## 6. Campaign mixes

A mix decides the kind of each post, in order, so a campaign does not say the same thing over and over. In a campaign of five posts or more, offers and last reminders are never more than half.

| Mix | Arabic | Good for | With 5 posts |
| --- | --- | --- | --- |
| **Steady month** `steady` | شهر عادي | A normal month, no occasion and no offer: staying present and wanted | show, tip, scene, worry, ask |
| **Something new** `launch` | حاجة جديدة | Something new: a product, a collection, a branch, a service | tease, new, show, scene, worry |
| **An offer** `sale` | عرض | A real offer with its terms: a discount, a bundle, free delivery | offer, show, worry, choose, last |
| **An occasion** `season` | مناسبة | An occasion with a date: Ramadan, Eid, Mother's Day, back to school, winter | scene, choose, offer, tip, last |
| **Getting known** `hello` | الناس تعرفك | A new business, or one people do not know yet: who it is and why to trust it | made, show, worry, scene, choose |

What the person said of a post stands over the mix.

## 7. Writing a caption

The brief's voice stands over all of this.

- **First line:** one short sentence under 120 characters, specific, complete in itself. Never a greeting or the business's name.
- **Body:** one idea, useful facts, one concrete detail over three adjectives. The price, and what proves the quality, are not hidden when they are known.
- **Ending:** one small, easy step, different from post to post.
- **Channels:**

| Channel | Length and manner | Hashtags |
| --- | --- | --- |
| Instagram | A strong first line, then 2 to 5 short lines | 3 to 5, never more |
| Facebook | Fuller, with how to order, delivery and where | None, or 1 to 2 |
| TikTok | 1 or 2 lines that add to the video | 2 to 4 |
| LinkedIn | Plain and informative, for people at work | At most 3 |

- **Arabic:** spoken Egyptian, written in Arabic from the start. Never phrases of translated advertising, such as "لا تفوّت الفرصة", "اكتشف" or "نقدم لكم".
- **Never:** machine-sounding patterns ("not X, it's Y", an emoji on each line), begging for comments, or an invented customer, review, shortage or deadline.

## 8. Product pictures and 3D models

- **Product shots:** the Designer makes up to 4 square pictures from a real photo of the product. With no photo the ask is refused.
- **Pictures with no product photo:** a campaign's or a store's pictures are then generic, in the brand's identity, matching the occasion when there is one, and never show a product. A campaign's also carry the logo.
- **Several products in one picture:** up to 5 together, each drawn from its own photo, when the person wants them so. One with no photo is left out and said.
- **3D model:** the Product designer makes a preview from the photos, then the full model once a person approves it.

## 9. Store and pages

- **Store design:** the Web designer fills a store's template: its words, sections and look.
- **Pages:** the Web designer writes a campaign's landing page or any page of the store; only a person publishes it. Each is one of six kinds (`page-kinds.ts`), which gives its sections in order: an offer, something new, several products, an occasion, the business's story, questions and answers. A section with no fact for it is left out. How a page is written is `PAGE_CRAFT` in the same file. More in [custom-pages.md](features/sites/custom-pages.md) (The kinds of page).
- **Products:** the Store manager turns the person's words and photos into a product ready to approve. Prices and stock are only the numbers the person wrote.

The page kinds and their craft are our own judgment; none of this was part of the review of public skills below.

## Where the methods come from

Public skills were read and only their method was taken, rewritten for our rules. All are under the MIT licence.

| Source | Used for |
| --- | --- |
| [social-post-designer](https://github.com/sakibworkspace/social-post-designer-skill) | Looks, layout |
| [marketingskills](https://github.com/coreyhaines31/marketingskills) | Looks, layout, captions |
| [social-media-skills](https://github.com/charlie947/social-media-skills) | Captions, mixes |
| [seedance-skills](https://github.com/LeoYeAI/seedance-skills) | Shots |
| [cinematic-video-prompt-skill](https://github.com/Rylaispirit/cinematic-video-prompt-skill) | Shots |

What was checked on the web, and what is only our judgment, is in [posts-and-calendar.md](features/posts-and-calendar.md) (How posts are written) and [videos.md](features/videos.md) (Rules).

## Not covered yet

- Carousels, story sets, polls and long videos.
- People, faces, hands or filmed footage in videos.
- A review of public skills for landing pages and product descriptions.
- A test on real models, and an Egyptian reader's check of the Arabic.

## Adding one

A look, a shot, a kind of post or of page, or a mix is one entry in its file above; a look, a shot, a kind of page or a mix also needs its name in the dashboard (`apps/dashboard/src/modules/team/messages.ts`), in English and Egyptian Arabic. Then add its row here.
