import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { IN_USE_WORKSPACE } from "@/modules/core/accounts/accounts.module";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { AI_IMAGE_MAX_COUNT, AiRunner, aiUnavailable, AutoApprovals, Campaigns, MediaRunner, type MadeBy, madeBy, nowNote } from "@/modules/core/ai/ai.module";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import type { MediaInput } from "@/infra/providers/media/media.port";
import { BrandKits } from "@/modules/core/brand/brand.module";
import { Briefs } from "@/modules/core/brief/brief.module";
import { artShape, designOf, fitToShape, wordsFirst, Files, type LogoSide, logoSideOf, type PostLayout, UnreadableImage, withLogo } from "@/modules/core/files/files.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { DESIGN_FORMAT_DEFAULT, DESIGN_FORMATS, type DesignFormat, joinPictures, postsForDesign, redonePicture, type SplitPicture, splitPictures } from "./design-rules";
import { LandingPages } from "./landing-pages";
import { MadeVideos } from "./made-videos";
import { missingPosts, morePostsNote, postsTokens, splitPosts } from "./post-rules";
import { Posts } from "./posts";
import { asShot, cleanPrompt, isProductPhotoType, PRODUCT_CONCEPT_ACTION, PRODUCT_MODEL_ACTION, PRODUCT_PREVIEW_ACTION, PRODUCT_PICTURE_OPENING, PRODUCT_SHOT_ACTION, productPicturePrompt, shotsOf, soldAs } from "./product-rules";
import { AUTO_APPROVE_ROLES, isRoleId, makerOf, type RoleId, ROLES } from "./roles";
import { afterLostRun, DESIGN_ACTION, isPauseCode, TASK_ACTION, TASK_PAUSE_MINUTES, type TaskError, taskRequest, taskSystemTurn, withoutProduct } from "./task-rules";
import { shotMovement, shotsNote, shotStill, type VideoShot } from "./video-shots";
import { type CampaignStyle, artFor, campaignLayout, layoutOf, PHOTO_TO_POST, type StyleColors, styledMovement, styledPrompt, styleNote, styleOf } from "./campaign-styles";
import { takeNote } from "./picture-takes";
import { StoreLooks } from "./store-looks";
import { Tasks } from "./tasks";
import { TaskEvent } from "./team.events";
import { pictureSource, severalProducts, togetherRule } from "./picture-products";
import { briefNote, directionNote, readBrief, storyboardOfTask, usesDesignerPictures } from "./task-brief-rules";
import { PutOn } from "./put-on";
import { END_CARD_SECONDS, type LeftOff, type PictureOn, readLeftOff, sameLeftOff } from "./put-on-rules";
import { clipPrompt, clipSeconds, facesIn, FILM_SHAPES, FILM_STILLS, filmOf, joinClips, joinScenes, photoRefusedIn, SCENE_TASK_DEFAULT, type SceneTold, splitClips, splitScenes, stillPrompt, storyboardNote, VIDEO_ACTION, VIDEO_MAKE, VIDEO_SHAPES, VIDEO_SOUND_ACTION, VIDEO_STILL_ACTION } from "./video-rules";
import { type DraftSound, draftSoundOf, readDraftSound, soundIn, soundNote, soundOnlyNote, soundToMake } from "./video-sound-rules";
import type { Storyboard } from "./task-brief-rules";

/**
 * One run per workspace at a time, on every worker. The lock is the run's sign of life: the run
 * renews it every LOCK_BEAT_MS for as long as its process lives, so it is gone LOCK_MS after the
 * worker dies, and a task still "working" in a workspace with no lock has lost its run.
 */
const LOCK_MS = 2 * 60_000;
const LOCK_BEAT_MS = 30_000;
/** Renews the lock only while it is still this run's. */
const RENEW = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], ARGV[2]) end return 0";
const lockOf = (workspaceId: string) => `team-tasks:${workspaceId}`;
/** How often a task was recovered, kept a day: long enough to stop a task that keeps taking its worker down. */
const recoveriesOf = (taskId: string) => `team-tasks:recoveries:${taskId}`;
const RECOVERIES_KEPT_SECONDS = 24 * 60 * 60;
/** The most tasks one job runs before it lets go; what is left is picked up by the next. */
const MAX_PER_RUN = 20;
/** The most workspaces one sweep wakes. */
const SWEEP_WORKSPACES = 200;
/** How far back a task that took another's place looks for a draft to start from: each step is one more change confirmed before anything was made. */
const REPLACED_STEPS = 5;

/** The action a picture is recorded as: a product shot when it is drawn for an ask for shots, from its photos; a campaign's picture otherwise. Both are the Designer's. */
/** A business's logo, as `withLogo` takes it. */
type Logo = { main: Buffer; dark: Buffer | null };
const DESIGN_ACTION_FOR = (shotPhotos: MediaInput[] | null): string => (shotPhotos ? PRODUCT_SHOT_ACTION : DESIGN_ACTION);

/** A waiting task whose time has come: what it waited for is approved, or is gone. */
const READY: Prisma.CampaignTaskWhereInput = { status: "waiting", OR: [{ waitsForId: null }, { waitsFor: { status: "approved" } }] };

const taskSelect = { id: true, workspaceId: true, campaignId: true, role: true, what: true, productIds: true, waitsForId: true, changeNote: true, changePicture: true, changeSound: true, silentFileId: true, make: true, format: true, scenes: true, sceneFileId: true, brief: true, sourceFileIds: true, cleanFileIds: true, seed: true, full: true, askedById: true, plan: { select: { approvedById: true, direction: true, style: true } }, workspace: { select: { accountId: true } } } as const;
type Task = Prisma.CampaignTaskGetPayload<{ select: typeof taskSelect }>;

/** What a task made: its text and, for the Designer (a campaign's pictures, product shots), the set of pictures drawn from it; or a 3D model; or a video. */
interface Made {
  text: string;
  /** The model that wrote the text, or made the 3D model. */
  by?: MadeBy;
  pictures: Array<SplitPicture & { fileId: string; by?: MadeBy }>;
  /** The 3D model made, a workspace file; and whether it is the cheap preview. */
  model?: { fileId: string; preview: boolean };
  /** The Videographer's video, a workspace file; `text` is the line of movement written for each picture, or for a product scene each scene's still and movement. `silentFileId`: the same video without its sound, when one was kept now. `sound`: the sound it has. */
  video?: { fileId: string; silentFileId?: string | null; sound: DraftSound };
  /** What was chosen to be put on it and is not (put-on-rules.ts). Left out: nothing. */
  leftOff?: LeftOff[];
  /** The Web designer's landing page, a draft of the store. */
  pageId?: string;
  /** How many of the posts decided it does not hold, also after it was written again: a person then looks at it, whatever approves by itself. Left out: none. */
  missing?: number;
}

/** The task cannot be made, and trying again as it is would not help. */
class TaskStop extends Error {
  /** `faceFileIds`: for `picture_has_face`, the pictures that show a face. */
  constructor(
    readonly code: TaskError,
    readonly faceFileIds: string[] = [],
  ) {
    super(code);
  }
}

/**
 * Runs tasks into drafts (docs/features/plan-and-tasks.md), in the worker: one at a time per
 * workspace, each one AI action by its role (for the Designer's pictures and product shots,
 * the prompt and then each picture; for a 3D model, the model alone; for a video, the lines of
 * movement and then the video, its clips and their join under one hold, with each product scene's
 * still, a picture with its own hold, drawn before the video). A role is given what was decided
 * for its task: the campaign's direction and the task's brief (task-brief-rules.ts).
 * A task is taken by one run only, so a job run twice makes nothing twice. Credits are held by
 * the runners before a model is called. Never logs a task's or a draft's text.
 */
@Injectable()
export class TaskRunner {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: Tasks,
    private readonly autoApprovals: AutoApprovals,
    private readonly posts: Posts,
    private readonly campaigns: Campaigns,
    private readonly briefs: Briefs,
    private readonly looks: StoreLooks,
    private readonly brand: BrandKits,
    private readonly putOn: PutOn,
    private readonly runner: AiRunner,
    private readonly media: MediaRunner,
    private readonly files: Files,
    private readonly landingPages: LandingPages,
    private readonly madeVideos: MadeVideos,
    private readonly flags: FeatureFlags,
    private readonly clock: Clock,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TaskRunner.name);
  }

  /**
   * Every minute: wakes the workspaces with work nobody is running (a wake that was missed, a
   * task whose wait ended, a paused task due another try). Nothing while the flag `agents` is off.
   */
  async sweep(): Promise<number> {
    if (!(await this.flags.isEnabled("agents"))) return 0;
    await this.recoverLost();
    // Campaigns that are created and have no posts stored yet (docs/features/posts-and-calendar.md).
    await this.posts.catchUp();
    const retryBefore = new Date(this.clock.now().getTime() - TASK_PAUSE_MINUTES * 60_000);
    const rows = await this.prisma.campaignTask.findMany({
      // A locked workspace's tasks wait where they are (renewing-lines.md) and start again once it is unlocked.
      where: { ...IN_USE_WORKSPACE, OR: [{ status: "queued", OR: [{ error: null }, { updatedAt: { lt: retryBefore } }] }, { status: "changes_requested" }, READY] },
      distinct: ["workspaceId"],
      select: { workspaceId: true },
      take: SWEEP_WORKSPACES,
    });
    for (const row of rows) await this.tasks.wake(row.workspaceId);
    return rows.length;
  }

  /**
   * Tasks whose run died (the worker stopped mid-task: a deploy, a crash): "working" in a workspace
   * no run holds. Each is queued again, up to TASK_RECOVERIES times, then failed. What the dead
   * run already spent stays spent; a run that was alive after all finds its task taken back and
   * drops its draft (TaskEvent.lost). Answers how many were queued again.
   */
  async recoverLost(): Promise<number> {
    const working = await this.prisma.campaignTask.findMany({ where: { status: "working", startedAt: { not: null } }, orderBy: { startedAt: "asc" }, take: SWEEP_WORKSPACES, select: { id: true, workspaceId: true, campaignId: true, role: true, startedAt: true } });
    const held = new Map<string, boolean>();
    let recovered = 0;
    for (const task of working) {
      if (!held.has(task.workspaceId)) held.set(task.workspaceId, (await this.redis.exists(lockOf(task.workspaceId))) === 1);
      if (held.get(task.workspaceId)) continue;
      const key = recoveriesOf(task.id);
      const recoveries = await this.redis.incr(key);
      if (recoveries === 1) await this.redis.expire(key, RECOVERIES_KEPT_SECONDS);
      const next = afterLostRun(recoveries);
      // Only as it was read: a run that ended it meanwhile, or staff who took it back, are left alone.
      const { count } = await this.prisma.campaignTask.updateMany({
        where: { id: task.id, status: "working", startedAt: task.startedAt },
        data: next === "queued" ? { status: "queued", error: null, startedAt: null, updatedAt: this.clock.now() } : { status: "failed", error: "failed", updatedAt: this.clock.now() },
      });
      if (count === 0) continue;
      const base = { workspaceId: task.workspaceId, campaignId: task.campaignId, taskId: task.id, role: task.role, recoveries };
      if (next === "queued") {
        recovered += 1;
        this.logger.warn({ event: TaskEvent.recovered, ...base }, "Task lost its run: queued again");
      } else this.logger.error({ event: TaskEvent.gaveUp, ...base }, "Task lost its run again: failed");
    }
    return recovered;
  }

  /** Runs the workspace's ready tasks, oldest first, until none is left. Answers how many drafts were made. */
  async runWorkspace(workspaceId: string): Promise<number> {
    const lock = lockOf(workspaceId);
    const token = randomUUID();
    if ((await this.redis.set(lock, token, "PX", LOCK_MS, "NX")) !== "OK") return 0;
    // A failed beat is the next one's to make up: the lock outlives three of them.
    const beat = setInterval(() => void this.redis.eval(RENEW, 1, lock, token, LOCK_MS).catch(() => undefined), LOCK_BEAT_MS);
    beat.unref();
    try {
      const tried: string[] = [];
      let made = 0;
      while (tried.length < MAX_PER_RUN) {
        // Off: what is queued stays queued, and starts again when it is turned back on.
        if (!(await this.flags.isEnabled("agents"))) break;
        const task = await this.prisma.campaignTask.findFirst({ where: { ...IN_USE_WORKSPACE, workspaceId, id: { notIn: tried }, OR: [{ status: { in: ["queued", "changes_requested"] } }, READY] }, orderBy: [{ createdAt: "asc" }, { position: "asc" }], select: taskSelect });
        if (!task) break;
        tried.push(task.id);
        if (await this.runOne(task)) made += 1;
      }
      return made;
    } finally {
      clearInterval(beat);
      if ((await this.redis.get(lock)) === token) await this.redis.del(lock);
    }
  }

  /** Takes one task, makes its draft and leaves it in review; or leaves it paused or failed with the reason. */
  private async runOne(task: Task): Promise<boolean> {
    const startedAt = this.clock.now();
    const taken = await this.prisma.campaignTask.updateMany({ where: { id: task.id, status: { in: ["queued", "waiting", "changes_requested"] } }, data: { status: "working", error: null, faceFileIds: [], startedAt, updatedAt: startedAt } });
    if (taken.count === 0) return false;
    const base = { accountId: task.workspace.accountId, workspaceId: task.workspaceId, campaignId: task.campaignId, taskId: task.id, role: task.role };
    this.logger.info({ event: TaskEvent.started, ...base }, "Task started");
    const spent = { credits: 0 };
    /** Ends this run of the task, unless staff took it back meanwhile. */
    const end = (tx: Prisma.TransactionClient | PrismaService, status: "queued" | "failed" | "in_review", error: TaskError | null) =>
      tx.campaignTask.updateMany({ where: { id: task.id, status: "working", startedAt }, data: { status, error, credits: { increment: spent.credits }, updatedAt: this.clock.now() } });

    let made: Made | null;
    try {
      made = await this.make(task, spent);
    } catch (error) {
      const code = error instanceof AppException ? error.errorCode : null;
      if (code && isPauseCode(code)) {
        await end(this.prisma, "queued", code);
        this.logger.info({ event: TaskEvent.paused, ...base, errorCode: code, credits: spent.credits }, "Task paused");
        return false;
      }
      const why: TaskError = error instanceof TaskStop ? error.code : "failed";
      // Which pictures show a face is kept with the reason, so the person is told which to change.
      if ((await end(this.prisma, "failed", why)).count > 0 && error instanceof TaskStop && error.faceFileIds.length > 0) await this.prisma.campaignTask.updateMany({ where: { id: task.id, status: "failed", startedAt }, data: { faceFileIds: error.faceFileIds } });
      this.logger.warn({ event: TaskEvent.failed, ...base, errorCode: code ?? why, credits: spent.credits, ...(error instanceof TaskStop || error instanceof AppException ? {} : { err: error }) }, "Task failed");
      return false;
    }
    if (!made) {
      await end(this.prisma, "failed", "failed");
      this.logger.warn({ event: TaskEvent.failed, ...base, errorCode: "failed", credits: spent.credits }, "Task failed");
      return false;
    }
    const draft = made;
    const version = await this.prisma.$transaction(async (tx) => {
      if ((await end(tx, "in_review", null)).count === 0) return null;
      // The changes asked for are in this draft now. A video made anew is kept without its sound from now, so its sound can be made again alone.
      await tx.campaignTask.updateMany({ where: { id: task.id }, data: { changeNote: null, changePicture: null, changeSound: false, ...(draft.video?.silentFileId ? { silentFileId: draft.video.silentFileId } : {}) } });
      const last = await tx.taskDraft.aggregate({ where: { taskId: task.id }, _max: { version: true } });
      const next = (last._max.version ?? 0) + 1;
      const now = this.clock.now();
      const saved = await tx.taskDraft.create({ data: { taskId: task.id, workspaceId: task.workspaceId, version: next, text: draft.text, fileId: draft.pictures[0]?.fileId ?? draft.model?.fileId ?? draft.video?.fileId ?? null, preview: draft.model?.preview ?? false, pageId: draft.pageId ?? null, ...(draft.video ? { sound: draft.video.sound as unknown as Prisma.InputJsonObject } : {}), ...(draft.leftOff?.length ? { leftOff: draft.leftOff as unknown as Prisma.InputJsonArray } : {}), ...draft.by, credits: spent.credits, createdAt: now }, select: { id: true } });
      if (draft.pictures.length > 0) await tx.taskDraftPicture.createMany({ data: draft.pictures.map((picture, position) => ({ draftId: saved.id, workspaceId: task.workspaceId, position, format: picture.format, forPosts: picture.forPosts, prompt: picture.prompt, fileId: picture.fileId, ...picture.by, createdAt: now })) });
      return next;
    });
    if (version === null) {
      this.logger.warn({ event: TaskEvent.lost, ...base, credits: spent.credits }, "Task was taken back while it ran: its draft is dropped");
      return false;
    }
    this.logger.info({ event: TaskEvent.draftMade, ...base, version, credits: spent.credits, pictures: draft.pictures.length, leftOff: draft.leftOff?.length ?? 0, ...(draft.missing ? { missingPosts: draft.missing } : {}) }, "Draft made");
    // A role that approves by itself (plan 15): its draft is approved now, as a person would.
    const approver = !draft.missing && AUTO_APPROVE_ROLES.includes(task.role as RoleId) ? await this.autoApprovals.approver(task.workspaceId, task.role) : null;
    if (approver) await this.tasks.autoApprove({ id: task.id, workspaceId: task.workspaceId, accountId: task.workspace.accountId, campaignId: task.campaignId, role: task.role }, approver);
    // A film made for a store's template goes in its place, where that store takes it by itself.
    if (draft.video && !task.campaignId) await this.madeVideos.tell({ taskId: task.id, workspaceId: task.workspaceId, accountId: task.workspace.accountId, fileId: draft.video.fileId });
    return true;
  }

  /** The role's work: a text, for the Designer the pictures made from it, for the Product designer a 3D model, and for the Videographer a video. Null when a model gave nothing usable. */
  private async make(task: Task, spent: { credits: number }): Promise<Made | null> {
    const { workspaceId, campaignId } = task;
    const accountId = task.workspace.accountId;
    const role = task.role;
    // A role that no longer exists in code.
    if (!isRoleId(role)) throw new TaskStop("failed");
    // Files made are kept under the person who approved the plan, or who asked directly.
    const who = { accountId, workspaceId, userId: task.plan?.approvedById ?? task.askedById, role: task.role, name: await this.nameFor(task) };
    const charge = async (credits: number) => {
      spent.credits += credits;
      if (campaignId) await this.campaigns.charged(campaignId, credits);
    };
    if (task.make === "model3d") return this.model(task, who, charge);
    // A video is the Videographer's, asked in its studio or given by a plan (whose task is created with the same `make`).
    if (task.make === VIDEO_MAKE || role === makerOf(VIDEO_MAKE)) return this.video(task, role, who, charge);
    if (ROLES[role].output === "site") return this.landingPage(task, who, charge);
    // Product shots, the Designer's (roles.ts, makerOf): every shot is made from the product's photos, the person's reference, as many as the image model takes. An ask always has one (productAskProblem); a task with none left stops as `photo_missing`, and is never drawn from words.
    const photos = !task.make ? null : (await this.photosOf(workspaceId, task.sourceFileIds)).slice(0, Math.max(1, (await this.media.limits("image"))?.maxInputs ?? 1));
    // The Designer of a campaign, given the product's photos (plan-and-tasks.md, The Designer's pictures): each picture is drawn from those of the products it shows (`sourceOf` below). None, or none the image model can take: the pictures are generic, in the brand's identity, and show no product.
    const most = role === "designer" && !task.make && task.sourceFileIds.length > 0 ? ((await this.media.limits("image"))?.maxInputs ?? 0) : 0;
    const given = most > 0 ? await this.photosThere(workspaceId, task.sourceFileIds) : new Map<string, MediaInput>();
    // The Designer of a campaign puts the business's logo on what it makes, when there is one (plan-and-tasks.md, The Designer's pictures).
    const logo = role === "designer" && !task.make ? await this.logoOf(task) : null;
    // Throws `brief_incomplete`: the task waits for the brief.
    const [brief, { products }] = await Promise.all([this.briefs.compiled(workspaceId), this.briefs.get(workspaceId)]);
    const context = campaignId ? await this.campaigns.forPlanning(workspaceId, campaignId, false) : null;
    const startFrom = task.waitsForId ? await this.prisma.taskDraft.findFirst({ where: { taskId: task.waitsForId }, orderBy: { version: "desc" }, select: { text: true, task: { select: { role: true } } } }) : null;
    // The Designer after the Social manager makes a picture for each post: it is given the posts, numbered as they are stored.
    const posts = role === "designer" && startFrom?.task.role === "social" ? postsForDesign(splitPosts(startFrom.text)) : null;
    const last = task.changeNote ? await this.prisma.taskDraft.findFirst({ where: { taskId: task.id }, orderBy: { version: "desc" }, select: { text: true, leftOff: true, pictures: { orderBy: { position: "asc" }, select: { format: true, forPosts: true, prompt: true, fileId: true, model: true, provider: true } } } }) : null;
    // Changes for one picture of the set: only it is written and drawn again.
    const one = last && task.changePicture ? (last.pictures[task.changePicture - 1] ?? null) : null;
    const redo = last && task.changeNote ? (one ? { draft: one.prompt, note: task.changeNote, picture: task.changePicture } : { draft: last.text, note: task.changeNote }) : null;
    const replaced = redo ? null : await this.replacedDraft(task.id, role);
    // The campaign's look goes with every picture drawn for it, in the same words, whatever the Designer wrote.
    const { style, colors } = await this.styleOfTask(task);
    // And with the room a designed post needs: its picture is cut to a window, so the subject keeps to the middle.
    // A campaign's set opens with a post of words; work asked on its own has no opening post.
    const layout = campaignId ? campaignLayout(style) : layoutOf(style);
    const post = { layout, logo: logo !== null };
    /** The size a designed post's picture is asked in: the shape of its design's window, so little of it is cut. Null: the post's own. */
    const artOf = (on: PictureOn | null | undefined, number: number, format: DesignFormat): readonly [number, number] | null => {
      if (on?.place !== "headline") return null;
      const [width, height] = DESIGN_FORMATS[format];
      const shape = artShape(designOf(layout, number, on.design), width, height);
      return shape === null || shape === format ? null : DESIGN_FORMATS[shape];
    };
    // What was decided for this task before it was made: the Designer's pictures, the Social manager's posts.
    const decided = task.make ? null : readBrief(role, task.brief, { files: null, plan: true });
    // A picture added to those decided shows the product only while the whole campaign is surely about that one: a post may be about another.
    const onlyProduct = given.size > 0 && (!decided?.pictures || task.productIds.length === 1) && !(await this.aboutSeveral(task, products));
    /** What the picture at this place of the set shows, and from which photos. */
    const sourceOf = (index: number) => pictureSource(decided?.pictures?.[index]?.products ?? (!onlyProduct ? [] : [{ name: null, photos: [...given.keys()] }]), new Set(given.keys()), most);
    const photosAt = (index: number): MediaInput[] | null => {
      const from = sourceOf(index).photos.map((id) => given.get(id)!);
      return from.length > 0 ? from : null;
    };
    /** A post of words shows no product: its backdrop is asked for with no photo and no product in its description. */
    const worded = (index: number, number: number): boolean => {
      const on = decided?.pictures?.[index]?.on ?? null;
      return on?.place === "headline" && wordsFirst(designOf(layout, number, on.design));
    };
    /** `number`: the picture's place in the set as it is kept, from 1, which says its design. */
    const styled = (picture: SplitPicture, index: number, number: number): SplitPicture => {
      const on = decided?.pictures?.[index]?.on ?? null;
      const source = photos ? null : sourceOf(index);
      const shows = worded(index, number) ? withoutProduct(picture.prompt) : source === null ? picture.prompt : source.photos.length === 0 ? withoutProduct(picture.prompt) : [picture.prompt, togetherRule(source)].filter(Boolean).join("\n\n");
      // In a campaign a picture that shows a product has its take, in turn after the opening post.
      const shown = !worded(index, number) && (source === null ? (photos?.length ?? 0) > 0 : source.photos.length > 0);
      const take = campaignId && shown ? [takeNote(Math.max(1, number - 1))] : [];
      return { ...picture, prompt: [styledPrompt(shows, style, colors), ...take, ...(on?.place === "headline" ? [artFor(designOf(layout, number, on.design)), ...(source === null ? (photos?.length ?? 0) > 0 : source.photos.length > 0) && !worded(index, number) ? [PHOTO_TO_POST] : []] : [])].join("\n\n") };
    };
    // Whoever makes a picture is told what the store looks like, so the picture belongs on its pages.
    const look = ROLES[role].output === "media" ? await this.looks.of(workspaceId) : null;
    // The writer is shown the photo when the model in use reads pictures; the image model is given it either way.
    const seen = photos ?? [...given.values()];
    const shown = seen.length > 0 && (await this.runner.readsImages()) === true ? seen.slice(0, AI_IMAGE_MAX_COUNT).map((photo) => photo.bytes) : [];
    const sameInAll = onlyProduct && (decided?.pictures ?? []).every((_, index) => photosAt(index) !== null && sourceOf(index).left.length === 0);
    const product = role === "designer" && !task.make ? (given.size === 0 ? "none" : sameInAll ? "photo" : "each") : null;

    // The Social manager plans the days its posts go out on, so it is told what day it is.
    const turns: TextTurn[] = [taskSystemTurn(role, brief, task.make), taskRequest({ today: role === "social" ? nowNote(this.clock.now()) : null, goal: context?.goal ?? null, summary: context?.summary ?? "", photo: photos !== null, what: task.what, products: products.filter((product) => task.productIds.includes(product.id)).map((product) => product.name), startFrom: startFrom?.text ?? null, posts, product, logo: logo !== null, logoSide: logo?.side, look, style: ROLES[role].output === "media" ? style : null, direction: task.plan?.direction ?? null, brief: briefNote(role, decided, [...given.keys()], most), replaces: replaced?.text, redo })];
    // The changes a person asked for on a draft may be fewer posts: their word stands over the number decided before.
    const postsAsked = redo ? null : (decided?.posts ?? null);
    const ask = async (asked: TextTurn[]) => {
      const started = await this.runner.start({ accountId, workspaceId, action: TASK_ACTION, role, turns: asked, maxOutputTokens: postsTokens(ROLES[role].maxOutputTokens, decided?.posts ?? null), cache: "1h", ...(shown.length > 0 ? { images: shown } : {}) });
      const outcome = await started.run(new AbortController().signal, () => undefined);
      await charge(outcome.credits);
      return outcome;
    };
    const written = await ask(turns);
    const text = written.text.trim();
    if (written.status !== "complete" || text === "") return null;
    if (ROLES[role].output !== "media") {
      const missing = missingPosts(text, postsAsked);
      if (missing === 0) return { text, pictures: [], by: madeBy(written) };
      // Fewer posts than were decided: told so once, and the fuller draft is the one kept. Refused or failed (no credits), the first stands.
      const again = await ask([...turns, { role: "assistant", content: text }, { role: "user", content: morePostsNote(postsAsked!, missing) }]).catch((error: unknown) => {
        if (error instanceof AppException) return null;
        throw error;
      });
      const second = again?.status === "complete" ? again.text.trim() : "";
      const left = second === "" ? missing : missingPosts(second, postsAsked);
      this.logger.warn({ event: TaskEvent.postsMissing, workspaceId, campaignId, taskId: task.id, asked: postsAsked, missing, left }, "A draft held fewer posts than were decided");
      return left < missing ? { text: second, pictures: [], by: madeBy(again!), missing: left } : { text, pictures: [], by: madeBy(written), missing };
    }

    if (last && one) {
      const redone = redonePicture(one, text);
      if (!redone) return null;
      const again = photos ? asShot(redone) : redone;
      // A shot made again starts from the set's picture of the product, like the others; that picture itself, from the photos.
      const first = last.pictures[0];
      const from = photos && task.changePicture !== 1 && first?.fileId && first.prompt.startsWith(PRODUCT_PICTURE_OPENING) ? await this.photosOf(workspaceId, [first.fileId]) : photos;
      // What was decided to go on that picture goes on it again, read anew; what the others were left without stays said.
      const leftOff = readLeftOff(last.leftOff).filter((left) => left.picture !== task.changePicture);
      const drawn = await this.draw(who, styled(again, task.changePicture! - 1, task.changePicture!), worded(task.changePicture! - 1, task.changePicture!) ? null : (from ?? photosAt(task.changePicture! - 1)), DESIGN_ACTION_FOR(from), logo, false, this.marksOf(workspaceId, decided?.pictures?.[task.changePicture! - 1]?.on ?? null, task.changePicture!, leftOff, { ...post, size: DESIGN_FORMATS[again.format] }), artOf(decided?.pictures?.[task.changePicture! - 1]?.on ?? null, task.changePicture!, again.format));
      await charge(drawn.credits);
      if (!drawn.file) return null;
      // The rest of the set is kept: the same pictures, in the new draft. One whose file is gone is left out.
      const kept = last.pictures.map(({ model, provider, ...picture }, index) => (index === task.changePicture! - 1 ? { ...again, fileId: drawn.file!.id, by: madeBy(drawn) } : { ...picture, ...(model && provider ? { by: { model, provider } } : {}) })).filter((picture): picture is Made["pictures"][number] => picture.fileId !== null);
      return { text: joinPictures(kept), pictures: kept, by: madeBy(written), leftOff };
    }

    const pictures: Made["pictures"] = [];
    const asked = photos ? shotsOf(text) : splitPictures(text);
    // The Designer wrote no shot: the photo does not show what was asked for (SHOTS_NOTE). Nothing is drawn from its note.
    if (photos && asked.length === 0) throw new TaskStop("photo_mismatch");
    // A photo of the product as it is sold is the reference: the shots are drawn straight from it. Only when
    // the Designer said the product is sold another way than the photo shows is it drawn first from the photos, alone:
    // the set's first picture, and what every shot is then drawn from.
    let from = photos;
    const sold = photos ? soldAs(text) : "";
    if (photos && sold !== "") {
      const product: SplitPicture = { forPosts: [], format: DESIGN_FORMAT_DEFAULT, prompt: productPicturePrompt(sold) };
      const base = await (await this.media.start({ kind: "image", ...who, action: PRODUCT_CONCEPT_ACTION, use: "product_reference", prompt: product.prompt, width: DESIGN_FORMATS[DESIGN_FORMAT_DEFAULT][0], height: DESIGN_FORMATS[DESIGN_FORMAT_DEFAULT][1], format: "png", inputs: photos })).run();
      await charge(base.credits);
      if (!base.file) return null;
      pictures.push({ ...product, fileId: base.file.id, by: madeBy(base) });
      from = await this.photosOf(workspaceId, [base.file.id]);
    }
    // The first pictures of the set are the decided ones, in order (briefNote), and each is drawn from the photos of its own products.
    const leftOff: LeftOff[] = [];
    for (const [index, picture] of asked.entries()) {
      try {
        // A decided picture carries what was decided to go on it; what could not go on is said with the picture's place in the set as it is kept.
        const said: LeftOff[] = [];
        const drawn = await this.draw(who, styled(picture, index, pictures.length + 1), worded(index, pictures.length + 1) ? null : (from ?? photosAt(index)), DESIGN_ACTION_FOR(from), logo, false, this.marksOf(workspaceId, decided?.pictures?.[index]?.on ?? null, pictures.length + 1, said, { ...post, size: DESIGN_FORMATS[picture.format] }), artOf(decided?.pictures?.[index]?.on ?? null, pictures.length + 1, picture.format));
        await charge(drawn.credits);
        if (drawn.file) {
          pictures.push({ ...picture, fileId: drawn.file.id, by: madeBy(drawn) });
          leftOff.push(...said);
        }
      } catch (error) {
        // The first picture decides for the task (paused, or failed). After it, what is drawn is kept: it is paid for.
        if (pictures.length === (from === photos ? 0 : 1)) throw error;
        this.logger.warn({ event: TaskEvent.setCutShort, workspaceId, campaignId, taskId: task.id, pictures: pictures.length, errorCode: error instanceof AppException ? error.errorCode : "failed" }, "A set of pictures was cut short");
        break;
      }
    }
    return pictures.length > 0 ? { text, pictures, by: madeBy(written), leftOff } : null;
  }

  /**
   * The last draft of the work this task took the place of (`replacedById`), when the same role made
   * it: what the person did not speak of is kept from it. One replaced before anything was made
   * leads to the one it took the place of itself. Null: there is none.
   */
  private async replacedDraft(taskId: string, role: string): Promise<{ text: string; pageId: string | null } | null> {
    for (let id = taskId, step = 0; step < REPLACED_STEPS; step += 1) {
      const before = await this.prisma.campaignTask.findFirst({ where: { replacedById: id, role }, orderBy: { createdAt: "desc" }, select: { id: true, drafts: { orderBy: { version: "desc" }, take: 1, select: { text: true, pageId: true } } } });
      if (!before) return null;
      if (before.drafts[0]) return before.drafts[0];
      id = before.id;
    }
    return null;
  }

  /** A campaign's landing page, made by the store's pages: a new one, or the page of the task this one took the place of, written again. */
  private async landingPage(task: Task, who: { accountId: string; workspaceId: string; userId: string | null }, charge: (credits: number) => Promise<void>): Promise<Made | null> {
    // The store's address, custom pages or room for one more went after the plan was approved.
    const last = await this.prisma.taskDraft.findFirst({ where: { taskId: task.id }, orderBy: { version: "desc" }, select: { pageId: true } });
    const pageId = last?.pageId ?? (await this.replacedDraft(task.id, task.role))?.pageId ?? null;
    if (!task.campaignId || (!pageId && !(await this.landingPages.offered(task.workspaceId)))) throw new TaskStop("failed");
    const [campaign, startFrom] = await Promise.all([
      this.prisma.campaign.findUniqueOrThrow({ where: { id: task.campaignId }, select: { title: true } }),
      task.waitsForId ? this.prisma.taskDraft.findFirst({ where: { taskId: task.waitsForId }, orderBy: { version: "desc" }, select: { text: true } }) : null,
    ]);
    // What was decided for the page, and the campaign's direction, go with what the task says: the page's own module words the rest.
    const pageStyle = styleOf(task.plan?.style);
    const page = readBrief("web", task.brief, { files: null });
    const decided = briefNote("web", page);
    const what = [task.what, ...(task.plan?.direction ? [directionNote(task.plan.direction)] : []), ...(pageStyle ? [styleNote(pageStyle)] : []), ...(decided ? [decided] : [])].join("\n\n");
    const made = await this.landingPages.make({ ...who, campaignId: task.campaignId, title: campaign.title, what, startFrom: startFrom?.text ?? null, kind: page?.page?.kind ?? null, sectioned: (page?.page?.sections ?? []).length > 0, pageId, note: task.changeNote }, charge);
    return made ? { text: made.text, pictures: [], pageId: made.pageId, by: made.by } : null;
  }

  /**
   * A 3D model of the product: its cheap preview, or the full model once a person approved the
   * preview (`full`). Both are asked from the same photos with the same seed, so a model that
   * takes one makes the same shape twice. With no photo there is no model: a product
   * is never drawn from words.
   */
  private async model(task: Task, who: { accountId: string; workspaceId: string; userId: string | null }, charge: (credits: number) => Promise<void>): Promise<Made | null> {
    const most = Math.max(1, (await this.media.limits("model3d"))?.maxInputs ?? 1);
    // The product alone is drawn once, and the preview and the full model are both made from it.
    let fileIds = task.cleanFileIds;
    if (fileIds.length === 0) {
      const alone = await this.productAlone(task, who, most, charge);
      if (!alone) return null;
      fileIds = alone;
      await this.prisma.campaignTask.update({ where: { id: task.id }, data: { cleanFileIds: fileIds } });
    }
    const photos = await this.photosOf(task.workspaceId, fileIds);
    // A preview is a step on the way: it is not one of the workspace's files.
    const made = await (await this.media.start({ kind: "model3d", ...who, working: !task.full, action: task.full ? PRODUCT_MODEL_ACTION : PRODUCT_PREVIEW_ACTION, inputs: photos.slice(0, most), detail: task.full ? "full" : "preview", materials: task.full, ...(task.seed === null ? {} : { seed: task.seed }) })).run();
    await charge(made.credits);
    // A model is made from the photos alone: its draft has no text.
    return made.file ? { text: "", pictures: [], by: madeBy(made), model: { fileId: made.file.id, preview: !task.full } } : null;
  }

  /**
   * One video from its storyboard (docs/features/videos.md, Making it): the scenes in order, each
   * one clip. A picture scene is a picture of the workspace (or, for a plan's video, the n-th
   * picture of the Designer's task it waits for), placed whole in the video's shape (`fitToShape`):
   * the first frame of its clip as it is. A product scene is drawn first: the image model draws its opening still from
   * the person's photos of the product (and their scene example, when one was given), the product
   * exactly as the photos show it, as product shots are, and that still, in the video's shape,
   * is the first frame of its clip. The Videographer writes one line of movement per scene (and
   * for a product scene what its still shows around the product), from what was decided for each;
   * the media runner then makes a clip from each frame and its line and joins them. The stills are
   * working files, never drafts of their own; the first frame is the poster. Nothing is written,
   * and nothing charged, while a video cannot be made: the task then waits. A picture that shows a
   * person's face stops the task (`picture_has_face`), and photos that do not show the product
   * well do (`photo_mismatch`), with only the text charged. A film played by a page's scroll
   * (`scroll`) is one shot through its scenes' moments: its later stills are drawn from the first. Each still has its own hold and is
   * charged as made: one that fails ends the video with the earlier ones paid for. Changes asked
   * for make the whole video again, except a change of its sound alone (`videoSound`).
   *
   * Its sound (docs/features/videos.md, Sound) is the storyboard's: light music unless it says
   * none, a voiceover when it says one. In the same answer as the clips the Videographer writes
   * the script when the person wrote none, and the music's mood when none was decided
   * (`soundNote`, `soundIn`); the media runner makes the music and the voice and mixes them on.
   * Sound never fails the video: a part no model makes, or that could not be made, is left out,
   * and the draft says which (`DraftSound`).
   */
  private async video(task: Task, role: RoleId, who: { accountId: string; workspaceId: string; userId: string | null; role: string }, charge: (credits: number) => Promise<void>): Promise<Made | null> {
    const { workspaceId, campaignId } = task;
    // A task that has a draft was made before: a storyboard of it that says nothing of sound is a silent video's.
    const board = storyboardOfTask(task, task.silentFileId !== null || (await this.prisma.taskDraft.count({ where: { taskId: task.id } })) > 0);
    // A video is never made from nothing.
    if (!board) throw new TaskStop("photo_missing");
    if (task.changeSound) return this.videoSound(task, board, role, who, charge);
    const shape = board.shape;
    // A film played by a page's scroll: its scenes are the moments of one shot, each clip going from one to the next (videos.md, A film played by the scroll).
    const film = board.scroll === true;
    const [width, height] = (film ? FILM_SHAPES : VIDEO_SHAPES)[shape];
    const withProduct = board.scenes.some((scene) => scene.kind === "product");

    // Before anything is written: the text would be paid for each time the task is tried again.
    const seconds = await this.clipLength();
    const image = withProduct ? await this.media.limits("image") : null;
    if (withProduct && !image) throw (await this.flags.isEnabled("ai_media")) ? aiUnavailable("No picture can be made now") : new AppException(ErrorCode.ai_media_closed, HttpStatus.FORBIDDEN, "Designs and 3D models are off (flag ai_media)");
    const most = Math.max(1, image?.maxInputs ?? 1);
    // A later moment is drawn from the product's photos and the first moment's still, and a clip is given both its ends: without either, the film is its first moment alone. Decided before anything is drawn, so nothing is paid for that is not used.
    const chained = film && (await this.media.limits("video"))?.lastFrame === true && (!withProduct || most >= 2);
    const planned = film ? board.scenes.slice(0, filmOf(board.scenes.length, chained).moments) : board.scenes;

    // What each scene starts from. A picture deleted since, or that no longer reads, is left out: the video is made of the others.
    const designed = usesDesignerPictures(board) ? await this.designedPictures(task.waitsForId) : [];
    type Ready = ({ kind: "picture"; fileId: string; frame: Buffer; line: string } | { kind: "product"; photos: MediaInput[]; example: MediaInput | null; drawnWithExample: boolean; line: string }) & { shot: VideoShot | null };
    const ready: Ready[] = [];
    for (const scene of planned) {
      if (scene.kind === "picture") {
        const fileId = scene.fileId ?? (scene.picture ? designed[scene.picture - 1] : undefined);
        const picture = fileId ? await this.files.pictureBytes(workspaceId, fileId) : null;
        if (!fileId || !picture) continue;
        try {
          ready.push({ kind: "picture", fileId, frame: await fitToShape(picture.bytes, width, height), line: scene.line, shot: scene.shot ?? null });
        } catch (error) {
          if (!(error instanceof UnreadableImage)) throw error;
        }
        continue;
      }
      // The scene example, when it is still there and the image model takes a second picture: sent last, after the product's photos. Gone since, the scene is drawn without it.
      const later = film && ready.length > 0;
      // Of a film's later moments, the place is the first moment's: no other example is followed.
      const given = scene.example && !later ? await this.files.pictureBytes(workspaceId, scene.example) : null;
      const example: MediaInput | null = given && isProductPhotoType(given.mimeType) ? { bytes: given.bytes, mimeType: given.mimeType } : null;
      const drawnWithExample = example !== null && most >= 2;
      // The product's photos, the reference of the still. Throws `photo_missing` when none is left: a product is never drawn from words.
      const photos = (await this.photosOf(workspaceId, scene.photos)).slice(0, drawnWithExample || later ? most - 1 : most);
      ready.push({ kind: "product", photos, example, drawnWithExample, line: scene.line, shot: scene.shot ?? null });
    }
    if (ready.length === 0) throw new TaskStop("photo_missing");

    // Throws `brief_incomplete`: the task waits for the brief.
    const [brief, { products }] = await Promise.all([this.briefs.compiled(workspaceId), this.briefs.get(workspaceId)]);
    const context = campaignId ? await this.campaigns.forPlanning(workspaceId, campaignId, false) : null;
    // A plan's video after the Designer: what the Designer wrote for its pictures says what each shows.
    const startFrom = task.waitsForId ? await this.prisma.taskDraft.findFirst({ where: { taskId: task.waitsForId }, orderBy: { version: "desc" }, select: { text: true } }) : null;
    const last = task.changeNote ? await this.prisma.taskDraft.findFirst({ where: { taskId: task.id }, orderBy: { version: "desc" }, select: { text: true } }) : null;
    const seen = (await this.runner.readsImages()) === true;
    const forShots = shotsNote(ready.map((scene) => scene.shot), withProduct ? "Scene" : "Clip");
    const told: SceneTold[] = ready.map((scene) => (scene.kind === "picture" ? { kind: "picture", line: scene.line } : { kind: "product", photos: scene.photos.length, example: scene.example !== null, line: scene.line }));
    // What of the sound can be made now: the Videographer writes only for a part that will be.
    const offered = await this.media.soundOptions();
    // The end card is read and drawn before anything is written: it says how long the video is, and its sound runs under it.
    const ending = await this.putOn.videoEnding(workspaceId, board.on, { width, height });
    const length = seconds * (film ? filmOf(ready.length, chained).clips : ready.length) + (ending.picture ? END_CARD_SECONDS : 0);
    const forSound = soundNote({ sound: board.sound, seconds: length, music: offered.music, voice: offered.voices.some((voice) => voice.languages.includes(board.sound.voice.language)) });
    // A campaign's video wears the look of its pictures: in each still, and in how each clip moves.
    const { style, colors } = await this.styleOfTask(task);
    const started = await this.runner.start({
      accountId: who.accountId,
      workspaceId,
      action: TASK_ACTION,
      role,
      turns: [
        // A storyboard of pictures alone is answered as clips; one with a product scene as scenes, each with its still.
        taskSystemTurn(role, brief, withProduct ? "scene" : VIDEO_MAKE),
        taskRequest({
          goal: context?.goal ?? null,
          summary: context?.summary ?? "",
          direction: task.plan?.direction ?? null,
          // What the person or the plan said of the whole video; where a person asking directly left a product scene open, the role fills it.
          what: task.what || board.note || (withProduct && ready.every((scene) => scene.line === "") ? SCENE_TASK_DEFAULT : ""),
          products: products.filter((product) => task.productIds.includes(product.id)).map((product) => product.name),
          startFrom: startFrom?.text ?? null,
          look: await this.looks.of(workspaceId),
          style,
          video: [storyboardNote({ scenes: told, shape, seconds, seen, loop: board.loop, scroll: film }), ...(forShots ? [forShots] : []), ...(forSound ? [forSound] : [])].join("\n"),
          redo: last && task.changeNote ? { draft: last.text, note: task.changeNote } : null,
        }),
      ],
      maxOutputTokens: ROLES[role].maxOutputTokens,
      cache: "1h",
      // The writer sees the scene example even when the image model takes no second picture: its words then carry the scene.
      ...(seen ? { images: ready.flatMap((scene) => (scene.kind === "picture" ? [scene.frame] : [...scene.photos.map((photo) => photo.bytes), ...(scene.example ? [scene.example.bytes] : [])])) } : {}),
    });
    const written = await started.run(new AbortController().signal, () => undefined);
    await charge(written.credits);
    if (written.status !== "complete" || written.text.trim() === "") return null;
    // The photos do not show the product well enough, or something no photo shows was asked for: nothing is drawn.
    if (withProduct && photoRefusedIn(written.text)) throw new TaskStop("photo_mismatch");
    // A picture that shows a person's face is never animated (VIDEO_RULES): the Videographer, which saw the pictures, said so, and nothing is sent to the video model. Only a text model that reads pictures can say it.
    const faces = facesIn(written.text, ready.length);
    if (faces) throw new TaskStop("picture_has_face", faces.flatMap((place) => { const scene = ready[place - 1]!; return scene.kind === "picture" ? [scene.fileId] : []; }));
    // What it wrote for the sound stands after the clips, and is no part of them.
    const heard = soundIn(written.text, length);
    // Always a line per scene: one the Videographer left out moves in a way that suits any picture, and a product scene it left out is a plain setting.
    const scenes: Array<{ still: string | null; movement: string }> = withProduct ? splitScenes(heard.rest, ready.length).map((scene, index) => ({ still: ready[index]!.kind === "product" ? scene.still : null, movement: scene.movement })) : splitClips(heard.rest, ready.length).map((movement) => ({ still: null, movement }));

    const frames: Buffer[] = [];
    for (const [index, scene] of ready.entries()) {
      if (scene.kind === "picture") {
        frames.push(scene.frame);
        continue;
      }
      // A working file: a step on the way to the video, not one of the workspace's files. Drawn in the picture format of the video's shape, then brought to the video's own size.
      const moment: MediaInput | null = film && index > 0 ? { bytes: frames[0]!, mimeType: "image/jpeg" } : null;
      const inputs = moment ? [...scene.photos, moment] : scene.drawnWithExample ? [...scene.photos, scene.example!] : scene.photos;
      const drawn = await this.draw(who, { forPosts: [], format: shape, prompt: stillPrompt(styledPrompt(shotStill(scenes[index]!.still!, scene.shot), style, colors), scene.drawnWithExample, moment !== null) }, inputs, VIDEO_STILL_ACTION, null, true, null, film ? FILM_STILLS[shape] : null);
      await charge(drawn.credits);
      const still = drawn.file ? await this.files.pictureBytes(workspaceId, drawn.file.id) : null;
      // A still that was not made ends the video: what was made before it is still paid for.
      if (!still) return null;
      frames.push(await fitToShape(still.bytes, width, height));
    }

    // Every clip is asked with the rules of every video after its own line (clipPrompt).
    // The sound as decided, with what the Videographer wrote for the parts left to it. Music is asked with the rules of all music after its mood (musicPrompt).
    const sound = soundToMake(board.sound, heard);
    // What goes on it is put by the work that joins its clips, never by the video model (videos.md, What goes on a video).
    const logo = await this.putOn.videoLogo(workspaceId, board.on, { width, height, frame: frames[0]!, side: await this.logoSideFor(task) });
    const leftOff = [...logo.leftOff, ...ending.leftOff].filter((left, index, all) => all.findIndex((other) => sameLeftOff(left, other)) === index);
    // Of a film, a clip from each moment to the next; of any other video, one from each scene.
    const jpeg = (bytes: Buffer): MediaInput => ({ bytes, mimeType: "image/jpeg" });
    const starts = film ? frames.slice(0, filmOf(frames.length, chained).clips) : frames;
    const clips = starts.map((bytes, index) => {
      const last = film ? frames[index + 1] : undefined;
      return { prompt: clipPrompt(styledMovement(shotMovement(scenes[index]!.movement, ready[index]!.shot), style, ready[index]!.shot !== null), last !== undefined), input: jpeg(bytes), ...(last ? { last: jpeg(last) } : {}) };
    });
    const made = await (await this.media.start({ kind: "video", ...who, action: VIDEO_ACTION, clips, ...(film ? { scrub: true } : {}), seconds, width, height, poster: frames[0]!, sound: { music: sound.music, voice: sound.voice }, marks: { overlay: logo.overlay, ending: ending.picture ? { picture: ending.picture, seconds: END_CARD_SECONDS } : null } })).run();
    // A clip that failed ends the video: what was made before it is still paid for.
    await charge(made.credits);
    if (!made.file) return null;
    const heardAs = draftSoundOf(board.sound, sound, made.sound ?? { music: "off", voice: "off", voiceKey: null });
    return { text: withProduct ? joinScenes(scenes) : joinClips(scenes.map((scene) => scene.movement)), pictures: [], by: madeBy(made), video: { fileId: made.file.id, silentFileId: made.silent?.id ?? null, sound: heardAs }, leftOff };
  }

  /**
   * A video's sound made again on the video as it is (docs/features/videos.md, Sound): asked from
   * its review (`VideoWork.changeSound`), which put the new sound in the storyboard. The video
   * kept without its sound is the picture; no clip, no still and no join is made, and only the
   * sound is charged. The script is the person's when they wrote one, else the one the draft
   * before was spoken with; only when there is neither does the Videographer write one, from the
   * lines the clips were made from, in one text call. The mood is the one decided, else the one
   * the draft before had. The task stops as failed when the video without sound is gone: nothing
   * is made again that was not asked for.
   */
  private async videoSound(task: Task, board: Storyboard, role: RoleId, who: { accountId: string; workspaceId: string; userId: string | null; role: string }, charge: (credits: number) => Promise<void>): Promise<Made | null> {
    const { workspaceId } = task;
    const [silent, poster, last] = await Promise.all([
      task.silentFileId ? this.files.videoBytes(workspaceId, task.silentFileId) : null,
      task.silentFileId ? this.files.videoPoster(workspaceId, task.silentFileId) : null,
      this.prisma.taskDraft.findFirst({ where: { taskId: task.id }, orderBy: { version: "desc" }, select: { text: true, sound: true, leftOff: true } }),
    ]);
    if (!silent || !poster || !last) throw new TaskStop("failed");
    // Throws while no video can be made, so the task waits.
    await this.clipLength();
    const seconds = Math.round(silent.durationMs / 1000);
    const before = readDraftSound(last.sound);
    const offered = await this.media.soundOptions();
    const speakable = offered.voices.some((voice) => voice.languages.includes(board.sound.voice.language));
    // A script written before is spoken again only in the language it was written in.
    const kept = { script: before?.language === board.sound.voice.language ? before.script : null, mood: before?.mood ?? null };
    let written = kept;
    if (board.sound.voice.on && board.sound.voice.script === null && kept.script === null && speakable) {
      const forSound = soundNote({ sound: board.sound, seconds, music: false, voice: true });
      const brief = await this.briefs.compiled(workspaceId);
      const context = task.campaignId ? await this.campaigns.forPlanning(workspaceId, task.campaignId, false) : null;
      const started = await this.runner.start({
        accountId: who.accountId,
        workspaceId,
        action: TASK_ACTION,
        role,
        turns: [taskSystemTurn(role, brief, VIDEO_MAKE), taskRequest({ goal: context?.goal ?? null, summary: context?.summary ?? "", direction: task.plan?.direction ?? null, what: task.what || board.note, products: [], startFrom: null, video: [soundOnlyNote(last.text), ...(forSound ? [forSound] : [])].join("\n") })],
        maxOutputTokens: ROLES[role].maxOutputTokens,
        cache: "1h",
      });
      const answer = await started.run(new AbortController().signal, () => undefined);
      await charge(answer.credits);
      if (answer.status !== "complete") return null;
      written = { script: soundIn(answer.text, seconds).script, mood: kept.mood };
    }
    const sound = soundToMake(board.sound, written);
    const made = await (await this.media.startSound({ kind: "video", ...who, action: VIDEO_SOUND_ACTION, video: silent.bytes, seconds, width: silent.width, height: silent.height, poster: poster.bytes, sound: { music: sound.music, voice: sound.voice } })).run();
    await charge(made.credits);
    if (!made.file) return null;
    // The lines its clips were made from stay with the new draft, and what it was left without: the picture is the same.
    return { text: last.text, pictures: [], by: madeBy(made), leftOff: readLeftOff(last.leftOff), video: { fileId: made.file.id, sound: draftSoundOf(board.sound, sound, made.sound ?? { music: "off", voice: "off", voiceKey: null }) } };
  }

  /** How long each clip is with the video model in use. Throws while no video can be made, so the task waits: `ai_video_closed` with the switch off, `ai_unavailable` otherwise. */
  private async clipLength(): Promise<number> {
    const limits = await this.media.limits("video");
    if (!limits) throw (await this.flags.isEnabled("ai_video")) ? aiUnavailable("No video can be made now") : new AppException(ErrorCode.ai_video_closed, HttpStatus.FORBIDDEN, "Videos are off (flag ai_video)");
    return clipSeconds(limits.seconds);
  }

  /** The pictures of the latest draft of the task a plan's video waits for, the Designer's set, in order: what a scene names as "the n-th picture". */
  private async designedPictures(waitsForId: string | null): Promise<string[]> {
    if (!waitsForId) return [];
    const draft = await this.prisma.taskDraft.findFirst({ where: { taskId: waitsForId }, orderBy: { version: "desc" }, select: { pictures: { orderBy: { position: "asc" }, select: { fileId: true } } } });
    // A picture whose file is gone keeps its place, so "the third picture" is still the third.
    return (draft?.pictures ?? []).map((picture) => picture.fileId ?? "");
  }

  /**
   * The product alone on a plain ground, as files: cut out of each photo the person gave (as many
   * as the 3D model takes), never drawn from words (`photo_missing` when none is left). With an image model that takes no picture
   * the photos are used as they are. Null when a picture was not made.
   */
  private async productAlone(task: Task, who: { accountId: string; workspaceId: string; userId: string | null }, most: number, charge: (credits: number) => Promise<void>): Promise<string[] | null> {
    const note = task.changeNote ?? "";
    const draw = async (prompt: string, inputs: MediaInput[]): Promise<string | null> => {
      const drawn = await (await this.media.start({ kind: "image", ...who, working: true, action: PRODUCT_CONCEPT_ACTION, use: "product_reference", prompt, width: DESIGN_FORMATS[DESIGN_FORMAT_DEFAULT][0], height: DESIGN_FORMATS[DESIGN_FORMAT_DEFAULT][1], format: "png", inputs })).run();
      await charge(drawn.credits);
      return drawn.file?.id ?? null;
    };
    const photos = (await this.photosOf(task.workspaceId, task.sourceFileIds)).slice(0, most);
    if (((await this.media.limits("image"))?.maxInputs ?? 0) < 1) return task.sourceFileIds.slice(0, most);
    const alone: string[] = [];
    for (const photo of photos) {
      const drawn = await draw(cleanPrompt(note), [photo]);
      if (!drawn) return null;
      alone.push(drawn);
    }
    return alone;
  }

  /** The product's photos, as a model is sent them, the main one first. One deleted since is left out; the task stops when none is left. */
  private async photosOf(workspaceId: string, fileIds: readonly string[]): Promise<MediaInput[]> {
    const read = await Promise.all(fileIds.map((fileId) => this.files.pictureBytes(workspaceId, fileId)));
    const photos = read.flatMap((photo) => (photo && isProductPhotoType(photo.mimeType) ? [{ bytes: photo.bytes, mimeType: photo.mimeType }] : []));
    if (photos.length === 0) throw new TaskStop("photo_missing");
    return photos;
  }

  /** Whether the campaign of a task is about more than one product, by what its tasks and their decided pictures name. */
  private async aboutSeveral(task: Task, products: ReadonlyArray<{ id: string; name: string }>): Promise<boolean> {
    if (!task.campaignId) return false;
    const names = new Map(products.map((product) => [product.id, product.name]));
    const tasks = await this.prisma.campaignTask.findMany({ where: { campaignId: task.campaignId, workspaceId: task.workspaceId, status: { not: "cancelled" } }, select: { role: true, productIds: true, brief: true } });
    return severalProducts(tasks.map((each) => ({ products: each.productIds.flatMap((id) => names.get(id) ?? []), brief: readBrief(each.role, each.brief, { files: null, plan: true }) })));
  }

  /** The photos of a campaign's products that can still be read, by file. One deleted since is left out: its product is then not shown, and the pictures are made all the same. */
  private async photosThere(workspaceId: string, fileIds: readonly string[]): Promise<Map<string, MediaInput>> {
    const read = await Promise.all(fileIds.map(async (fileId) => [fileId, await this.files.pictureBytes(workspaceId, fileId)] as const));
    return new Map(read.flatMap(([fileId, photo]): Array<[string, MediaInput]> => (photo && isProductPhotoType(photo.mimeType) ? [[fileId, { bytes: photo.bytes, mimeType: photo.mimeType }]] : [])));
  }

  /** The side a campaign's logo keeps: the edge its words keep, in the language the business writes in. */
  private async logoSideFor(task: Task): Promise<LogoSide> {
    return logoSideOf(await this.putOn.languageOf(task.workspaceId));
  }

  /** The business's logo with the side it keeps on this task's pictures. Null: it has none. */
  private async logoOf(task: Task): Promise<(Logo & { side: LogoSide }) | null> {
    const logo = await this.putOn.logo(task.workspaceId);
    return logo && { ...logo, side: await this.logoSideFor(task) };
  }

  /** The look of the task's campaign, with the brand's colours it is told with. None for work asked directly, and for a plan from before looks. */
  private async styleOfTask(task: Task): Promise<{ style: CampaignStyle | null; colors: StyleColors }> {
    const style = styleOf(task.plan?.style);
    return { style, colors: style ? (await this.brand.facts(task.workspaceId)).colors : [] };
  }

  /** What is put on one picture after it is drawn (`PutOn.onPicture`), or nothing when nothing was decided for it. What could not go on is added to `said`. `picture`: its place in the set, from 1. */
  private marksOf(workspaceId: string, on: PictureOn | null, picture: number, said: LeftOff[], post: { layout: PostLayout; logo: boolean; size?: readonly [number, number] }): ((bytes: Buffer) => Promise<Buffer>) | null {
    if (!on) return null;
    return async (bytes) => {
      const put = await this.putOn.onPicture(workspaceId, bytes, on, picture, post);
      said.push(...put.leftOff);
      return put.bytes;
    };
  }

  /** What a task's files are called when what makes them gives no title: what was asked for, else the name of the photo it starts from. */
  private async nameFor(task: Task): Promise<string | undefined> {
    if (task.what.trim() !== "") return task.what;
    const [first] = task.sourceFileIds;
    if (!first) return undefined;
    const file = await this.prisma.workspaceFile.findFirst({ where: { id: first, workspaceId: task.workspaceId }, select: { originalName: true } });
    return file?.originalName?.replace(/\.[A-Za-z0-9]{1,5}$/, "") || undefined;
  }

  /** Draws one picture in its format; a model that does not take that shape draws it square. With `photos`, the product in them is what it shows. With `logo`, it is put on the picture before it is stored, and then what `marks` puts on. `working`: a step on the way to something else, kept out of the workspace's files. */
  private async draw(who: { accountId: string; workspaceId: string; userId: string | null; name?: string }, picture: SplitPicture, photos: MediaInput[] | null = null, action: string = photos ? PRODUCT_SHOT_ACTION : DESIGN_ACTION, logo: Logo | null = null, working = false, marks: ((bytes: Buffer) => Promise<Buffer>) | null = null, size: readonly [number, number] | null = null) {
    // A logo that cannot be put (its file does not read) costs the person nothing: the picture is kept as it was drawn.
    const withTheLogo = (bytes: Buffer) =>
      logo
        ? withLogo(bytes, logo).catch((err: unknown) => {
            this.logger.warn({ event: TaskEvent.logoNotPlaced, workspaceId: who.workspaceId, err }, "The logo was not put on a picture");
            return bytes;
          })
        : Promise.resolve(bytes);
    // The words first: a designed post cuts the picture to its window, and the logo goes on what it made.
    const finish = logo || marks ? async (bytes: Buffer) => withTheLogo(marks ? await marks(bytes) : bytes) : undefined;
    const ask = (format: DesignFormat, [width, height]: readonly [number, number] = DESIGN_FORMATS[format]) =>
      this.media.start({ kind: "image", ...who, action, use: action === VIDEO_STILL_ACTION ? "video_still" : action === PRODUCT_SHOT_ACTION ? "product" : "post", ...(picture.title ? { name: picture.title } : {}), prompt: picture.prompt, width, height, format: "png", ...(working ? { working } : {}), ...(photos ? { inputs: photos } : {}), ...(finish ? { finish } : {}) });
    // A larger size is asked for first; a model that does not take it draws the format's own.
    if (size) {
      const large = await ask(picture.format, size).catch((error: unknown) => {
        if (error instanceof AppException && error.errorCode === "validation_failed") return null;
        throw error;
      });
      if (large) return large.run();
    }
    try {
      return await (await ask(picture.format)).run();
    } catch (error) {
      if (picture.format === DESIGN_FORMAT_DEFAULT || !(error instanceof AppException) || error.errorCode !== "validation_failed") throw error;
      return (await ask(DESIGN_FORMAT_DEFAULT)).run();
    }
  }
}
