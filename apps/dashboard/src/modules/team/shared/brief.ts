/**
 * What was decided for a task (plan-and-tasks.md, Briefs): how many posts a Social manager's task writes, the pictures of a Designer's task, the
 * storyboard of a Videographer's, the purpose and sections of a Web designer's page. The shapes
 * are the API's (`TaskBriefDto`); the bounds mirror its `task-brief-rules.ts` (`DIRECTION_MAX`,
 * `BRIEF_LINE_MAX`, `PAGE_SECTIONS_MAX`, `PICTURE_SCENES_MAX`, `PRODUCT_SCENES_MAX`) and
 * `design-rules.ts` (`DESIGN_MAX_PICTURES`), which check again. A video's sound mirrors
 * `video-sound-rules.ts` (`defaultSound`, `MUSIC_MOOD_MAX`, `scriptMax`). What is put on a piece
 * mirrors `put-on-rules.ts` (`readVideoOn`, `readPictureOn`, `ON_TEXT_MAX`, `videoSeconds`). Pure.
 */
import type { components } from "@orvistra/api-client";

export type TaskBrief = components["schemas"]["TaskBriefDto"];
export type PictureBrief = components["schemas"]["PictureBriefDto"];
export type PictureProduct = components["schemas"]["PictureProductDto"];
export type Storyboard = components["schemas"]["StoryboardDto"];
export type SceneBrief = components["schemas"]["SceneBriefDto"];
export type PageBrief = components["schemas"]["PageBriefDto"];
export type VideoShape = components["schemas"]["VideoShape"];
export type VideoSound = components["schemas"]["VideoSoundDto"];
export type VoiceLanguage = components["schemas"]["VoiceLanguage"];
/** What a video can be asked with now (`videoWork_options`): the sound that can be made is its `sound`. */
export type VideoOptions = components["schemas"]["VideoOptionsDto"];
export type DesignFormat = components["schemas"]["DesignFormat"];
/** What is put on a piece after it is made (ai-media.md, What goes on). */
export type OnItem = components["schemas"]["OnItem"];
export type OnPlace = components["schemas"]["OnPlace"];
export type OnLanguage = components["schemas"]["OnLanguage"];
export type PictureOn = components["schemas"]["PictureOnDto"];
export type VideoOn = components["schemas"]["VideoOnDto"];
export type VideoEnd = components["schemas"]["VideoEndDto"];
/** A choice of items and what they name: what a picture's `on` and a video's end card share. */
export type OnChoice = Omit<VideoEnd, "on">;
export type PutOnOptions = components["schemas"]["PutOnOptionsDto"];
export type LeftOff = components["schemas"]["LeftOffDto"];

export const DIRECTION_MAX = 600;
export const BRIEF_LINE_MAX = 200;
export const BRIEF_PICTURES_MAX = 8;
/** Mirrors the API's `POSTS_PER_DRAFT_MAX` (post-rules.ts). */
export const BRIEF_POSTS_MAX = 30;
/** Mirror the API's `PICTURE_PRODUCTS_MAX` (picture-products.ts) and a product's name in a brief (task-brief.dto.ts). */
export const PICTURE_PRODUCTS_MAX = 5;
export const PRODUCT_NAME_MAX = 200;
export const PAGE_SECTIONS_MAX = 8;
export const PICTURE_SCENES_MAX = 6;
export const PRODUCT_SCENES_MAX = 3;
export const SCENE_PHOTOS_MAX = 6;
export const STORYBOARD_NOTE_MAX = 300;
export const MUSIC_MOOD_MAX = 120;
export const VOICE_LANGUAGES = ["ar", "en"] as const satisfies readonly VoiceLanguage[];
export const VIDEO_SHAPE_IDS = ["tall", "square", "wide"] as const satisfies readonly VideoShape[];
export const DESIGN_FORMATS = ["square", "portrait", "tall", "wide"] as const satisfies readonly DesignFormat[];
/** Every item, in the order it is drawn; a picture's band takes all but the logo, which every campaign picture carries already. */
export const ON_ITEMS = ["logo", "productName", "offer", "price", "text", "storeAddress", "whatsapp", "phone", "address"] as const satisfies readonly OnItem[];
export const PICTURE_ON_ITEMS = ON_ITEMS.filter((item) => item !== "logo");
export const ON_PLACES = ["headline", "band", "corner"] as const satisfies readonly OnPlace[];
/** The designs a designed post can be laid in, in the order they are offered. The list is the API's (post-design.ts); the names are in messages.ts. */
export type PostDesign = components["schemas"]["PostDesign"];
export const POST_DESIGNS = ["slant", "wave", "arch", "circle", "frame", "cut", "stage", "podium", "type"] as const satisfies readonly PostDesign[];
// Fails to compile when the API has a design this list lacks.
const everyDesign: Exclude<PostDesign, (typeof POST_DESIGNS)[number]> extends never ? true : false = true;
void everyDesign;
export const ON_LANGUAGES = ["ar", "en"] as const satisfies readonly OnLanguage[];
export const ON_TEXT_MAX = 60;

const NO_END: VideoEnd = { on: false, items: [], text: "", productId: null, discountId: null, language: null };

/** What goes on a video as it is: what its storyboard says, and the default for what it leaves out (the logo, unless it loops; no end card, and never one on a loop). Mirrors the API's `readVideoOn`. */
export function videoOnOf(board: Pick<Storyboard, "loop" | "on">): { logo: boolean; end: VideoEnd } {
  return { logo: board.on?.logo ?? !board.loop, end: board.loop || !board.on?.end ? NO_END : { ...NO_END, ...board.on.end } };
}

/** An item is chosen whole only when what it reads is named: a name or a price its product, an offer its discount, the free line its words. Mirrors the API's `readChoice`. */
export function chosenItems(choice: OnChoice | null | undefined, allowed: readonly OnItem[] = ON_ITEMS): OnItem[] {
  if (!choice) return [];
  return allowed.filter((item) => choice.items.includes(item) && (item === "text" ? (choice.text ?? "").trim() !== "" : item === "offer" ? Boolean(choice.discountId) : item === "price" || item === "productName" ? Boolean(choice.productId) : true));
}

/** A choice with an item switched on or off, kept in the order it is drawn. */
export function withItem<T extends OnChoice>(choice: T, item: OnItem, on: boolean): T {
  const asked = new Set<OnItem>(choice.items);
  if (on) asked.add(item);
  else asked.delete(item);
  return { ...choice, items: ON_ITEMS.filter((each) => asked.has(each)) };
}

/** A picture's choice as it is sent: none when nothing whole is chosen, as the API reads it. */
export function pictureOnToSend(on: PictureOn | null | undefined): PictureOn | null {
  const items = chosenItems(on, PICTURE_ON_ITEMS) as PictureOn["items"];
  return on && items.length > 0 ? { ...on, items, text: (on.text ?? "").trim() } : null;
}

/** What goes on a video as it is sent: its logo, and its end card only when it is on with something whole chosen. */
export function videoOnToSend(board: Pick<Storyboard, "loop" | "on">): VideoOn {
  const { logo, end } = videoOnOf(board);
  const items = chosenItems(end);
  return { logo, ...(end.on && items.length > 0 ? { end: { ...end, items, text: (end.text ?? "").trim() } } : {}) };
}

/** Whether a video will end on its card: switched on, with something whole chosen for it. */
export const hasEndCard = (board: Pick<Storyboard, "loop" | "on">): boolean => {
  const { end } = videoOnOf(board);
  return end.on && chosenItems(end).length > 0;
};

/** The part of a brief a role has: how many posts the Social manager writes, the Designer's pictures, the Videographer's storyboard, the Web designer's page; none for the others. */
export const briefPartOf = (role: string): "posts" | "pictures" | "video" | "page" | null => (role === "social" ? "posts" : role === "designer" ? "pictures" : role === "video" ? "video" : role === "web" ? "page" : null);

/** The sound a video has when nothing says otherwise: light music, no voiceover; no music for one that loops, which plays muted where it is shown. Mirrors the API's `defaultSound`. */
export const defaultSound = (loop = false): VideoSound => ({ music: { on: !loop, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } });

/** A storyboard's sound as it is: what it says, and the default for what it leaves out. */
export function soundOf(board: Pick<Storyboard, "loop" | "sound">): VideoSound {
  const standard = defaultSound(board.loop);
  return { music: { ...standard.music, ...board.sound?.music }, voice: { ...standard.voice, ...board.sound?.voice } };
}

/** How long a storyboard's video will be, in seconds: a clip per scene, as long as the models in use make them. Null until that is known. */
export function secondsOf(board: Pick<Storyboard, "scenes" | "scroll">, options: VideoOptions | undefined, endSeconds = 0): number | null {
  if (!options) return null;
  const products = board.scenes.filter((scene) => scene.kind === "product").length;
  // Moments of one shot: a clip from each to the next (the API's `filmOf`).
  if (board.scroll) return Math.max(1, products - 1) * options.product.secondsPerScene;
  return (board.scenes.length - products) * options.secondsPerPicture + products * options.product.secondsPerScene + endSeconds;
}

/** The longest script a video of this length can hold, by the API's own numbers (its `scriptMax`); the longest of all while the length is not known. */
export function scriptMaxOf(seconds: number | null, voice: VideoOptions["sound"]["voice"]): number {
  return seconds === null || seconds <= 0 ? voice.scriptMax : Math.min(voice.scriptMax, Math.floor(seconds * voice.charsPerSecond));
}

/** A storyboard's sound as it is sent: an empty mood and an empty script are left out (the Videographer then decides them), and a voiceover that is off says only that. */
export function soundToSend(board: Pick<Storyboard, "loop" | "sound">): VideoSound {
  const { music, voice } = soundOf(board);
  const mood = music.mood?.trim() ?? "";
  const script = voice.script?.trim() ?? "";
  return {
    music: { on: music.on, ...(music.on && mood ? { mood } : {}) },
    voice: voice.on ? { on: true, script: script || null, language: voice.language, voice: voice.voice ?? null } : { on: false },
  };
}

export const EMPTY_STORYBOARD: Storyboard = { shape: "tall", loop: false, note: "", scenes: [], sound: defaultSound(), on: { logo: true } };

/** The products a picture shows, as they are sent: one with neither a name nor a photo is left out. */
export const productsToSend = (products: readonly PictureProduct[]): PictureProduct[] => products.map(({ name, photos }) => ({ name: name?.trim() || null, photos })).filter(({ name, photos }) => name !== null || photos.length > 0);

/** What a picture is of, by name, and those of them it cannot show: no photo to draw them from. */
export function productsShown(products: readonly PictureProduct[]): { shown: string[]; without: string[] } {
  const named = (photos: boolean) => products.flatMap((product) => (product.name && product.photos.length > 0 === photos ? [product.name] : []));
  return { shown: named(true), without: named(false) };
}

/** A brief with nothing decided in it is no brief: what is sent and shown is then none. A picture that says nothing and an empty section are left out, as the API leaves them out. */
export function briefOrNone(brief: TaskBrief | null | undefined): TaskBrief | null {
  if (!brief) return null;
  const next: TaskBrief = {};
  const pictures = (brief.pictures ?? []).filter((picture) => picture.shows.trim() !== "").map((picture) => ({ ...picture, products: productsToSend(picture.products ?? []) }));
  const sections = (brief.page?.sections ?? []).filter((section) => section.trim() !== "");
  if (brief.posts) next.posts = brief.posts;
  if (brief.posts && brief.mix) next.mix = brief.mix;
  if (pictures.length > 0) next.pictures = pictures;
  if (brief.video && brief.video.scenes.length > 0) next.video = brief.video;
  if (brief.page && (brief.page.kind || brief.page.purpose.trim() !== "" || sections.length > 0)) next.page = { ...(brief.page.kind ? { kind: brief.page.kind } : {}), purpose: brief.page.purpose, sections };
  return Object.keys(next).length > 0 ? next : null;
}

/** A brief as it was read from what the API answered or a chat's card holds; anything else is none. */
export const briefOf = (raw: unknown): TaskBrief | null => (raw && typeof raw === "object" && !Array.isArray(raw) ? briefOrNone(raw as TaskBrief) : null);

/** A storyboard as a chat's card holds it (the API's `video_work` item, already read by its one reader). */
export function storyboardOf(raw: Record<string, unknown>): Storyboard {
  const scenes = Array.isArray(raw.scenes) ? (raw.scenes as SceneBrief[]).filter((scene) => scene && (scene.kind === "picture" || scene.kind === "product")) : [];
  return {
    shape: (VIDEO_SHAPE_IDS as readonly unknown[]).includes(raw.shape) ? (raw.shape as VideoShape) : "tall",
    loop: raw.loop === true,
    note: typeof raw.note === "string" ? raw.note : "",
    scenes,
    sound: soundOf({ loop: raw.loop === true, sound: raw.sound && typeof raw.sound === "object" ? (raw.sound as VideoSound) : undefined }),
    on: videoOnOf({ loop: raw.loop === true, on: raw.on && typeof raw.on === "object" ? (raw.on as VideoOn) : undefined }),
  };
}

/** A film's scenes with one of them changed: its moments show one product, so the photos of one are the photos of all. */
export const withSamePhotos = (scenes: readonly SceneBrief[], photos: SceneBrief["photos"]): SceneBrief[] => scenes.map((scene) => (scene.kind === "product" ? { ...scene, photos: [...(photos ?? [])] } : scene));

export const pictureScenes = (board: Storyboard) => board.scenes.filter((scene) => scene.kind === "picture").length;
export const productScenes = (board: Storyboard) => board.scenes.filter((scene) => scene.kind === "product").length;

/** Why a storyboard cannot be asked as it is: no scene, a picture scene with no picture, a product scene with no photo of the product. Mirrors the API's `storyboardProblem`. */
export function storyboardProblem(board: Storyboard, plan = false): "empty" | "picture" | "photos" | "tooMany" | null {
  if (board.scenes.length === 0) return "empty";
  if (pictureScenes(board) > PICTURE_SCENES_MAX || productScenes(board) > PRODUCT_SCENES_MAX) return "tooMany";
  for (const scene of board.scenes) {
    if (scene.kind === "picture" && !scene.fileId && !(plan && scene.picture)) return "picture";
    if (scene.kind === "product" && (scene.photos ?? []).length === 0) return "photos";
  }
  return null;
}

/** A list with the item at `index` moved one place up (-1) or down (1); unchanged at either end. */
export function moved<T>(items: readonly T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (index < 0 || index >= items.length || to < 0 || to >= items.length) return [...items];
  const next = [...items];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}

/** Whether what was decided is long enough to open closed where a draft is reviewed: more than a few lines of it. */
export function isLongBrief(direction: string | null, brief: TaskBrief | null): boolean {
  const lines = (brief?.pictures?.length ?? 0) + (brief?.video?.scenes.length ?? 0) + (brief?.page ? 1 + brief.page.sections.length : 0);
  return lines > 4 || (direction ?? "").length > 240;
}
