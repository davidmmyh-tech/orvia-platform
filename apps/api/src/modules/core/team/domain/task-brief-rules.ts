/**
 * What is decided for a piece of work before it is made (docs/features/plan-and-tasks.md, Briefs;
 * decided 2026-12-25, the owner: the plan says what, the role works out how). One shape per role,
 * read by one reader (`readBrief`), for a plan's line and for the item of the chat's card alike, so
 * the two cannot disagree: how many posts the Social manager writes, the Designer's pictures, the Videographer's storyboard, the Web
 * designer's page. Also the campaign's direction, what the Team chat is told to write, and what a
 * role is told of what was decided. Pure, so each rule is tested alone.
 */
import { z } from "zod";
import { type Drop, dropAt, type SharedText, type SoundMade } from "@/modules/core/ai/ai.module";
import { DESIGN_FORMAT_IDS, DESIGN_PICTURES_MAX, type DesignFormat } from "./design-rules";
import { MIX_SHAPE, mixNote, mixOf, type PostMix } from "./post-kinds";
import { POSTS_PER_DRAFT_MAX } from "./post-rules";
import { PAGE_KIND_SHAPE, type PageKind, pageKindOf } from "./page-kinds";
import { PICTURE_PRODUCTS_MAX, type PictureProduct, pictureSource, shownNote } from "./picture-products";
import { PRODUCT_PHOTOS_MAX } from "./product-rules";
import { jsonIn, ON_SHAPE, onPlacedNote, type PictureOn, readPictureOn, readVideoOn, type VideoOn } from "./put-on-rules";
import type { RoleId } from "./roles";
import { CLIP_SECONDS, isVideoShape, VIDEO_NOTE_MAX, VIDEO_PICTURES_MAX, VIDEO_SCENES_MAX, VIDEO_SHAPE_DEFAULT, VIDEO_SHAPE_IDS, type VideoShape } from "./video-rules";
import { SHOT_SHAPE, shotOf, type VideoShot } from "./video-shots";
import { defaultSound, readSound, SOUND_BOTH, soundShape, type VideoSound, type VoiceLanguage } from "./video-sound-rules";

/** The longest direction of a campaign: the idea, the mood, the setting, the occasion, in a few lines. */
export const DIRECTION_MAX = 600;
/** The longest line of a brief: what one picture shows, what happens in one scene, what one section says. */
export const BRIEF_LINE_MAX = 200;
/** The most sections a page's brief lists. */
export const PAGE_SECTIONS_MAX = 8;
/**
 * The most scenes of each kind in one storyboard: a picture brought to life (each is a clip, and
 * each clip is charged) and the product placed in a setting (each is a still and a clip). The two
 * together stay inside what one video is joined from (`VIDEO_CLIPS_MAX`, held by the spec).
 */
export const PICTURE_SCENES_MAX = VIDEO_PICTURES_MAX;
export const PRODUCT_SCENES_MAX = VIDEO_SCENES_MAX;
export const STORYBOARD_SCENES_MAX = PICTURE_SCENES_MAX + PRODUCT_SCENES_MAX;

/** One picture of the Designer's set, as decided: what it shows, the products in it with the photos each is drawn from, and its shape. */
export interface PictureBrief {
  shows: string;
  /** The products it shows, one or several together, each with its own photos (picture-products.ts). Empty: none. */
  products: PictureProduct[];
  /** Null: the Designer chooses it from the post's channel. */
  format: DesignFormat | null;
  /** What is put on it after it is drawn, from the business's own data (put-on-rules.ts). Null: nothing but the logo, which every campaign picture carries. */
  on: PictureOn | null;
}

/** The kinds of scene a video is made of. */
export const SCENE_KINDS = ["picture", "product"] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];

/**
 * One scene of a storyboard, one clip of the video. `picture`: a picture brought to life, either a
 * file of the workspace (`fileId`) or, in a plan, the n-th picture of the Designer's task the video
 * waits for (`picture`, from 1). `product`: the product from its reference photos placed in the
 * setting `line` describes, with an optional example of a scene to follow.
 */
export type SceneBrief = ({ kind: "picture"; fileId: string | null; picture: number | null; line: string } | { kind: "product"; photos: string[]; line: string; example: string | null }) & {
  /** How it is filmed, one of ours (video-shots.ts). There only when one was chosen: with none the Videographer decides. */
  shot?: VideoShot;
};

/** A video as decided: its scenes in order, and what holds for the whole of it. */
export interface Storyboard {
  shape: VideoShape;
  /** Made to play round and round. Best effort: the role is told to end where it began. */
  loop: boolean;
  /**
   * A film played by a page's scroll, forward and back, never by itself (docs/features/videos.md):
   * its scenes are the key moments of one unbroken shot, and each clip moves from one moment to
   * the next. No sound, no logo, no end card and no loop, whatever is written. Asked for by a
   * store's template (`VideoPlan`), there only when true.
   */
  scroll?: true;
  /** What should happen in the whole video. In a plan the line's own "what" says it, and this is empty. */
  note: string;
  scenes: SceneBrief[];
  /** Its sound (video-sound-rules.ts): light music unless it says otherwise, and a voiceover only when asked for. */
  sound: VideoSound;
  /** What is put on it after it is made (put-on-rules.ts): the logo in its corner, and an end card after the last scene. */
  on: VideoOn;
}

/** A landing page as decided: what it is for, and its sections in order with what each must say or show. */
export interface PageBrief {
  /** What kind of page it is (page-kinds.ts): its sections follow from it where none are listed. There only when one was chosen. */
  kind?: PageKind;
  purpose: string;
  sections: string[];
}

/** What was decided for one task: the part of its role, and no other. */
export interface TaskBrief {
  /** How many posts the Social manager writes, one per channel each time. What its draft is counted against (`missingPosts`). */
  posts?: number;
  /** What those posts are, so they do not all say the same (post-kinds.ts). With `posts` only, and there only when one was chosen. */
  mix?: PostMix;
  pictures?: PictureBrief[];
  video?: Storyboard;
  page?: PageBrief;
}

/** The parts a brief can have, one per role. A mix is no part: it goes with `posts`. */
type BriefPart = Exclude<keyof TaskBrief, "mix">;

/** Which part of a brief a role's task takes. A role that makes something else has no brief. */
export const briefPartOf = (role: string): BriefPart | null => (role === "social" ? "posts" : role === "designer" ? "pictures" : role === "video" ? "video" : role === "web" ? "page" : null);

const line = (value: unknown, max = BRIEF_LINE_MAX): string => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max).trim() : "");
const uuid = z.uuid();
const isUuid = (value: unknown): value is string => typeof value === "string" && uuid.safeParse(value).success;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * What a brief is read against. `files`: the file ids it may name (the pictures sent in the chat),
 * any other is dropped; null takes every id as written, for a caller that checks them itself.
 * `products`: the product names it may name, null for any. `plan`: whether a scene may be "the
 * n-th picture of the Designer's task", which only a plan's video has. `language`: the language a
 * voiceover is in when the storyboard names none. `silent`: a storyboard that says nothing of
 * sound, or of what is put on it, is one of a video already made before videos had them, and
 * reads as having none. `drop`: told of everything that is left out, where it was and why
 * (dropped-rules.ts), for what a model just wrote; a stored brief is read without it.
 */
export interface BriefContext {
  files: ReadonlySet<string> | null;
  products?: readonly string[] | null;
  plan?: boolean;
  language?: VoiceLanguage;
  silent?: boolean;
  drop?: Drop;
}

/** The same context, one level down: what is left out there is told under `at`. */
const under = (context: BriefContext, ...at: Array<string | number>): BriefContext => (context.drop ? { ...context, drop: at.reduceRight<Drop | undefined>((drop, key) => dropAt(drop, key), context.drop) } : context);
const NOT_SENT = "a picture is named by the file id of one the person sent in this chat, copied whole";

function filesIn(value: unknown, context: BriefContext, max: number): string[] {
  const written = [...new Set(list(value))];
  const kept = written.filter(isUuid).filter((id) => !context.files || context.files.has(id));
  if (kept.length < written.length) context.drop?.({ part: "photo", path: "", code: "not_sent", fix: NOT_SENT });
  if (kept.length > max) context.drop?.({ part: "photo", path: "", code: "too_many", fix: `at most ${String(max)} photos` });
  return kept.slice(0, max);
}
function fileIn(value: unknown, context: BriefContext): string | null {
  if (isUuid(value) && (!context.files || context.files.has(value))) return value;
  if (value !== undefined && value !== null && value !== "") context.drop?.({ part: "photo", path: "", code: "not_sent", fix: NOT_SENT });
  return null;
}

function readPictures(raw: unknown, context: BriefContext): PictureBrief[] {
  const names = context.products ? new Map(context.products.map((name) => [name.trim().toLowerCase(), name])) : null;
  if (list(raw).length > DESIGN_PICTURES_MAX) context.drop?.({ part: "picture", path: "", code: "too_many", fix: `at most ${String(DESIGN_PICTURES_MAX)} pictures` });
  return list(raw)
    .flatMap((each, index): PictureBrief[] => {
      const here = under(context, index);
      const shows = isObject(each) ? line(each.shows) : "";
      if (!isObject(each) || shows === "") {
        here.drop?.({ part: "picture", path: "shows", code: "missing", fix: '"shows" says what this picture shows, in a line' });
        return [];
      }
      return [{ shows, products: readProducts(each, names, here), format: (DESIGN_FORMAT_IDS as readonly unknown[]).includes(each.format) ? (each.format as DesignFormat) : null, on: readPictureOn(each.on, dropAt(here.drop, "on")) }];
    })
    .slice(0, DESIGN_PICTURES_MAX);
}

/**
 * The products of a picture: a list, each a name with its photos or a name alone, or the one
 * product written beside the picture ("product", "photos"), as pictures said it before they could
 * show several. A name the brief does not list is kept as it was written: a product with no photo
 * must be known to be one, or it would be taken for another that has one.
 */
function readProducts(picture: Record<string, unknown>, names: ReadonlyMap<string, string> | null, context: BriefContext): PictureProduct[] {
  const written = Array.isArray(picture.products) ? picture.products : [{ name: picture.product, photos: picture.photos }];
  const read: PictureProduct[] = [];
  for (const [index, each] of written.entries()) {
    const said = line(isObject(each) ? each.name : each);
    const name = said === "" ? null : (names?.get(said.toLowerCase()) ?? said);
    const photos = isObject(each) ? filesIn(each.photos, Array.isArray(picture.products) ? under(context, "products", index, "photos") : under(context, "photos"), PRODUCT_PHOTOS_MAX) : [];
    if (name === null && photos.length === 0) continue;
    const same = name === null ? undefined : read.find((product) => product.name === name);
    if (same) same.photos = [...new Set([...same.photos, ...photos])].slice(0, PRODUCT_PHOTOS_MAX);
    else read.push({ name, photos });
  }
  if (read.length > PICTURE_PRODUCTS_MAX) context.drop?.({ part: "photo", path: "products", code: "too_many", fix: `at most ${String(PICTURE_PRODUCTS_MAX)} products together in one picture: put the others in another picture` });
  return read.slice(0, PICTURE_PRODUCTS_MAX);
}

/**
 * The storyboard in what was written: the thing itself, or the one it holds under "video",
 * "storyboard" or "brief" (the shape a campaign's task has, which a model also writes for a video
 * alone; seen 2026-12-26, twice in one trial, each time losing the whole video), also as a text of
 * JSON. The words beside it ("note") are kept when it has none of its own.
 */
function storyboardIn(raw: unknown, depth = 0): Record<string, unknown> | null {
  const written = jsonIn(raw);
  if (!isObject(written)) return null;
  if (written.scenes !== undefined || written.fileIds !== undefined || depth >= 3) return written;
  for (const key of ["video", "storyboard", "brief"]) {
    const inner = isObject(jsonIn(written[key])) ? storyboardIn(written[key], depth + 1) : null;
    if (inner) return { ...(typeof written.note === "string" ? { note: written.note } : {}), ...inner };
  }
  return written;
}

/**
 * A storyboard, from what was written or stored, or null when no scene of it can be made. A scene
 * that names nothing to start from is dropped alone (a picture scene with no picture, a product
 * scene with no photo of the product: a video is never made from words, and a product's look is
 * never made up), and so is one past its kind's bound. Also reads the shape every video was asked
 * in before 2026-12-25 (`from`, `fileIds`, `note`, a number of `scenes`, `sceneFileId`): from
 * pictures, a picture scene for each; a product scene, as many product scenes as it asked for.
 */
export function readStoryboard(written: unknown, context: BriefContext): Storyboard | null {
  const raw = storyboardIn(written);
  if (!raw) return null;
  const shape = isVideoShape(typeof raw.shape === "string" ? raw.shape : null) ? (raw.shape as VideoShape) : VIDEO_SHAPE_DEFAULT;
  const note = line(raw.note, VIDEO_NOTE_MAX);
  let scenes: SceneBrief[];
  if (!Array.isArray(raw.scenes) && Array.isArray(raw.fileIds)) {
    // The shape before the storyboard.
    if (raw.from === "product") {
      const photos = filesIn(raw.fileIds, context, PRODUCT_PHOTOS_MAX);
      const count = typeof raw.scenes === "number" && Number.isInteger(raw.scenes) ? Math.min(Math.max(raw.scenes, 1), PRODUCT_SCENES_MAX) : 1;
      scenes = photos.length === 0 ? [] : Array.from({ length: count }, (): SceneBrief => ({ kind: "product", photos, line: line(note), example: fileIn(raw.sceneFileId, context) }));
    } else scenes = filesIn(raw.fileIds, context, PICTURE_SCENES_MAX).map((fileId): SceneBrief => ({ kind: "picture", fileId, picture: null, line: "" }));
  } else {
    const left = { picture: PICTURE_SCENES_MAX, product: PRODUCT_SCENES_MAX };
    scenes = list(raw.scenes).flatMap((each, index): SceneBrief[] => {
      const here = under(context, "scenes", index);
      const lost = (code: string, fix: string): SceneBrief[] => {
        here.drop?.({ part: "scene", path: "", code, fix });
        return [];
      };
      if (!isObject(each)) return lost("not_a_scene", "a scene is an object with its kind");
      // A film the scroll plays is one shot already, through all its moments.
      const chosen = raw.scroll === true ? null : shotOf(each.shot);
      const shot = chosen ? { shot: chosen } : {};
      if (each.kind === "product") {
        const photos = filesIn(each.photos, under(here, "photos"), PRODUCT_PHOTOS_MAX);
        if (photos.length === 0) return lost("no_photo", '"photos" holds at least one photo of that very product the person sent in this chat, by its file id. With none, write no product scene');
        if (left.product === 0) return lost("too_many", `at most ${String(PRODUCT_SCENES_MAX)} product scenes`);
        left.product -= 1;
        return [{ kind: "product", photos, line: line(each.line), example: fileIn(each.example, under(here, "example")), ...shot }];
      }
      if (each.kind !== "picture") return lost("unknown_kind", 'a scene\'s "kind" is "picture" or "product"');
      const fileId = fileIn(each.fileId, under(here, "fileId"));
      const picture = !fileId && context.plan && typeof each.picture === "number" && Number.isInteger(each.picture) && each.picture >= 1 && each.picture <= DESIGN_PICTURES_MAX ? each.picture : null;
      if (!fileId && picture === null) return lost("no_picture", `a picture scene names "fileId", a picture the person sent in this chat${context.plan ? ', or "picture", the number of a picture of the designer\'s task' : ""}`);
      if (left.picture === 0) return lost("too_many", `at most ${String(PICTURE_SCENES_MAX)} picture scenes`);
      left.picture -= 1;
      return [{ kind: "picture", fileId, picture, line: line(each.line), ...shot }];
    });
  }
  const scroll = raw.scroll === true;
  const loop = !scroll && raw.loop === true;
  // A film a scroll moves through is seen in silence, under the page's own words: nothing is put on it.
  const quiet = scroll ? { sound: defaultSound({ silent: true, language: context.language }), on: readVideoOn(null, { loop: false, made: true }) } : null;
  if (scenes.length === 0 && list(raw.scenes).length === 0) context.drop?.({ part: "scene", path: "scenes", code: "missing", fix: '"scenes" holds at least one scene' });
  return scenes.length > 0 ? { shape, loop, ...(scroll ? { scroll } : {}), note, scenes, ...(quiet ?? { sound: readSound(raw.sound, { loop, language: context.language, silent: context.silent }), on: readVideoOn(raw.on, { loop, made: context.silent, drop: dropAt(context.drop, "on") }) }) } : null;
}

function readPage(raw: unknown): PageBrief | null {
  if (!isObject(raw)) return null;
  const purpose = line(raw.purpose);
  const kind = pageKindOf(raw.kind);
  const sections = list(raw.sections)
    .map((each) => line(isObject(each) ? each.says : each))
    .filter((each) => each !== "")
    .slice(0, PAGE_SECTIONS_MAX);
  return purpose === "" && sections.length === 0 && !kind ? null : { ...(kind ? { kind } : {}), purpose, sections };
}

/**
 * The brief of a task of `role`, from what was written or stored, or null: only its role's part is
 * read, every line is cut to its length, and what cannot be made is dropped (`readStoryboard`).
 * Reading what it returned gives it back unchanged, so what is stored is what it built.
 */
export function readBrief(role: string, written: unknown, context: BriefContext): TaskBrief | null {
  const part = briefPartOf(role);
  if (!part) return null;
  const raw = jsonIn(written);
  const brief = isObject(raw) ? briefPart(part, raw, context) : null;
  // Something was decided and none of it could be read: the task works from its words alone, and that is told.
  const empty = raw === undefined || raw === null || raw === "" || (isObject(raw) && Object.keys(raw).length === 0);
  // How many posts there are is always said: left to the words of the task, eight that were promised became one.
  if (!brief && (!empty || part === "posts")) context.drop?.({ part: "brief", path: "", code: "not_read", fix: `the brief of a ${role} task is ${BRIEF_FIX[part]}` });
  return brief;
}

/**
 * A task's brief as a model wrote it: under "brief", or, with nothing there, its role's part
 * written beside "what" ({"role": "designer", "pictures": [...]}, seen 2026-12-26: seven pictures
 * were decided, told to the person and left out of the card).
 */
export function briefWritten(role: string, task: unknown): unknown {
  if (!isObject(task)) return undefined;
  const part = briefPartOf(role);
  if (!part || (task.brief !== undefined && task.brief !== null && task.brief !== "")) return task.brief;
  if (task[part] !== undefined) return { [part]: task[part], ...(part === "posts" && task.mix !== undefined ? { mix: task.mix } : {}) };
  return part === "video" && Array.isArray(task.scenes) ? task : task.brief;
}

const BRIEF_FIX: Record<BriefPart, string> = { posts: `{"posts": how many posts it writes, a whole number from 1 to ${String(POSTS_PER_DRAFT_MAX)}, the same on two channels counted as two}`, pictures: '{"pictures": [{"shows": ...}, ...]}', video: '{"video": {"shape": ..., "scenes": [...]}}', page: '{"page": {"kind": ..., "purpose": ..., "sections": [...]}}' };

/** The part of its role, as the brief holds it ("video": ...) or as it is written alone, without the word around it. */
function briefPart(part: BriefPart, raw: Record<string, unknown>, context: BriefContext): TaskBrief | null {
  if (part === "posts") {
    const { posts } = raw;
    const mix = mixOf(raw.mix);
    return typeof posts === "number" && Number.isInteger(posts) && posts >= 1 && posts <= POSTS_PER_DRAFT_MAX ? { posts, ...(mix ? { mix } : {}) } : null;
  }
  if (part === "pictures") {
    const pictures = readPictures(raw.pictures, under(context, "pictures"));
    return pictures.length > 0 ? { pictures } : null;
  }
  if (part === "video") {
    const video = readStoryboard(raw, under(context, "video"));
    return video ? { video } : null;
  }
  const page = readPage(raw.page ?? raw);
  return page ? { page } : null;
}

/** Every file a brief names: what a caller checks is the workspace's own, and what a video's task is shown to start from. */
export function filesOfBrief(brief: TaskBrief | null | undefined): string[] {
  const ids = [...(brief?.pictures ?? []).flatMap((picture) => picture.products.flatMap((product) => product.photos)), ...(brief?.video ? filesOfStoryboard(brief.video) : [])];
  return [...new Set(ids)];
}
export const filesOfStoryboard = (board: Storyboard): string[] => [...new Set(board.scenes.flatMap((scene) => (scene.kind === "product" ? [...scene.photos, ...(scene.example ? [scene.example] : [])] : scene.fileId ? [scene.fileId] : [])))];

/** Whether a storyboard takes pictures of the Designer's task: its video then waits for that task. */
export const usesDesignerPictures = (board: Storyboard): boolean => board.scenes.some((scene) => scene.kind === "picture" && scene.picture !== null);
/** A storyboard without the scenes that are the Designer's pictures, for a plan with no Designer's task; null when no scene is left. */
export function withoutDesignerPictures(board: Storyboard): Storyboard | null {
  const scenes = board.scenes.filter((scene) => scene.kind !== "picture" || scene.fileId !== null);
  return scenes.length > 0 ? { ...board, scenes } : null;
}

/**
 * Why a storyboard a person sent cannot be taken, or null: it holds no scene, too many of a kind,
 * a picture scene that names no picture, or a product scene with no photo of the product. What a
 * model wrote is trimmed by `readStoryboard` instead; a person is told.
 */
export function storyboardProblem(input: { scenes: ReadonlyArray<{ kind: string; fileId?: string | null; picture?: number | null; photos?: readonly string[] | null }> }, plan = false): { field: string; rule: "isNotEmpty" | "arrayMaxSize" } | null {
  if (input.scenes.length === 0) return { field: "scenes", rule: "isNotEmpty" };
  if (input.scenes.filter((scene) => scene.kind === "picture").length > PICTURE_SCENES_MAX || input.scenes.filter((scene) => scene.kind === "product").length > PRODUCT_SCENES_MAX) return { field: "scenes", rule: "arrayMaxSize" };
  for (const [index, scene] of input.scenes.entries()) {
    if (scene.kind === "product" && (scene.photos ?? []).length === 0) return { field: `scenes.${String(index)}.photos`, rule: "isNotEmpty" };
    if (scene.kind === "picture" && !scene.fileId && !(plan && scene.picture)) return { field: `scenes.${String(index)}.fileId`, rule: "isNotEmpty" };
  }
  return null;
}

/**
 * The storyboard of a stored video task: the one decided for it (`brief`), else what its columns
 * say, as every video was stored before 2026-12-25: a product scene video (`scenes` set) is that
 * many product scenes from its photos, one made from pictures a picture scene for each, and a
 * plan's video given no picture is the pictures of the Designer's task it waits for, in order.
 * `made`: the task already has a video. A storyboard stored before videos had sound (2026-12-25)
 * says nothing of it: not yet made, it reads as every video does now, with music; already made, as
 * the silent video it is.
 */
export function storyboardOfTask(task: { brief: unknown; format: string | null; scenes: number | null; sceneFileId: string | null; sourceFileIds: readonly string[]; waitsForId?: string | null; what: string }, made = false): Storyboard | null {
  const decided = readBrief("video", task.brief, { files: null, plan: true, silent: made })?.video;
  if (decided) return decided;
  const shape = isVideoShape(task.format) ? task.format : VIDEO_SHAPE_DEFAULT;
  if (task.sourceFileIds.length > 0) return readStoryboard({ from: task.scenes === null ? "pictures" : "product", fileIds: task.sourceFileIds, note: task.what, shape, scenes: task.scenes, sceneFileId: task.sceneFileId }, { files: null, silent: made });
  if (!task.waitsForId) return null;
  return { shape, loop: false, note: "", scenes: Array.from({ length: PICTURE_SCENES_MAX }, (_, index): SceneBrief => ({ kind: "picture", fileId: null, picture: index + 1, line: "" })), sound: defaultSound({ silent: made }), on: readVideoOn(null, { loop: false, made }) };
}

/** The most characters `STORYBOARD_IDEAS` may take: it is said with every plan and every reply of the chat, so each word is paid for each time. */
export const STORYBOARD_IDEAS_MAX = 900;
/**
 * Storyboards the Team chat is taught to write (decided 2026-12-25, the owner: "a video can be
 * anything, depending on what the plan requires"; plan 17 stage 6). Guidance, not kinds: nothing in
 * code knows an offer video from a collection, and each pattern uses only what a storyboard already
 * holds (scenes, shape, loop, sound, `on`). Said wherever the storyboard's shape is said
 * (`storyboardShape`). One line and fixed, so it reads the same inside a kind's
 * words and system turns stay cacheable; a number in it is read from its constant.
 */
export const STORYBOARD_IDEAS = [
  "A storyboard is built for what the piece must do. Patterns, not a menu (any other the goal needs is as good), each within the four rules of every video.",
  `Offer: the product in every scene, then an end card with "offer", "price" and "storeAddress" or "whatsapp", each only if it exists.`,
  `Collection: up to ${String(PRODUCT_SCENES_MAX)} products, a product scene each from its own photos, in an order that tells something; an end card with "storeAddress".`,
  `Looping opener for a store's page: wide, one or two scenes, "loop": true, no end card, logo or music.`,
  "Detail close-up: a picture scene of a close photo the person sent, never a product scene; with none close enough, ask for one and invent no detail.",
  "Occasion (Ramadan, Eid, a sale, a season), only when the goal calls for it: the setting, light and music mood carry it; nothing religious on the product, its look unchanged.",
].join(" ");

/**
 * A video's storyboard, as the Team chat is told to write it, wherever it writes one: a video task's
 * brief (a plan's line, a chat's campaign) and the chat's own video (`video_work`). One text, said
 * once in a system turn however many of those are offered (plan 17, after stage 6: it was said
 * twice, in two wordings), with the sound that can be made now (`sound`), the four rules of every
 * video and the patterns. Fixed for that, so system turns stay cacheable.
 */
export const storyboardShape = (sound: SoundMade = SOUND_BOTH): string => `A video is written as its storyboard: {"shape": "${VIDEO_SHAPE_IDS.join(", ")}", "loop": true or false, "scenes": [a scene, ...], "sound": its sound, "on": what is put on it}. The scenes are in the video's order, each one clip of about ${String(CLIP_SECONDS)} seconds. A scene is one of two kinds, which you choose and may mix freely in one video. {"kind": "picture", "fileId": the id of a picture the person sent, "line": "what happens in it"}: that picture, brought to life. {"kind": "product", "photos": [ids of the person's photos of the product], "line": "the setting: where the product stands, what is around it, the light and the mood", "example": the id of a picture the person sent as an example of a scene, or leave it out}: "photos" are photos of that very product, 1 to ${String(PRODUCT_PHOTOS_MAX)}, its references; a realistic picture of the product in the setting is made from them, the product exactly as they show it, and then moves; several products are a scene each, from its own photos. Of an "example" only its setting, light, mood and framing are taken, never its product, text, logo or people, and it is not shown in the video. At most ${String(PICTURE_SCENES_MAX)} picture scenes and ${String(PRODUCT_SCENES_MAX)} product scenes, and every scene is charged, so no more than the video needs: one product scene unless the person wants more. A product scene needs the person's photos of that very product: with no photo id given to you, write none. You write every scene's "line", under ${String(BRIEF_LINE_MAX)} characters (for a product scene the setting, never empty); a line never describes the product's own look and never asks for another product, colour, size or packaging than a photo shows. You say what each scene is; how it is lit, and how it moves beyond its "shot", is the role's craft. ${SHOT_SHAPE} "loop" is true only for a video meant to play round and round. "shape": ${VIDEO_SHAPE_DEFAULT} for a reel or a story, square for a feed, wide for a page or a banner. Every video follows four rules, which you never plan or propose against: no people and no person's face (a picture that shows a face is not made into a video: ask for one without); a realistic, photographic look; the product as the subject; and a product's look never invented or changed. ${soundShape(sound)} ${STORYBOARD_IDEAS}`;

/**
 * Said to the Team chat wherever it writes a task (a plan's JSON, the chat's campaign item): what
 * a task's "brief" holds for each role that has one. It names a video's storyboard and what is put
 * on a piece, whose own texts (`briefShared`) are said beside it: after it in a plan
 * (`briefShape`), and once for every kind of work in a chat (proposal-rules.ts).
 */
export const BRIEF_LINES = [
  `"brief" is what you decide for a task that makes posts, pictures, a video or a page, so the person sees it before anything is made; a task of any other role has none. You decide what each piece is; the role works out how. So a line says what is shown or said, never the composition, the light, the camera movement, the layout or the actual words: those are the role's craft. Every line is under ${String(BRIEF_LINE_MAX)} characters, in the language of the goal.`,
  `- social: {"posts": n, "mix": what they are}: how many posts it writes, a whole number, always given, at most ${String(POSTS_PER_DRAFT_MAX)}. A post goes out on one channel, so the same post on two channels is two. It is the number you tell the person and the number they get, so count for the whole time the campaign runs: a month of posts is never one post. ${MIX_SHAPE}`,
  `- designer: {"pictures": [{"shows": "what this picture shows, in a line", "products": [{"name": "a product's name from the list", "photos": [ids of the person's photos of that very product, which it is drawn from]}, ...], "format": "square, portrait, tall or wide", "on": what is put on it, when something is}]}: the pictures the campaign needs, at most ${String(DESIGN_PICTURES_MAX)}. When the pictures go with posts, these are the pictures those posts need. A picture shows a product only from the person's photos of it: with no photo id of it given to you, "shows" is a generic picture in the brand's identity (its colours and style, a setting, light) that matches the occasion the campaign is for, when there is one, by a true sign of it; never the product, and "products" is left out. A picture may show several products together, at most ${String(PICTURE_PRODUCTS_MAX)}, each with its own photos: for a marketplace, a set, a collection or an offer on several things, when the person wants them in one picture. In a campaign about more than one product every picture says its "products", also when it shows one, and a photo is only ever under the product it shows; a product with no photo is in no picture. Give each post about a product a picture of its own here.`,
  `- video: {"video": the video's storyboard}. In a task's storyboard a picture scene may also be {"kind": "picture", "picture": n, "line": "what happens in it"}: the n-th picture of the designer's task this task waits for, brought to life.`,
  `- web: {"page": {"kind": what kind of page it is, "purpose": "what the page is for, in a line", "sections": ["what this section must say or show", ...]}}: "kind" is ${PAGE_KIND_SHAPE} "sections" only when the person wants others than the kind's: they then stand in their place, in order, at most ${String(PAGE_SECTIONS_MAX)}.`,
].join("\n");

/** What `BRIEF_LINES` names and does not say: said once beside it. `key`: what a system turn knows each by, so it is said once there. */
export const storyboardShared = (sound?: SoundMade): SharedText => ({ key: "storyboard", text: storyboardShape(sound) });
export const ON_SHARED = { key: "on", text: ON_SHAPE } as const;
export const briefShared = (sound?: SoundMade): SharedText[] => [storyboardShared(sound), ON_SHARED];

/** A brief's shape whole, for a text that says it alone (a plan's system turn): the lines, then what they name. */
export const briefShape = (sound?: SoundMade): string => [BRIEF_LINES, ...briefShared(sound).map((shared) => shared.text), "An id in a brief is one you were given or read, copied whole; never make one up."].join("\n");

/**
 * How a product's photos are checked before work is proposed from them (decided 2026-12-23: a
 * product's picture is never made up). Said once to the Team chat for every kind of work that
 * starts from a product's photos: product shots, a product scene, a campaign's pictures.
 */
export const REFERENCES_SHARED = {
  key: "references",
  text: "A product's photos are its references, and you check every one before you propose, from what its words say, and you decide. A photo that shows the product whole, sharp and well lit is used as it is. What is wrong only around the product (a hand, other objects, a busy background, a shadow) is put right by the work itself. What is wrong with the product in the photo (cut off by the frame, partly covered, blurred, too dark, its label unreadable, or not this product) cannot be put right without making it up: leave that photo out, tell the person in a line what is wrong with it, and ask for a better one. With no usable photo of a product, propose nothing that shows it: ask the person to send a photo of the product here in the chat. Never propose it from a description, and never from a photo of something else.",
} as const;

/**
 * Said to the Team chat of a video it hands over from a chat by itself (the `video_work` kind,
 * team-proposals.ts): the storyboard (`storyboardShared`, said beside it), as an item of the
 * card. Fixed, so the chat's system turn stays cacheable.
 */
export const VIDEO_WORK_SHAPE = `one short video outside a campaign, as the video's storyboard: its keys ("shape", "loop", "scenes", "sound", "on") stand in the item itself, beside "kind", with two more: "note": "what should happen in the whole video, under ${String(VIDEO_NOTE_MAX)} characters", and "changes": only for a video of this chat that is not approved yet and is made again in another way, its id. You decide everything about the video, and never leave a choice to the role: the scenes and their order; what each starts from; what happens in each, which you write in its "line" every time; the shape; how many scenes; whether it loops; its sound; what is put on it; and whether an example of a scene is followed. Write every one of these in the item, and say in your answer each scene in a line and what sound it has, with the script when you wrote one, so the person sees what they confirm. The photos of a product scene are checked as a product's references are; with no usable photo of the product, propose no product scene. A video is never made from words: every id in the item is a picture the person sent in this chat, copied whole. A video costs far more than pictures: propose one only when the person asked for a video or it is clearly what their goal needs, and say in your answer that it costs more than pictures. The pictures must exist before the video is proposed: when the person wants a video of pictures the team has not made yet, the work holds the pictures' item and no video item, and you say plainly that the video is asked for after those pictures are made and approved, never that it will follow by itself. Inside a campaign a video is a task of the campaign, never this kind.`;

/** Said with a plan or a campaign: the direction, written once for all of its work. */
export const DIRECTION_SHAPE = `"direction" is the campaign's direction, in at most ${String(DIRECTION_MAX)} characters and the language of the goal: the idea, the mood, the setting and the occasion, in a few plain lines. Everyone who makes something for the campaign is given it, so write what holds for every piece and nothing about one piece alone.`;

/** Said to every role that makes something for a campaign with a direction (`taskRequest`, and the landing page's ask). */
export const directionNote = (direction: string): string => `[The campaign's direction]\n${direction}\nEverything made for this campaign follows it: the same idea, mood, setting and occasion in every piece.`;

const FORMAT_WORDS: Record<DesignFormat, string> = { square: "square", portrait: "portrait", tall: "tall", wide: "wide" };

/**
 * What the Designer or the Web designer is told of its brief, or null when it has none (the
 * Videographer's storyboard is told with its pictures: `storyboardNote`). `photos`: the ids of the
 * photos the Designer's task was given that can still be read, in the order it is shown them, so a
 * picture's own photos are named by their place. `most`: how many the image model takes with one picture.
 */
export function briefNote(role: RoleId, brief: TaskBrief | null | undefined, photos: readonly string[] = [], most = Number.MAX_SAFE_INTEGER): string | null {
  if (role === "social" && brief?.posts) return `[How many posts]\nWrite exactly ${String(brief.posts)} ${brief.posts === 1 ? "post" : "posts"}, each a block of its own under its own "### Post:" heading. The person was promised this number: never fewer.${brief.mix ? `\n${mixNote(brief.mix, brief.posts)}` : ""}`;
  if (role === "designer" && brief?.pictures?.length) {
    const there = new Set(photos);
    const rows = brief.pictures.map((picture, index) => {
      return `${String(index + 1)}. ${picture.shows}${shownNote(pictureSource(picture.products, there, most), photos)}${picture.format ? ` | format: ${FORMAT_WORDS[picture.format]}` : ""}${picture.on ? ` | ${onPlacedNote(picture.on.place)}` : ""}`;
    });
    return [
      "[What was decided for the pictures]",
      "These pictures were decided with the person before the work reached you. Make them: they are the first pictures of your set, in this order, one block each. What each shows is decided; the composition, the light and the style are yours.",
      ...rows,
      "When you are given posts, every post still gets a picture: give each decided picture to the posts it suits, and for posts none of them suits add pictures after these, in the same direction. A format decided here stands, unless the post's channel does not take it.",
    ].join("\n");
  }
  if (role === "web" && brief?.page && (brief.page.purpose || brief.page.sections.length > 0)) {
    return [
      "[What was decided for the page]",
      ...(brief.page.purpose ? [`What the page is for: ${brief.page.purpose}`] : []),
      ...(brief.page.sections.length > 0 ? ["Its sections, in this order, and what each must say or show:", ...brief.page.sections.map((section, index) => `${String(index + 1)}. ${section}`)] : []),
      "This was decided with the person: write the page to it. The layout and the words are yours.",
    ].join("\n");
  }
  return null;
}
