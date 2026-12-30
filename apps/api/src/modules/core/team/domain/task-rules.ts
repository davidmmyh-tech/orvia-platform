/**
 * The rules of running a task (docs/features/plan-and-tasks.md): what a role is asked, which
 * refusals only pause a task, and when a working task counts as stuck. Pure, so each rule is
 * tested alone.
 */
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import type { TaskMake as StoredMake } from "@/generated/prisma/client";
import type { LogoSide } from "@/modules/core/files/files.module";
import { type CampaignStyle, styleNote } from "./campaign-styles";
import { PRODUCT_MAKES } from "./product-rules";
import { instructionsOf, type RoleId, type Told } from "./roles";
import { directionNote } from "./task-brief-rules";
import { VIDEO_MAKE } from "./video-rules";

/** What a task makes when it is work from pictures and not its role's usual work: product shots, a 3D model, or a video. Null on a task: none of them. */
export const TASK_MAKES = [...PRODUCT_MAKES, VIDEO_MAKE] as const;
export type TaskMake = (typeof TASK_MAKES)[number];
// The database keeps the same list as an enum: these fail to compile when one has a value the other lacks.
const everyStoredMake: readonly TaskMake[] = [] as StoredMake[];
const everyMakeStored: readonly StoredMake[] = [] as TaskMake[];
void everyStoredMake;
void everyMakeStored;

/** The actions' names in the ledger and the AI call records: a role's writing, and the Designer's picture. */
export const TASK_ACTION = "team.task";
export const DESIGN_ACTION = "team.design";

/** A task working longer than this is stuck: its run is alive and not ending, or the sweep could not recover it. Staff retry or cancel it. */
export const TASK_STUCK_MINUTES = 30;
/**
 * How many times a task whose run died (its worker stopped: a deploy, a crash) is started again by
 * itself. Past that it fails: a task that takes its worker down each time must not run, and
 * charge, for ever.
 */
export const TASK_RECOVERIES = 2;
/** What a task that lost its run does next: once more, or failed. `recoveries`: how many times it was recovered, this one included. */
export const afterLostRun = (recoveries: number): "queued" | "failed" => (recoveries <= TASK_RECOVERIES ? "queued" : "failed");
/** A paused task is tried again by itself after this long. */
export const TASK_PAUSE_MINUTES = 10;
/** The longest note a person writes when asking for changes to a draft. */
export const CHANGE_NOTE_MAX = 1000;

/**
 * Refusals that are not the task's fault and can end by themselves or by the person's doing
 * (credits, a plan, the brief, a switch): the task stays queued with the reason, and is tried again.
 */
export const PAUSE_CODES = ["credits_exhausted", "plan_required", "ai_unavailable", "ai_media_closed", "ai_video_closed", "brief_incomplete"] as const;
/** Why a task failed: the product's photo is gone (for a video: it has no picture to start from), the photo does not show what was asked for, a picture a video was to be made of shows a person's face (which ones: `campaign_tasks.face_file_ids`), or the model gave nothing usable. */
export const FAIL_CODES = ["photo_missing", "photo_mismatch", "picture_has_face", "failed"] as const;
export const TASK_ERRORS = [...PAUSE_CODES, ...FAIL_CODES] as const;
export type TaskError = (typeof TASK_ERRORS)[number];

export const isPauseCode = (code: string): code is (typeof PAUSE_CODES)[number] => (PAUSE_CODES as readonly string[]).includes(code);
/**
 * The pauses a person can end themselves: credits to buy, a plan to choose, a brief to finish. A
 * task paused for one of these waits for the person, so the tasks list counts it with what needs
 * them; the others (the service, a switch staff hold) end without them.
 */
export const PERSON_ENDS_CODES = ["credits_exhausted", "plan_required", "brief_incomplete"] as const satisfies readonly (typeof PAUSE_CODES)[number][];
/** Whether a task waits for the person: a draft to review, a failure to run again, or a pause they can end. */
export const needsPerson = (task: { status: string; error: string | null }): boolean =>
  task.status === "in_review" || task.status === "failed" || (task.status === "queued" && (PERSON_ENDS_CODES as readonly string[]).includes(task.error ?? ""));

/**
 * Whether a person may approve a draft: anyone in the workspace approves a plan's draft and a 3D
 * model's preview; approving other work asked for directly saves its files to the workspace's,
 * which only those who manage them may do.
 */
export const mayApprove = (task: { campaignId: string | null; preview: boolean }, managesFiles: boolean): boolean => task.campaignId !== null || task.preview || managesFiles;

/** The system turn of a task: the role's instructions (for product shots, the shots'; for a product scene, the scene's: `told`), then the brief. Fixed per workspace, role and what it is told, so the provider's cache can hit. */
export const taskSystemTurn = (role: RoleId, brief: string, told: Told | null = null): TextTurn => ({ role: "system", content: `${instructionsOf(role, told)}\n\n${brief}` });

/**
 * Said to whoever makes a picture for a business whose store has a template (the Designer, for a
 * campaign's pictures and for product shots): the template's look, in its own words (`look` in @orvistra/templates), and
 * how far it goes. One text, for a task and for a store's own pictures.
 */
export const lookNote = (look: string): string =>
  `[The store's look]\n${look}\nThe business's online store is drawn in this look, so a picture made for the business fits it: where the task leaves the setting, the light, the mood or the composition open, choose them from this look. What the task and the person ask for comes first, and the brand's own colours and style in the brief still lead. A product in a photo is never changed to fit.`;

/** Said to the Designer of a campaign that was given the product's photo: each picture is drawn from it. */
export const PRODUCT_FROM_PHOTO =
  '[The product]\nThe image model is given the person\'s photo of the product with every picture, and draws the product from it, unchanged. So every picture shows the product: write it as "the product in the photo", say only where it stands, how many, the setting, the light and what is around it, and never describe its look, pack, label, colour or size. Its colours stay exactly those of the photo: a warm or coloured light belongs to the setting, never to the product.';
/** What a picture with no product shows: said wherever the Designer is told to make one. */
export const GENERIC_PICTURE =
  "A generic picture is in the business's identity and about its occasion: the brand's own colours and style from the brief, carried by a setting, a surface, light, shapes or textures, with calm room in it. When the campaign, the task or the post is for an occasion or a season (Ramadan, Eid, Mother's Day, back to school, summer, a sale), it is recognised at a glance by one or two true signs of it (a lit lantern and a crescent, flowers and a ribbon, notebooks and pencils), in the brand's colours; with none, it matches what the post is about. Those signs are decoration, never something the business sells, and an occasion nobody named is not added.";
/** Said to the Designer of a campaign whose pictures do not all show the same product: which each shows is in its decided pictures (briefNote). */
export const PRODUCTS_BY_PICTURE =
  '[The products]\nThis campaign\'s pictures do not all show the same thing. With each picture, the image model is given only the photos named for it below, and draws those products from them, unchanged. So each picture shows exactly the products named for it, and no other: one, several together, or none. Write one as "the product in the photo"; write several as "the first product", "the second product", in the order they are listed, and say how they stand together so that each is whole and clear. Never describe a product\'s look, pack, label, colour or size, and never write its name in the description. A picture named with no product, and any picture you add to those decided, is generic, with nothing in it that can be taken for something the business sells. You may be shown fewer photos than there are. ' + GENERIC_PICTURE;
const LOGO_AT: Record<LogoSide, string> = { left: "in the top left corner", centre: "at the top, in the middle", right: "in the top right corner" };
/** Said to the Designer of a campaign whose business has a logo: it is put on each picture afterwards (LOGO_MARK), so the picture leaves its place free and draws none. */
export const logoPlaced = (side: LogoSide = "left"): string =>
  `[The logo]\nThe business's own logo is put on every picture after it is drawn: ${LOGO_AT[side]}, the same size and the same place on all of them. So in every picture, say that this place is calm and plain, with no text, no face and nothing of the product there. Never ask for a logo, a wordmark or the business's name drawn as a sign: the real one is added.`;
/**
 * Said to the Designer whenever it is given no photo of the product (a campaign's pictures, and a
 * store's: picturesRequest): the pictures are generic, in the business's identity, and no product
 * is made up. Said whether or not the task names a product, since a post or a decided picture may.
 */
export const PRODUCT_NOT_SHOWN =
  "[The product]\nNo photo of the product was given, so no picture shows the product, its pack, its bottle or can, or its label: drawing it would make it up. This stands over everything else you are given: where the task, a decided picture, a post or a place asks for the product, make a generic picture in its place. " +
  GENERIC_PICTURE +
  " Nothing in it can be taken for something the business sells: no unbranded pack, box, bottle, jar or item standing in for the product. Say in a note before the first picture that the pictures do not show the product because no photo of it was sent.";
/** Sent to the image model itself with every picture the Designer has drawn with no photo of the product, after its description: the rule holds whatever the Designer wrote. */
export const NO_PRODUCT_RULE =
  "No photo of a product was given, so show no product for sale: no pack, box, bottle, jar, can, label or item presented as one, not even plain or unbranded. Where the description names one, leave it out and keep the rest: the setting, the colours, the light, and any decoration of an occasion (a lantern, flowers, a ribbon), as decoration only.";
export const withoutProduct = (prompt: string): string => `${prompt.trim()}\n${NO_PRODUCT_RULE}`;

/** What a role works from: what day it is, for the one that plans days (`today`), the campaign (none for work asked directly) and its direction, what was decided for the task (its brief, as `briefNote` words it), the task, its products and, when it waited for one, that task's approved draft (for the Designer after the Social manager, its posts, numbered); for product shots, that the product's photos are what every shot shows; when it took another task's place (`replaces`), what that one's draft said; and, when changes were asked for, its last draft and the note. */
export function taskRequest(input: { today?: string | null; goal: string | null; summary: string; what: string; products: readonly string[]; startFrom: string | null; posts?: string | null; photo?: boolean; product?: "photo" | "each" | "none" | null; logo?: boolean; logoSide?: LogoSide; look?: string | null; style?: CampaignStyle | null; video?: string | null; direction?: string | null; brief?: string | null; replaces?: string | null; redo?: { draft: string; note: string; picture?: number | null } | null }): TextTurn {
  const parts = [...(input.today ? [input.today] : []), ...(input.goal === null ? [] : [`[Campaign goal]\n${input.goal}`])];
  // The one place a campaign's direction reaches a role: every task of the campaign is given it.
  if (input.direction) parts.push(directionNote(input.direction));
  if (input.photo) parts.push("[The product]\nThe product is the one in the photo, or with several photos, what they show. The image model is given the same photos: every shot shows only this, unchanged.");
  // The Designer in a campaign: a product is shown from its photo or not at all, never from words.
  if (input.product === "photo") parts.push(PRODUCT_FROM_PHOTO);
  else if (input.product === "each") parts.push(PRODUCTS_BY_PICTURE);
  else if (input.product === "none") parts.push(PRODUCT_NOT_SHOWN);
  if (input.logo) parts.push(logoPlaced(input.logoSide));
  if (input.summary) parts.push(`[Summary of the conversation so far]\n${input.summary}`);
  if (input.products.length > 0) parts.push(`[Products this task is about]\n${input.products.join("\n")}`);
  // The Designer after the Social manager: the posts, numbered, in place of the draft they came from.
  if (input.posts) parts.push(`[Posts to make pictures for]\n${input.posts}`);
  else if (input.startFrom) parts.push(`[Approved draft to start from]\n${input.startFrom}`);
  // For a role that makes pictures: what the store they may be shown in looks like.
  // A campaign's own look stands in place of the store's: two would pull a picture apart.
  if (input.style) parts.push(styleNote(input.style));
  else if (input.look) parts.push(lookNote(input.look));
  // What was decided for this piece before it reached the role: the Designer's pictures, the page's sections.
  if (input.brief) parts.push(input.brief);
  // The Videographer: its storyboard, the scenes it carries out and what each starts from (storyboardNote).
  if (input.video) parts.push(input.video);
  // A video asked for with no note: the pictures say what it is of.
  parts.push(`[Your task]\n${input.what || (input.video ? "One video from the pictures." : "")}`);
  // Asked for differently in the chat: a task of its own, that starts from what was there.
  if (input.replaces && !input.redo) parts.push(`[The draft this takes the place of]\nThe person asked for it differently. What your task says comes first: keep of this draft what your task does not change, and add nothing your task does not ask for.\n${input.replaces}`);
  // A person read the draft and asked for changes: the role writes it again, whole.
  // For one picture of a set: only that picture, the others are kept as they are.
  if (input.redo?.picture) parts.push(`[Picture ${String(input.redo.picture)} of your set, as you described it]\n${input.redo.draft}`, `[Changes asked for on this one picture: write this picture again with them, as one block, and no other picture]\n${input.redo.note}`);
  else if (input.redo) parts.push(`[Your last draft]\n${input.redo.draft}`, `[Changes asked for: write the whole draft again with them]\n${input.redo.note}`);
  return { role: "user", content: parts.join("\n\n") };
}

/** Whether a task that started working at `startedAt` is stuck at `now`. */
export const isStuck = (status: string, startedAt: Date | null, now: Date): boolean => status === "working" && startedAt !== null && now.getTime() - startedAt.getTime() > TASK_STUCK_MINUTES * 60_000;
