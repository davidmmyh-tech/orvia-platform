import { POST_LAYOUT_DEFAULT, type PostDesign, type PostLayout } from "@/modules/core/files/files.module";

/**
 * The looks a campaign can have (docs/features/plan-and-tasks.md, The look): one is chosen for the
 * whole campaign, and its words go, the same every time, with every picture, every still and every
 * clip made for it. The roles write what is shown; how it looks is said here once, by code, so it
 * cannot drift from one piece to the next. Every look is something a camera could take in a real
 * place or a studio, because the same look is worn by the campaign's videos (VIDEO_RULES), and none
 * says anything of the product itself. Pure.
 */
export interface CampaignStyleWords {
  /** What it is good for: told to the Team chat, which chooses. */
  fits: string;
  /** The light first, then the setting and its materials, the colours, the lens and the finish: told to the image model as it is. */
  look: string;
  /** How a clip in this look moves: told to the video model as it is. */
  moves: string;
}

export const CAMPAIGN_STYLES = {
  natural: {
    fits: "everyday products, food, home, family; honest and warm",
    look: "Soft daylight from a large window on the left, gentle shadows falling to the right. A lived-in, tidy place: light wood, linen, plain ceramic, a little green. Warm whites and natural tones, with the brand's colour in one or two small things. Eye level, a normal lens, the background softly out of focus. Clean, true colours, medium contrast.",
    moves: "The daylight shifts very slightly, as when a thin curtain stirs. The camera eases slowly forward.",
  },
  minimal: {
    fits: "premium, skincare, technology, one sharp idea; calm",
    look: "Large, soft, even studio light from above, one faint shadow under the subject. A seamless, plain backdrop and floor in one pale neutral, one simple block or plinth at most. Two tones and one small accent in the brand's colour. Straight on, a long lens, the subject centred with at least half of the frame left empty. Smooth, matte, very clean finish.",
    moves: "Almost still: a slow, straight push in, the soft shadow barely moving.",
  },
  bold: {
    fits: "sales, launches, snacks, drinks, young audiences; loud and playful",
    look: "Hard, bright studio flash from the upper left, crisp dark-edged shadows. A seamless backdrop and floor in one saturated flat colour, the brand's main one, with simple solid shapes in one contrasting colour. Two or three strong flat colours and nothing in between. A slightly low angle, everything sharp from front to back. High saturation, high contrast, a glossy finish.",
    moves: "A hard shadow slides steadily across the backdrop, then settles. The camera makes one short, confident move.",
  },
  dark: {
    fits: "perfume, coffee, watches, luxury, evening; dramatic",
    look: "One narrow, warm light from behind and to the side that draws the edges, the rest falling into deep shadow. A dark setting: black stone, smoked glass, dark wood, a trace of haze. Near-black tones with one glowing accent in the brand's colour. A low angle, a long lens, a shallow focus. Deep blacks, rich contrast, fine detail in the highlights.",
    moves: "The narrow light travels slowly along the edges, and thin haze drifts behind. The camera glides a little sideways.",
  },
  golden: {
    fits: "summer, travel, outdoors, fashion, feelings; hopeful",
    look: "Low sun just before sunset from behind and to the right, long soft shadows and a light glow at the edges. Outdoors in open space: sand, dry grass, a sunlit wall or a balcony. Honey, amber and soft terracotta, with the brand's colour in one thing. Eye level or a little lower, a long lens, a creamy blurred background with round points of light. Warm, slightly soft, gentle contrast.",
    moves: "Sunlight flickers through leaves and a light breeze moves what is soft. The camera drifts slowly sideways.",
  },
  editorial: {
    fits: "fashion, beauty, design, a brand with taste; confident",
    look: "Clear, directional daylight as from one high window, defined but soft-edged shadows. A composed set: plaster, folded fabric, one sculptural thing, placed off centre with purpose. A restrained palette of three muted tones, the brand's colour the strongest of them. An unexpected crop or a view from above, a normal lens, wide margins of empty space. Fine grain, low saturation, a printed-page finish.",
    moves: "Fabric or a shadow moves once, unhurried. The camera holds still, or tilts very slightly.",
  },
  retro: {
    fits: "nostalgia, soft drinks, sweets, music, humour",
    look: "Direct on-camera flash mixed with warm indoor light, short shadows close behind things. A place from the nineteen-seventies or eighties: patterned tiles, coloured plastic, wood veneer, chequered cloth. Mustard, burnt orange, cream and teal, with the brand's colour among them. Eye level, a slightly wide lens. Faded blacks, visible film grain, a warm cast, soft corners.",
    moves: "A slight, natural sway as of a camera held by hand, with film grain alive over the picture.",
  },
  night: {
    fits: "energy, delivery, nightlife, games, streetwear; fast",
    look: "Coloured light from signs outside the frame, one cool side and one warm side, wet surfaces that mirror it. A city street or counter at night, with shop lights far out of focus and no readable sign. Deep blue and black with two glowing colours, one of them the brand's. A low angle, a fast lens, large blurred points of light. Strong contrast, clean blacks, saturated glow.",
    moves: "Reflections ripple on the wet surface and distant lights blink softly. The camera slides slowly past.",
  },
  tech: {
    fits: "electronics, gadgets, phones, computers, apps, games; futuristic and precise",
    look: "Cool, crisp light from two thin strips, one on each side, that draws a bright line along every edge, with a soft glow from behind. A dark studio: a glossy black surface that mirrors the subject faintly, a deep blue-black backdrop falling into shadow, a trace of fine mist low down. Blue-black and graphite with one luminous accent in the brand's colour. A low, straight angle, a long lens, everything sharp. Clean, cold, high contrast, a polished finish with exact reflections.",
    moves: "A thin line of light travels slowly along an edge and the reflection follows it. The camera moves in a slow, exact arc.",
  },
  fresh: {
    fits: "cold drinks, fruit, cosmetics, cleaning, summer offers; crisp",
    look: "Bright, cool light from behind and above that shines through water, ice and glass. A clean, pale surface with water drops, crushed ice, ripples and fresh leaves or fruit around the subject. White, icy blue and clear green, with the brand's colour as the one strong note. Close, a macro lens, crisp drops in front and a pale blurred background. Very bright, clear, fine contrast.",
    moves: "Drops slide slowly down and a light ripple crosses the water. The camera moves in very gently.",
  },
  paper: {
    fits: "services, children, schools, ideas and offers with no product to show; friendly",
    look: "Soft light from the upper left that gives each layer a small, clear shadow. A handmade miniature set photographed on a table: layered cut paper and card with visible fibres and clean edges. Four flat, cheerful colours led by the brand's main one, on a pale paper ground. Straight on or from slightly above, everything sharp. Matte, tactile, evenly lit.",
    moves: "One or two paper layers slide a little, in small steps, and stop. The camera stays still.",
  },
  craft: {
    fits: "handmade, organic, bakery, coffee, home and local making; close",
    look: "Side light from a small window in a workshop, soft shadows that show every texture. Raw materials close by: clay, unbleached linen, worn wood, stone, flour or dried plants. Earth tones, from sand to deep brown and olive, with the brand's colour in one piece. From above at an angle, a normal lens, a shallow focus on texture. Matte, a little grain, warm and low in saturation.",
    moves: "Fine dust or steam drifts through the side light. The camera moves slowly over the surface.",
  },
  festive: {
    fits: "seasons, gifts, holidays, new year, celebrations; joyful",
    look: "Many small, warm lights behind the subject and one soft, warm light on it. A table or a corner set for a celebration: ribbon, wrapped boxes, glass, evergreen or gold details, chosen for the occasion described. Deep rich tones with gold points of light and the brand's colour in the wrapping. Eye level, a long lens, a background of round glowing lights. Warm, rich, a soft sparkle.",
    moves: "The small lights behind twinkle gently and a ribbon end stirs. The camera eases slowly forward.",
  },
} as const satisfies Record<string, CampaignStyleWords>;

/**
 * How each look lays a post out (docs/features/ai-media.md, A designed post): the designs its
 * pictures take in turn, how loud they are drawn, and what the words stand on. The designs suit
 * what the look is for: bursts and thick shapes where it sells loudly, hairlines and light letters
 * where it is elite, bright lines on a dark ground for technology. The fonts and colours stay the
 * brand's own.
 */
const LAYOUTS: Record<keyof typeof CAMPAIGN_STYLES, PostLayout> = {
  natural: { designs: ["wave", "arch", "frame"], tone: "calm", ground: "main", align: "start", bold: true, caps: false },
  minimal: { designs: ["arch", "frame", "circle"], tone: "elite", ground: "pale", align: "centre", bold: false, caps: true },
  bold: { designs: ["slant", "podium", "stage", "circle"], tone: "loud", ground: "main", align: "start", bold: true, caps: true },
  dark: { designs: ["arch", "stage", "frame"], tone: "elite", ground: "night", align: "centre", bold: false, caps: true },
  golden: { designs: ["wave", "circle", "arch"], tone: "calm", ground: "main", align: "centre", bold: true, caps: false },
  editorial: { designs: ["frame", "cut", "arch"], tone: "elite", ground: "pale", align: "start", bold: false, caps: true },
  retro: { designs: ["circle", "arch", "wave"], tone: "loud", ground: "main", align: "centre", bold: true, caps: false },
  night: { designs: ["stage", "slant", "cut"], tone: "tech", ground: "night", align: "start", bold: true, caps: true },
  tech: { designs: ["cut", "stage", "podium"], tone: "tech", ground: "night", align: "start", bold: true, caps: false },
  fresh: { designs: ["wave", "podium", "circle"], tone: "loud", ground: "main", align: "start", bold: true, caps: false },
  paper: { designs: ["arch", "wave", "frame"], tone: "calm", ground: "main", align: "centre", bold: true, caps: false },
  craft: { designs: ["frame", "arch", "wave"], tone: "calm", ground: "pale", align: "start", bold: true, caps: false },
  festive: { designs: ["arch", "stage", "circle"], tone: "loud", ground: "main", align: "centre", bold: true, caps: false },
};
/** The layout of a look; the default for work with none. */
export const layoutOf = (style: CampaignStyle | null): PostLayout => (style ? LAYOUTS[style] : POST_LAYOUT_DEFAULT);
/** The design every campaign's first picture takes: a post of words that says the campaign's idea, with no product. */
export const CAMPAIGN_OPENING: PostDesign = "type";
/** A campaign's layout: its look's, opened by a post of words. Work outside a campaign has no opening post. */
export const campaignLayout = (style: CampaignStyle | null): PostLayout => ({ ...layoutOf(style), opening: CAMPAIGN_OPENING });

/**
 * What an image model is told for the picture of a designed post: the picture is cut to a window
 * of the layout, so the subject keeps to the middle and nothing that matters is at an edge, and
 * the words, the logo and every shape are added afterwards by code.
 */
export const POST_ART =
  "Composition: this is the picture of an advertisement that a designer lays out afterwards, in a window that crops its edges. One subject is the hero: whole, sharp and centred, and lit to stand out from what is behind it. The camera stands back: the subject, with whatever it rests on, takes no more than half the frame's width and half its height, with clear setting above it and under it, each at least a fifth of the frame's height, and no part of it comes near an edge, however close the description above asks to be. The setting continues plainly to all four edges with nothing that matters there: no second subject, no cut-off thing, no border. Make it striking, as an art director would: one clear idea, depth, and a little drama in the light. Draw no letters, no numbers and no empty frame, sign, badge or button.";

/**
 * What an image model is told for a post whose picture is the whole of it (the `stage` design):
 * the subject in the middle, with the part above it and the part under it left plain, where the
 * headline and the rest are written afterwards.
 */
export const STAGE_ART = `${POST_ART} The upper and the lower edges of this picture melt into a plain colour, with the headline above it and the price under it: keep the top and the bottom of the frame to the setting's own plain ground, and the subject solid, crisp and lit from the front, with no haze, smoke or glow over it.`;

/**
 * What an image model is told with a designed post drawn from a person's photos of the product. A
 * photo taken by phone seldom fits a layout as it is (its angle, its light, its table), so the
 * product is taken from it and placed for the post; the product itself never changes.
 */
export const PHOTO_TO_POST =
  "The reference photos may be a person's own snapshots, taken by phone at any angle, in poor light, on a table or in a hand. Take only the product from them and place it for this advertisement: lifted out of its own background, whole, standing or lying as it really would, turned to the angle that shows it best in this composition, at its true proportions, sharp even where the photo is soft, and lit by this scene's light with a matching shadow or reflection under it. Its shape, parts, colours, material, label and every printed word and mark stay exactly as in the photos. Nothing else of the photos is kept: no table, hand, room, wall, flash glare, date stamp or clutter.";

/** The composition a design's picture is asked in. */
/** What an image model is told for a podium: the product on a white stand against the brand's own colour, which the post's ground continues. It stands over the look's setting. */
export const PODIUM_ART = `${STAGE_ART} For this picture the setting is a studio one, whatever setting is described above: the subject rests on a low round matte white podium, tilted a little where that shows it better, against a plain seamless backdrop of the brand's main colour given above, even and unbroken from edge to edge, with a soft shadow on the podium and nothing else in the frame.`;

/**
 * What an image model is told for a post of words: a decorated backdrop with nothing in its
 * middle, where the headline is written on a patch afterwards. An occasion the description names
 * is shown by its own signs, at the edges. It stands over the look's setting and over any subject
 * the description asks for.
 */
export const TYPE_ART =
  "Composition: this picture is the backdrop of an advertisement made of words, which a designer writes over its middle afterwards. It shows no product and has no subject, whatever the description above asks to show: keep only the occasion and the mood it names. A flat, even ground of exactly the brand's main colour given above fills the whole frame, and the upper three quarters of the frame are that ground and nothing else: the top corners stay empty, where a logo is put afterwards. The decoration is elegant, as on a designer's poster, and keeps to the bottom of the frame: a composed group of flat shapes rising from the bottom edge, tallest in the two bottom corners and low in the middle, in the brand's accent colour, in white and in a lighter and a darker shade of the main colour, none reaching higher than a quarter of the frame. With no occasion named they are plain graphic shapes: a quarter circle, a ring, a small grid of dots, one bold diagonal band. When the description names an occasion or a season, they are its own true signs instead, a few and large, drawn flat and standing on the bottom edge: for Ramadan lanterns, a crescent, stars and a skyline of domes; for Eid a crescent, stars and ribbons; for Christmas a pine branch, baubles and snowflakes; for Mother's Day flowers; for a sale tags and a burst. No frame or border round the picture, no pattern across it, no texture, no scatter of small bits. Flat vector poster art with clean edges, not a photograph, with no depth, no gradients and no shadows. Draw no letters, no numbers and no empty frame, sign, badge or button.";

/** What an image model is told for a slant and a wave, whose panel is laid over the lower edge of the picture: the subject and what it stands on end above it. */
export const PANEL_ART = `${POST_ART} The lower quarter of this picture is covered by a coloured panel afterwards: the subject, whole, with the foot of whatever it stands on, sits in the upper three quarters of the frame, and the lower quarter shows only the surface it stands on, running on plainly.`;

export const artFor = (design: PostDesign): string => (design === "type" ? TYPE_ART : design === "podium" ? PODIUM_ART : design === "stage" ? STAGE_ART : design === "slant" || design === "wave" ? PANEL_ART : POST_ART);

export type CampaignStyle = keyof typeof CAMPAIGN_STYLES;
export const CAMPAIGN_STYLE_IDS = Object.keys(CAMPAIGN_STYLES) as CampaignStyle[];
/** The look of a campaign whose plan names none. */
export const CAMPAIGN_STYLE_DEFAULT: CampaignStyle = "natural";

/** The look written or stored, or null when it is none of ours (a plan from before looks holds ""). */
export const styleOf = (written: unknown): CampaignStyle | null => {
  const id = typeof written === "string" ? written.trim().toLowerCase() : "";
  return Object.hasOwn(CAMPAIGN_STYLES, id) ? (id as CampaignStyle) : null;
};

/** Said with a plan or a campaign: the look, chosen once for all of its work. */
export const STYLE_SHAPE = `"style" is the look of the whole campaign, always given: one of ${CAMPAIGN_STYLE_IDS.map((id) => `"${id}" (${CAMPAIGN_STYLES[id].fits})`).join(", ")}. Every picture and video of the campaign is made in it, so they look like one set. Choose the one that suits the product, the audience and the occasion, not the first; the brand's own colours are kept in all of them. When the person describes a look, choose the closest and say which. A picture's or a scene's brief says what is shown, and never another light, lens or finish. Say the look you chose in your answer, in plain words and never by its id. A task added to a campaign, or changing it, keeps the campaign's look unless the person asks for another.`;

/** The brand's colours, by role, as the brand kit holds them. */
export type StyleColors = ReadonlyArray<{ role?: string | null; hex: string }>;
const colorsLine = (colors: StyleColors): string => {
  const said = ["main", "accent"].flatMap((role) => colors.filter((color) => color.role === role).slice(0, 1).map((color) => `${role} ${color.hex}`));
  return said.length > 0 ? ` The brand's colours, for the setting only: ${said.join(", ")}.` : "";
};

/** Said to the Designer, the Videographer and the Web designer of a campaign with a look: what is added to their words, so theirs do not fight it. */
export const styleNote = (style: CampaignStyle): string =>
  `[The campaign's look]\n${CAMPAIGN_STYLES[style].look}\nEvery picture and video of this campaign has this one look, in place of the store's. It is added, word for word, to each picture you describe: choose settings and things that belong in it, vary what is shown and how it is framed, and write no other light, colour mood, lens or finish. Only when the person asked for another look in one picture, say so in that picture's description.`;

/** What an image model is sent for a picture of a campaign: what the role wrote, then the campaign's look, the same words for all of them. */
export const styledPrompt = (prompt: string, style: CampaignStyle | null, colors: StyleColors = []): string =>
  style === null
    ? prompt
    : `${prompt}\n\nThe look, the same in every picture of this set: ${CAMPAIGN_STYLES[style].look}${colorsLine(colors)} This look is the light, the setting and the finish around the subject. A product given in a photo keeps its own colours, label and shape exactly. Where the description above asks for another look, follow the description.`;

/** What a video model is told after a clip's own line, for a campaign's video: it keeps its first picture's look, and moves as the others do. `shot`: its movement was chosen (video-shots.ts), and the look's own is left out so the two never fight. */
export const styledMovement = (line: string, style: CampaignStyle | null, shot = false): string =>
  style === null
    ? line
    : shot
      ? `${line}\nThe colours, the contrast and the grain stay those of the first picture from beginning to end. Move only what is already in the picture.`
      : `${line}\nThe light, the colours, the contrast and the grain stay those of the first picture from beginning to end. The pace of every clip of this set: ${CAMPAIGN_STYLES[style].moves} Move only what is already in the picture.`;
