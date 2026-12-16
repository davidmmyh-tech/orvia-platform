/**
 * The rules of the Product designer's work (docs/features/team-roles.md, The Product designer):
 * what it can be asked to make, what an ask needs, and what it is told about its shots. It is
 * asked directly by a person, from photos of the product or, for a 3D model, a description; no
 * plan gives it work. A 3D model is made twice: a cheap preview, then the full model once the
 * person approved the preview. Pure, so each rule is tested alone.
 */
import type { TaskMake as StoredMake } from "@/generated/prisma/client";
import { DESIGN_FORMAT_IDS } from "./design-rules";

/** What it makes: pictures of the product in a setting, or a 3D model of it. */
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
 * Why an ask cannot be taken, or null. Shots need the product's photos and to be told the
 * setting. A 3D model needs photos or, with none, the product described in the note.
 */
export function productAskProblem(make: ProductMake, note: string, photos: number): { field: "note" | "fileIds"; rule: "isNotEmpty" | "arrayMaxSize" } | null {
  if (photos > PRODUCT_PHOTOS_MAX) return { field: "fileIds", rule: "arrayMaxSize" };
  if (make === "shots" && photos === 0) return { field: "fileIds", rule: "isNotEmpty" };
  return note.trim() === "" && (make === "shots" || photos === 0) ? { field: "note", rule: "isNotEmpty" } : null;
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
 * Said to the Product designer with every ask for shots. The image model is given the same photo
 * and keeps the product as it is, so the words describe everything around it.
 */
export const SHOTS_NOTE = [
  "You do not draw: you write what an image model draws from. The image model is given the photo of the product and keeps the product exactly as it is, so you describe what is around it: every word must be something it can show.",
  "Write each shot as a block of its own, in exactly this shape:",
  "### Picture: | <format>",
  "<the description of the shot>",
  `<format> is one of: ${DESIGN_FORMAT_IDS.join(", ")} (square for a shop or feed picture, portrait for a feed post that fills more of the screen, tall for a story, wide for a banner). Use square when the task names no use.`,
  `Make ${String(PRODUCT_SHOTS_DEFAULT)} shots unless the task asks for another number, and never more than ${String(PRODUCT_SHOTS_MAX)}. The shots read as one set: the same style and light, and a different angle, distance or moment in each, so no two look alike.`,
  'Write the description in English whatever the brief\'s language, in 40 to 90 words of plain sentences, in this order: "The product from the photo, unchanged: the same shape, colours, label and proportions."; then the setting the task asks for (the surface it stands on, what is around it, the background); the composition (framing, angle, where the product sits, the empty space left for text when the task asks for it); the light and the mood.',
  'Add nothing to the product itself and change nothing on it. Words on the picture: only words the task gives, exactly, in quotes; otherwise write "No words on the picture."',
  "Leave out: other brands, a logo you were not given, a real person's likeness, a price or claim that is not in the brief or the task, a watermark, a frame or a collage. Put notes for the person before the first shot, never inside one.",
].join("\n");
