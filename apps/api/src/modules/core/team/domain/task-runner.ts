import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { IN_USE_WORKSPACE } from "@/modules/core/accounts/accounts.module";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { AiRunner, AutoApprovals, cairoOffsetMinutes, Campaigns, MediaRunner, type MadeBy, madeBy } from "@/modules/core/ai/ai.module";
import type { MediaInput } from "@/infra/providers/media/media.port";
import { Briefs } from "@/modules/core/brief/brief.module";
import { Files, logoToShow, withLogo } from "@/modules/core/files/files.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { DESIGN_FORMAT_DEFAULT, DESIGN_FORMATS, type DesignFormat, joinPictures, postsForDesign, redonePicture, type SplitPicture, splitPictures } from "./design-rules";
import { LandingPages } from "./landing-pages";
import { splitPosts } from "./post-rules";
import { Posts } from "./posts";
import { cleanPrompt, conceptPrompt, isProductPhotoType, PRODUCT_CONCEPT_ACTION, PRODUCT_MODEL_ACTION, PRODUCT_PREVIEW_ACTION, PRODUCT_PICTURE_OPENING, PRODUCT_SHOT_ACTION, PRODUCT_SHOTS_MAX, productPicturePrompt, soldAs } from "./product-rules";
import { AUTO_APPROVE_ROLES, isRoleId, type RoleId, ROLES } from "./roles";
import { afterLostRun, DESIGN_ACTION, isPauseCode, TASK_ACTION, TASK_PAUSE_MINUTES, type TaskError, taskRequest, taskSystemTurn } from "./task-rules";
import { StoreLooks } from "./store-looks";
import { Tasks } from "./tasks";
import { TaskEvent } from "./team.events";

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

/** The action a picture is recorded as: a product shot when it is drawn for an ask for shots, from its photos; a campaign's picture otherwise. Both are the Designer's. */
/** A business's logo, as `withLogo` takes it. */
type Logo = { main: Buffer; dark: Buffer | null };
const DESIGN_ACTION_FOR = (shotPhotos: MediaInput[] | null): string => (shotPhotos ? PRODUCT_SHOT_ACTION : DESIGN_ACTION);

/** A waiting task whose time has come: what it waited for is approved, or is gone. */
const READY: Prisma.CampaignTaskWhereInput = { status: "waiting", OR: [{ waitsForId: null }, { waitsFor: { status: "approved" } }] };

const taskSelect = { id: true, workspaceId: true, campaignId: true, role: true, what: true, productIds: true, waitsForId: true, changeNote: true, changePicture: true, make: true, sourceFileIds: true, cleanFileIds: true, seed: true, full: true, askedById: true, plan: { select: { approvedById: true } }, workspace: { select: { accountId: true } } } as const;
type Task = Prisma.CampaignTaskGetPayload<{ select: typeof taskSelect }>;

/** What a task made: its text and, for the Designer (a campaign's pictures, product shots), the set of pictures drawn from it; or a 3D model. */
interface Made {
  text: string;
  /** The model that wrote the text, or made the 3D model. */
  by?: MadeBy;
  pictures: Array<SplitPicture & { fileId: string; by?: MadeBy }>;
  /** The 3D model made, a workspace file; and whether it is the cheap preview. */
  model?: { fileId: string; preview: boolean };
  /** The Web designer's landing page, a draft of the store. */
  pageId?: string;
}

/** The task cannot be made, and trying again as it is would not help. */
class TaskStop extends Error {
  constructor(readonly code: TaskError) {
    super(code);
  }
}

/**
 * Runs tasks into drafts (docs/features/plan-and-tasks.md), in the worker: one at a time per
 * workspace, each one AI action by its role (for the Designer's pictures and product shots,
 * the prompt and then each picture; for a 3D model, the model alone).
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
    private readonly runner: AiRunner,
    private readonly media: MediaRunner,
    private readonly files: Files,
    private readonly landingPages: LandingPages,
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
    const taken = await this.prisma.campaignTask.updateMany({ where: { id: task.id, status: { in: ["queued", "waiting", "changes_requested"] } }, data: { status: "working", error: null, startedAt, updatedAt: startedAt } });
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
      await end(this.prisma, "failed", why);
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
      // The changes asked for are in this draft now.
      await tx.campaignTask.updateMany({ where: { id: task.id, changeNote: { not: null } }, data: { changeNote: null, changePicture: null } });
      const last = await tx.taskDraft.aggregate({ where: { taskId: task.id }, _max: { version: true } });
      const next = (last._max.version ?? 0) + 1;
      const now = this.clock.now();
      const saved = await tx.taskDraft.create({ data: { taskId: task.id, workspaceId: task.workspaceId, version: next, text: draft.text, fileId: draft.pictures[0]?.fileId ?? draft.model?.fileId ?? null, preview: draft.model?.preview ?? false, pageId: draft.pageId ?? null, ...draft.by, credits: spent.credits, createdAt: now }, select: { id: true } });
      if (draft.pictures.length > 0) await tx.taskDraftPicture.createMany({ data: draft.pictures.map((picture, position) => ({ draftId: saved.id, workspaceId: task.workspaceId, position, format: picture.format, forPosts: picture.forPosts, prompt: picture.prompt, fileId: picture.fileId, ...picture.by, createdAt: now })) });
      return next;
    });
    if (version === null) {
      this.logger.warn({ event: TaskEvent.lost, ...base, credits: spent.credits }, "Task was taken back while it ran: its draft is dropped");
      return false;
    }
    this.logger.info({ event: TaskEvent.draftMade, ...base, version, credits: spent.credits, pictures: draft.pictures.length }, "Draft made");
    // A role that approves by itself (plan 15): its draft is approved now, as a person would.
    const approver = AUTO_APPROVE_ROLES.includes(task.role as RoleId) ? await this.autoApprovals.approver(task.workspaceId, task.role) : null;
    if (approver) await this.tasks.autoApprove({ id: task.id, workspaceId: task.workspaceId, accountId: task.workspace.accountId, campaignId: task.campaignId, role: task.role }, approver, cairoOffsetMinutes(this.clock.now()));
    return true;
  }

  /** The role's work: a text, for the Designer the pictures made from it, and for the Product designer a 3D model. Null when a model gave nothing usable. */
  private async make(task: Task, spent: { credits: number }): Promise<Made | null> {
    const { workspaceId, campaignId } = task;
    const accountId = task.workspace.accountId;
    const role = task.role;
    // A role that no longer exists in code.
    if (!isRoleId(role)) throw new TaskStop("failed");
    // Files made are kept under the person who approved the plan, or who asked directly.
    const who = { accountId, workspaceId, userId: task.plan?.approvedById ?? task.askedById, role: task.role };
    const charge = async (credits: number) => {
      spent.credits += credits;
      if (campaignId) await this.campaigns.charged(campaignId, credits);
    };
    if (task.make === "model3d") return this.model(task, who, charge);
    if (ROLES[role].output === "site") return this.landingPage(task, who, charge);
    // Product shots, the Designer's (roles.ts, makerOf): every shot is made from the product's photos, the person's reference, as many as the image model takes. An ask always has one (productAskProblem).
    const photos = !task.make ? null : task.sourceFileIds.length === 0 ? [] : (await this.photosOf(workspaceId, task.sourceFileIds)).slice(0, Math.max(1, (await this.media.limits("image"))?.maxInputs ?? 1));
    // The Designer of a campaign, given the product's photos (plan-and-tasks.md, The Designer's pictures): every picture is drawn from them. None, or none the image model can take: the product is not shown at all.
    const reference = role === "designer" && !task.make && task.sourceFileIds.length > 0 ? await this.referenceOf(workspaceId, task.sourceFileIds) : null;
    // The Designer of a campaign puts the business's logo on what it makes, when there is one (plan-and-tasks.md, The Designer's pictures).
    const logo = role === "designer" && !task.make ? await this.logoOf(workspaceId) : null;
    // Throws `brief_incomplete`: the task waits for the brief.
    const [brief, { products }] = await Promise.all([this.briefs.compiled(workspaceId), this.briefs.get(workspaceId)]);
    const context = campaignId ? await this.campaigns.forPlanning(workspaceId, campaignId, 0) : null;
    const startFrom = task.waitsForId ? await this.prisma.taskDraft.findFirst({ where: { taskId: task.waitsForId }, orderBy: { version: "desc" }, select: { text: true, task: { select: { role: true } } } }) : null;
    // The Designer after the Social manager makes a picture for each post: it is given the posts, numbered as they are stored.
    const posts = role === "designer" && startFrom?.task.role === "social" ? postsForDesign(splitPosts(startFrom.text)) : null;
    const last = task.changeNote ? await this.prisma.taskDraft.findFirst({ where: { taskId: task.id }, orderBy: { version: "desc" }, select: { text: true, pictures: { orderBy: { position: "asc" }, select: { format: true, forPosts: true, prompt: true, fileId: true, model: true, provider: true } } } }) : null;
    // Changes for one picture of the set: only it is written and drawn again.
    const one = last && task.changePicture ? (last.pictures[task.changePicture - 1] ?? null) : null;
    const redo = last && task.changeNote ? (one ? { draft: one.prompt, note: task.changeNote, picture: task.changePicture } : { draft: last.text, note: task.changeNote }) : null;
    // Whoever makes a picture is told what the store looks like, so the picture belongs on its pages.
    const look = ROLES[role].output === "media" ? await this.looks.of(workspaceId) : null;
    // The writer is shown the photo when the model in use reads pictures; the image model is given it either way.
    const shown = (photos ?? reference) && (await this.runner.readsImages()) === true ? (photos ?? reference)!.map((photo) => photo.bytes) : [];
    const product = role === "designer" && !task.make ? (reference ? "photo" : task.productIds.length > 0 ? "none" : null) : null;

    const started = await this.runner.start({
      accountId,
      workspaceId,
      action: TASK_ACTION,
      role,
      turns: [taskSystemTurn(role, brief, task.make), taskRequest({ goal: context?.goal ?? null, summary: context?.summary ?? "", photo: photos === null ? false : photos.length === 0 ? "none" : true, what: task.what, products: products.filter((product) => task.productIds.includes(product.id)).map((product) => product.name), startFrom: startFrom?.text ?? null, posts, product, logo: logo !== null, look, redo })],
      maxOutputTokens: ROLES[role].maxOutputTokens,
      cache: "1h",
      ...(shown.length > 0 ? { images: shown } : {}),
    });
    const written = await started.run(new AbortController().signal, () => undefined);
    await charge(written.credits);
    const text = written.text.trim();
    if (written.status !== "complete" || text === "") return null;
    if (ROLES[role].output !== "media") return { text, pictures: [], by: madeBy(written) };

    if (last && one) {
      const again = redonePicture(one, text);
      if (!again) return null;
      // A shot made again starts from the set's picture of the product, like the others; that picture itself, from the photos.
      const first = last.pictures[0];
      const from = photos && task.changePicture !== 1 && first?.fileId && first.prompt.startsWith(PRODUCT_PICTURE_OPENING) ? await this.photosOf(workspaceId, [first.fileId]) : photos;
      const drawn = await this.draw(who, again, from ?? reference, DESIGN_ACTION_FOR(from), logo);
      await charge(drawn.credits);
      if (!drawn.file) return null;
      // The rest of the set is kept: the same pictures, in the new draft. One whose file is gone is left out.
      const kept = last.pictures.map(({ model, provider, ...picture }, index) => (index === task.changePicture! - 1 ? { ...again, fileId: drawn.file!.id, by: madeBy(drawn) } : { ...picture, ...(model && provider ? { by: { model, provider } } : {}) })).filter((picture): picture is Made["pictures"][number] => picture.fileId !== null);
      return { text: joinPictures(kept), pictures: kept, by: madeBy(written) };
    }

    const pictures: Made["pictures"] = [];
    // An ask for product shots is a small set, and only what stands under a picture's heading is drawn.
    const asked = splitPictures(text, photos !== null).slice(0, photos ? PRODUCT_SHOTS_MAX : undefined);
    // The Designer wrote no shot: the photo does not show what was asked for (SHOTS_NOTE). Nothing is drawn from its note.
    if (photos && asked.length === 0) throw new TaskStop("photo_mismatch");
    // A photo of the product as it is sold is the reference: the shots are drawn straight from it. Only with no such reference (no
    // photo, or the Designer said the product is sold another way than the photo shows) is the product drawn first, alone:
    // the set's first picture, and what every shot is then drawn from.
    let from = photos;
    const sold = photos ? soldAs(text) : "";
    if (photos && (photos.length === 0 || sold !== "")) {
      const product: SplitPicture = { forPosts: [], format: DESIGN_FORMAT_DEFAULT, prompt: productPicturePrompt(sold || task.what, photos.length > 0) };
      const base = await (await this.media.start({ kind: "image", ...who, action: PRODUCT_CONCEPT_ACTION, prompt: product.prompt, width: DESIGN_FORMATS[DESIGN_FORMAT_DEFAULT][0], height: DESIGN_FORMATS[DESIGN_FORMAT_DEFAULT][1], format: "png", ...(photos.length > 0 ? { inputs: photos } : {}) })).run();
      await charge(base.credits);
      if (!base.file) return null;
      pictures.push({ ...product, fileId: base.file.id, by: madeBy(base) });
      from = await this.photosOf(workspaceId, [base.file.id]);
    }
    for (const picture of asked) {
      try {
        const drawn = await this.draw(who, picture, from ?? reference, DESIGN_ACTION_FOR(from), logo);
        await charge(drawn.credits);
        if (drawn.file) pictures.push({ ...picture, fileId: drawn.file.id, by: madeBy(drawn) });
      } catch (error) {
        // The first picture decides for the task (paused, or failed). After it, what is drawn is kept: it is paid for.
        if (pictures.length === (from === photos ? 0 : 1)) throw error;
        this.logger.warn({ event: TaskEvent.setCutShort, workspaceId, campaignId, taskId: task.id, pictures: pictures.length, errorCode: error instanceof AppException ? error.errorCode : "failed" }, "A set of pictures was cut short");
        break;
      }
    }
    return pictures.length > 0 ? { text, pictures, by: madeBy(written) } : null;
  }

  /** A campaign's landing page, made by the store's pages. */
  private async landingPage(task: Task, who: { accountId: string; workspaceId: string; userId: string | null }, charge: (credits: number) => Promise<void>): Promise<Made | null> {
    // The store's address, custom pages or room for one more went after the plan was approved.
    const last = await this.prisma.taskDraft.findFirst({ where: { taskId: task.id }, orderBy: { version: "desc" }, select: { pageId: true } });
    if (!task.campaignId || (!last?.pageId && !(await this.landingPages.offered(task.workspaceId)))) throw new TaskStop("failed");
    const [campaign, startFrom] = await Promise.all([
      this.prisma.campaign.findUniqueOrThrow({ where: { id: task.campaignId }, select: { title: true } }),
      task.waitsForId ? this.prisma.taskDraft.findFirst({ where: { taskId: task.waitsForId }, orderBy: { version: "desc" }, select: { text: true } }) : null,
    ]);
    const made = await this.landingPages.make({ ...who, campaignId: task.campaignId, title: campaign.title, what: task.what, startFrom: startFrom?.text ?? null, pageId: last?.pageId ?? null, note: task.changeNote }, charge);
    return made ? { text: made.text, pictures: [], pageId: made.pageId, by: made.by } : null;
  }

  /**
   * A 3D model of the product: its cheap preview, or the full model once a person approved the
   * preview (`full`). Both are asked from the same photos with the same seed, so a model that
   * takes one makes the same shape twice. Asked for in words, the product is drawn first and
   * modelled from that picture, which is kept on the task for the full model.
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

  /** The product's photos, as a model is sent them, the main one first. One deleted since is left out; the task stops when none is left. */
  /**
   * The product alone on a plain ground, as files: cut out of each photo the person gave (as many
   * as the 3D model takes), or drawn from their words. With an image model that takes no picture
   * the photos are used as they are. Null when a picture was not made.
   */
  private async productAlone(task: Task, who: { accountId: string; workspaceId: string; userId: string | null }, most: number, charge: (credits: number) => Promise<void>): Promise<string[] | null> {
    const note = task.changeNote ?? "";
    const draw = async (prompt: string, inputs?: MediaInput[]): Promise<string | null> => {
      const drawn = await (await this.media.start({ kind: "image", ...who, working: true, action: PRODUCT_CONCEPT_ACTION, prompt, width: DESIGN_FORMATS[DESIGN_FORMAT_DEFAULT][0], height: DESIGN_FORMATS[DESIGN_FORMAT_DEFAULT][1], format: "png", ...(inputs ? { inputs } : {}) })).run();
      await charge(drawn.credits);
      return drawn.file?.id ?? null;
    };
    if (task.sourceFileIds.length === 0) {
      const drawn = await draw(conceptPrompt(task.what, note));
      return drawn ? [drawn] : null;
    }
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

  private async photosOf(workspaceId: string, fileIds: readonly string[]): Promise<MediaInput[]> {
    const read = await Promise.all(fileIds.map((fileId) => this.files.pictureBytes(workspaceId, fileId)));
    const photos = read.flatMap((photo) => (photo && isProductPhotoType(photo.mimeType) ? [{ bytes: photo.bytes, mimeType: photo.mimeType }] : []));
    if (photos.length === 0) throw new TaskStop("photo_missing");
    return photos;
  }

  /** The product's photos as the image model takes them, for a campaign's pictures; null when none is left or the model takes no picture. */
  private async referenceOf(workspaceId: string, fileIds: readonly string[]): Promise<MediaInput[] | null> {
    const most = (await this.media.limits("image"))?.maxInputs ?? 0;
    if (most < 1) return null;
    try {
      return (await this.photosOf(workspaceId, fileIds)).slice(0, most);
    } catch (error) {
      // The photos are gone: the pictures are made without the product, not refused.
      if (error instanceof TaskStop) return null;
      throw error;
    }
  }

  /** The workspace's logo as it is put on a picture: the one its pages show, and the one for dark backgrounds when there is one. Null: no logo. */
  private async logoOf(workspaceId: string): Promise<Logo | null> {
    const logos = await this.files.logos(workspaceId);
    const shown = logoToShow(logos);
    const main = shown ? await this.files.pictureBytes(workspaceId, shown.id) : null;
    if (!main) return null;
    const dark = logos.dark ? await this.files.pictureBytes(workspaceId, logos.dark.id) : null;
    return { main: main.bytes, dark: dark?.bytes ?? null };
  }

  /** Draws one picture in its format; a model that does not take that shape draws it square. With `photos`, the product in them is what it shows. With `logo`, it is put on the picture before it is stored. */
  private async draw(who: { accountId: string; workspaceId: string; userId: string | null }, picture: SplitPicture, photos: MediaInput[] | null = null, action: string = photos ? PRODUCT_SHOT_ACTION : DESIGN_ACTION, logo: Logo | null = null) {
    // A logo that cannot be put (its file does not read) costs the person nothing: the picture is kept as it was drawn.
    const finish = logo
      ? (bytes: Buffer) =>
          withLogo(bytes, logo).catch((err: unknown) => {
            this.logger.warn({ event: TaskEvent.logoNotPlaced, workspaceId: who.workspaceId, err }, "The logo was not put on a picture");
            return bytes;
          })
      : undefined;
    const ask = (format: DesignFormat) =>
      this.media.start({ kind: "image", ...who, action, prompt: picture.prompt, width: DESIGN_FORMATS[format][0], height: DESIGN_FORMATS[format][1], format: "png", ...(photos ? { inputs: photos } : {}), ...(finish ? { finish } : {}) });
    try {
      return await (await ask(picture.format)).run();
    } catch (error) {
      if (picture.format === DESIGN_FORMAT_DEFAULT || !(error instanceof AppException) || error.errorCode !== "validation_failed") throw error;
      return (await ask(DESIGN_FORMAT_DEFAULT)).run();
    }
  }
}
