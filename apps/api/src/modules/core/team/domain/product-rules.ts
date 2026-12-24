/**
 * The rules of what is made from a product's photos (docs/features/team-roles.md, Product shots
 * and 3D models): product shots, the Designer's, and a 3D model, the Product designer's (decided
 * 2026-12-24, the owner: every picture is the Designer's, and the Product designer makes only a
 * 3D model, when one is needed). What can be asked for, what an ask needs, and what the Designer
 * is told about shots. Always from the person's photos of the product, never from a description;
 * no plan gives this work. A 3D model is made twice: a cheap preview, then the full model once
 * the person approved the preview. Pure, so each rule is tested alone.
 */
import type { TaskMake as StoredMake } from "@/generated/prisma/client";
import { DESIGN_FORMAT_IDS } from "./design-rules";

/** What is made from the photos: pictures of the product in a setting, or a 3D model of it. */
export const PRODUCT_MAKES = ["shots", "model3d"] as const;
export type ProductMake = (typeof PRODUCT_MAKES)[number];
// The database keeps the same list as an enum: these fail to compile when one has a value the other lacks.
const everyStoredMake: readonly ProductMake[] = [] as StoredMake[];
const everyMakeStored: readonly StoredMake[] = [] as ProductMake[];
void everyStoredMake;
void everyMakeStored;

/** The actions' names in the ledger and the AI call records: one product shot, the picture a described product is modelled from, and a 3D model's preview and full file. */
export const PRODUCT_SHOT_ACTION = "team.product_shot";
export const PRODUCT_CONCEPT_ACTION = "team.product_concept";
export const PRODUCT_PREVIEW_ACTION = "team.product_preview";
export const PRODUCT_MODEL_ACTION = "team.product_model";

/** The most photos of the product one ask takes, and how many give a model enough to work from. The model in use may take fewer. */
export const PRODUCT_PHOTOS_MAX = 6;
export const PRODUCT_PHOTOS_RECOMMENDED = 4;
/** The largest seed a task is given: within what every 3D model that takes one accepts. */
export const PRODUCT_SEED_MAX = 65_535;

/** The shots one ask makes when the person names no number, and the most it makes: each is charged. */
export const PRODUCT_SHOTS_DEFAULT = 3;
export const PRODUCT_SHOTS_MAX = 4;
/** The longest note a person writes with an ask: the setting of the shots, or a word about the model. */
export const PRODUCT_NOTE_MAX = 300;

/** The picture types an image or 3D model is sent. */
export const PRODUCT_PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ProductPhotoType = (typeof PRODUCT_PHOTO_TYPES)[number];
export const isProductPhotoType = (type: string): type is ProductPhotoType => (PRODUCT_PHOTO_TYPES as readonly string[]).includes(type);

/**
 * Why an ask cannot be taken, or null. A product's picture is never made up (decided 2026-12-23,
 * the owner): shots and a 3D model both start from a photo of the product, its reference, so an
 * ask with no photo is refused. Shots also need to be told the setting.
 */
export function productAskProblem(make: ProductMake, note: string, photos: number): { field: "note" | "fileIds"; rule: "isNotEmpty" | "arrayMaxSize" } | null {
  if (photos === 0) return { field: "fileIds", rule: "isNotEmpty" };
  if (photos > PRODUCT_PHOTOS_MAX) return { field: "fileIds", rule: "arrayMaxSize" };
  return make === "shots" && note.trim() === "" ? { field: "note", rule: "isNotEmpty" } : null;
}

/** How many photos a page may offer for a model that takes `maxInputs`, and how many it recommends. */
export function photoLimits(maxInputs: number): { maxPhotos: number; recommendedPhotos: number } {
  const maxPhotos = Math.max(0, Math.min(PRODUCT_PHOTOS_MAX, maxInputs));
  return { maxPhotos, recommendedPhotos: Math.min(PRODUCT_PHOTOS_RECOMMENDED, maxPhotos) };
}

/**
 * What the image model draws from one photo before a 3D model is made: the product itself, cut
 * out of everything around it, so the model is of the product and not of the photo. `note` is
 * what the person asked to change when they asked for another preview.
 */
export const cleanPrompt = (note = ""): string =>
  [
    "The product in the photo, exactly as it is: the same shape, proportions, colours, materials, labels and details, seen from the same side.",
    "Remove everything that is not the product: the background, the surface it stands on, hands, people, props, packaging around it, shadows and reflections of the room.",
    "Show the whole product alone and in frame, centred on a plain white background, in even soft studio light, with clean, true colours and crisp surface detail. No hard shadows, no glare, no words added, no frame.",
    "Add nothing and invent no detail that the photo does not show.",
    ...(note.trim() ? [`The person asked for this change: ${note.trim()}`] : []),
  ].join("\n");

/**
 * What the image model draws when a 3D model is asked for in words: the described product alone,
 * the way a 3D model reads a photo best. The 3D model is then made from this picture, so the
 * preview and the full model show the same product.
 */
export const conceptPrompt = (described: string, note = ""): string =>
  `${described.trim()}${note.trim() ? `\n${note.trim()}` : ""}\nOne product alone, whole and in frame, seen from a three-quarter angle, centred on a plain white background, in even soft light with no hard shadows. No words, no people, no hands, no other objects, no frame.`;

/**
 * Where product shots start from (decided 2026-12-23, the owner, after a set of shots showed three
 * different products). A photo that shows the product as it is sold is the reference: every shot
 * is drawn straight from it, and nothing else is made. Only where there is no such reference (no
 * photo at all, or a photo of one item where a pack is sold) is the product drawn first, alone on
 * a plain ground, and every shot drawn from that one picture; it is then the set's first picture.
 * Either way the set shows one product, because every shot starts from the same picture.
 */
const PRODUCT_HEADING = /^#{1,6}\s*product\b[^:\n]*:?\s*(.*)$/i;

/** How the Designer said the product is sold (one item, or how many together and how), from its writing; empty when it said nothing. */
export function soldAs(writing: string): string {
  const lines = writing.replace(/\r\n/g, "\n").split("\n");
  const at = lines.findIndex((line) => PRODUCT_HEADING.test(line.trim()));
  if (at < 0) return "";
  const said = [PRODUCT_HEADING.exec(lines[at]!.trim())![1] ?? ""];
  for (const line of lines.slice(at + 1)) {
    if (/^#{1,6}\s/.test(line.trim())) break;
    said.push(line);
  }
  return said.join(" ").replace(/\s+/g, " ").trim().slice(0, 300);
}

/** The first words of the picture every shot is made from: how a set's first picture is known to be that one. */
export const PRODUCT_PICTURE_OPENING = "The product as it is sold, alone:";

/** What the image model draws first where there is no reference to start from: the product as it is sold, alone; from the person's photo of one item, or from words alone. */
export const productPicturePrompt = (sold: string, fromPhoto: boolean): string =>
  [
    `${PRODUCT_PICTURE_OPENING} ${sold || "one of it."}`,
    ...(fromPhoto
      ? [
          "It is the product in the photo, exactly as it is: the same shape, proportions, colours, materials, labels and details. Where several of one item are shown together, each is that same item, identical. Where the photos show different items of a set, each item appears exactly as its own photo shows it, and nothing appears that no photo shows.",
          "Remove everything that is not the product: the background, the surface, hands, people, props, shadows and reflections of the room.",
        ]
      : ["Seen from a three-quarter angle. No people, no hands, no other objects."]),
    "Whole and in frame, centred on a plain white background, in even soft studio light, with clean, true colours and crisp detail. No hard shadows, no glare, no words added, no frame.",
    "Add nothing and invent no detail that the photo does not show.",
  ].join("\n");

/**
 * Said to the Designer with every ask for product shots (roles.ts, SHOTS_INSTRUCTIONS). The image model is given the same photo
 * and keeps the product as it is, so the words describe everything around it.
 */
export const SHOTS_NOTE = [
  "You do not draw: you write what an image model draws from. The image model is given the photo of the product and keeps the product exactly as it is, so you describe what is around it: every word must be something it can show.",
  "The photo is the truth about the product. Never describe the product's own look (what it is, its container, colour, material or size), not even when the task does: the task's words about it may be wrong, and a description that differs from the photo makes the image model draw another product. Name it only as \"the product from the photo\".",
  "Each shot is drawn on its own, from the photo and its own description alone: the image model never sees the other shots. So every description stands by itself and opens with the sentence about the product from the photo; never write \"the same bottle\", \"as before\" or anything that leans on another shot. That one photo is what makes the set show one product.",
  "Several photos are either the same product seen from other sides, or the different items of a set: the task says which, and two photos of one product are never two products. Every photo is a reference, and nothing is shown that no photo shows.",
  "What you can make from the photos: the product they show, in any setting; several of that same product together when the task asks for a pack or a box of it (say how many, and how they are arranged); and, when the task asks for a set of different items and there is a photo of each, those items together, each exactly as its own photo shows it. What you cannot make: anything no photo shows (a bottle where the photo shows a can, an item of a set that has no photo), another colour, flavour or size of it, or packaging no photo shows. When the task asks for one of those, write no shot at all: answer with one or two plain sentences saying what the photos show and what photo is needed, and no picture heading.",
  "A photo that shows the product as it is sold is the reference: the shots are drawn straight from it, and you write only the shots. Only when the task asks for a pack, a box or a set that no single photo shows is a picture of it made first, from the photos, and every shot drawn from that picture; for that, and only that, open with this block:",
  "### Product:",
  "<one sentence. A pack or a box of one item: how many of the product from the photo and how they sit together, such as \"Nine of the product from the photo, standing in three rows of three, as one pack.\" A set of different items: one of each item from the photos and how they sit together, such as \"The three products from the photos, one of each, standing side by side as one set.\" Never an item, a box or a wrapping that no photo shows.>",
  "Write each shot as a block of its own, in exactly this shape:",
  "### Picture: | <format>",
  "<the description of the shot>",
  `<format> is one of: ${DESIGN_FORMAT_IDS.join(", ")} (square for a shop or feed picture, portrait for a feed post that fills more of the screen, tall for a story, wide for a banner). Use square when the task names no use.`,
  `Make ${String(PRODUCT_SHOTS_DEFAULT)} shots unless the task asks for another number, and never more than ${String(PRODUCT_SHOTS_MAX)}. The shots read as one set: the same style and light, and a different angle, distance or moment in each, so no two look alike.`,
  'Write the description in English whatever the brief\'s language, in 40 to 90 words of plain sentences, in this order: "The product from the photo, unchanged: the same shape, colours, label and proportions." (with a Product block, the photo is the picture made from it); then the setting the task asks for (the surface it stands on, what is around it, the background); the composition (framing, angle, where the product sits, the empty space left for text when the task asks for it); the light and the mood.',
  'Add nothing to the product itself and change nothing on it. Words on the picture: only words the task gives, exactly, in quotes; otherwise write "No words on the picture."',
  "Leave out: other brands, a logo you were not given, a real person's likeness, a price or claim that is not in the brief or the task, a watermark, a frame or a collage. Put notes for the person before the first shot, never inside one.",
].join("\n");
