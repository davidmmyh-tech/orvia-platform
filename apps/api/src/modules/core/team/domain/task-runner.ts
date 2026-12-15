import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { AiRunner, Campaigns, MediaRunner } from "@/modules/core/ai/ai.module";
import { Briefs } from "@/modules/core/brief/brief.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { DESIGN_FORMAT_DEFAULT, DESIGN_FORMATS, type DesignFormat, postsForDesign, type SplitPicture, splitPictures } from "./design-rules";
import { splitPosts } from "./post-rules";
import { Posts } from "./posts";
import { isRoleId, ROLES } from "./roles";
import { DESIGN_ACTION, isPauseCode, TASK_ACTION, TASK_PAUSE_MINUTES, type TaskError, taskRequest, taskSystemTurn } from "./task-rules";
import { Tasks } from "./tasks";
import { Team } from "./team";
import { TaskEvent } from "./team.events";

/** One run per workspace at a time, on every worker; renewed before each task, and gone by itself if the worker dies. */
const LOCK_MS = 30 * 60_000;
/** The most tasks one job runs before it lets go; what is left is picked up by the next. */
const MAX_PER_RUN = 20;
/** The most workspaces one sweep wakes. */
const SWEEP_WORKSPACES = 200;

/** A waiting task whose time has come: what it waited for is approved, or is gone. */
const READY: Prisma.CampaignTaskWhereInput = { status: "waiting", OR: [{ waitsForId: null }, { waitsFor: { status: "approved" } }] };

const taskSelect = { id: true, workspaceId: true, campaignId: true, role: true, what: true, productIds: true, waitsForId: true, changeNote: true, plan: { select: { approvedById: true } }, workspace: { select: { accountId: true } } } as const;
type Task = Prisma.CampaignTaskGetPayload<{ select: typeof taskSelect }>;

/** What a task made: its text and, for the Designer, the set of pictures drawn from it. */
interface Made {
  text: string;
  pictures: Array<SplitPicture & { fileId: string }>;
}

/** The task cannot be made, and trying again as it is would not help. */
class TaskStop extends Error {
  constructor(readonly code: TaskError) {
    super(code);
  }
}

/**
 * Runs tasks into drafts (docs/features/plan-and-tasks.md), in the worker: one at a time per
 * workspace, each one AI action by its role (for the Designer, the prompt and then the picture).
 * A task is taken by one run only, so a job run twice makes nothing twice. Credits are held by
 * the runners before a model is called. Never logs a task's or a draft's text.
 */
@Injectable()
export class TaskRunner {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: Tasks,
    private readonly posts: Posts,
    private readonly team: Team,
    private readonly campaigns: Campaigns,
    private readonly briefs: Briefs,
    private readonly runner: AiRunner,
    private readonly media: MediaRunner,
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
    // Campaigns that are created and have no posts stored yet (docs/features/posts-and-calendar.md).
    await this.posts.catchUp();
    const retryBefore = new Date(this.clock.now().getTime() - TASK_PAUSE_MINUTES * 60_000);
    const rows = await this.prisma.campaignTask.findMany({
      where: { OR: [{ status: "queued", OR: [{ error: null }, { updatedAt: { lt: retryBefore } }] }, { status: "changes_requested" }, READY] },
      distinct: ["workspaceId"],
      select: { workspaceId: true },
      take: SWEEP_WORKSPACES,
    });
    for (const row of rows) await this.tasks.wake(row.workspaceId);
    return rows.length;
  }

  /** Runs the workspace's ready tasks, oldest first, until none is left. Answers how many drafts were made. */
  async runWorkspace(workspaceId: string): Promise<number> {
    const lock = `team-tasks:${workspaceId}`;
    const token = randomUUID();
    if ((await this.redis.set(lock, token, "PX", LOCK_MS, "NX")) !== "OK") return 0;
    try {
      const tried: string[] = [];
      let made = 0;
      while (tried.length < MAX_PER_RUN) {
        // Off: what is queued stays queued, and starts again when it is turned back on.
        if (!(await this.flags.isEnabled("agents"))) break;
        const task = await this.prisma.campaignTask.findFirst({ where: { workspaceId, id: { notIn: tried }, OR: [{ status: { in: ["queued", "changes_requested"] } }, READY] }, orderBy: [{ createdAt: "asc" }, { position: "asc" }], select: taskSelect });
        if (!task) break;
        tried.push(task.id);
        await this.redis.pexpire(lock, LOCK_MS);
        if (await this.runOne(task)) made += 1;
      }
      return made;
    } finally {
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
      await tx.campaignTask.updateMany({ where: { id: task.id, changeNote: { not: null } }, data: { changeNote: null } });
      const last = await tx.taskDraft.aggregate({ where: { taskId: task.id }, _max: { version: true } });
      const next = (last._max.version ?? 0) + 1;
      const now = this.clock.now();
      const saved = await tx.taskDraft.create({ data: { taskId: task.id, workspaceId: task.workspaceId, version: next, text: draft.text, fileId: draft.pictures[0]?.fileId ?? null, credits: spent.credits, createdAt: now }, select: { id: true } });
      if (draft.pictures.length > 0) await tx.taskDraftPicture.createMany({ data: draft.pictures.map((picture, position) => ({ draftId: saved.id, workspaceId: task.workspaceId, position, format: picture.format, forPosts: picture.forPosts, prompt: picture.prompt, fileId: picture.fileId, createdAt: now })) });
      return next;
    });
    if (version === null) {
      this.logger.warn({ event: TaskEvent.lost, ...base, credits: spent.credits }, "Task was taken back while it ran: its draft is dropped");
      return false;
    }
    this.logger.info({ event: TaskEvent.draftMade, ...base, version, credits: spent.credits, pictures: draft.pictures.length }, "Draft made");
    return true;
  }

  /** The role's work: a text, and for the Designer the set of pictures made from it. Null when a model gave nothing usable. */
  private async make(task: Task, spent: { credits: number }): Promise<Made | null> {
    const { workspaceId, campaignId } = task;
    const accountId = task.workspace.accountId;
    const role = task.role;
    if (!isRoleId(role) || !(await this.team.hired(workspaceId)).includes(role)) throw new TaskStop("role_not_hired");
    // Throws `brief_incomplete`: the task waits for the brief.
    const [brief, { products }] = await Promise.all([this.briefs.compiled(workspaceId), this.briefs.get(workspaceId)]);
    const context = await this.campaigns.forPlanning(workspaceId, campaignId, 0);
    const startFrom = task.waitsForId ? await this.prisma.taskDraft.findFirst({ where: { taskId: task.waitsForId }, orderBy: { version: "desc" }, select: { text: true, task: { select: { role: true } } } }) : null;
    // The Designer after the Social manager makes a picture for each post: it is given the posts, numbered as they are stored.
    const posts = role === "designer" && startFrom?.task.role === "social" ? postsForDesign(splitPosts(startFrom.text)) : null;
    const last = task.changeNote ? await this.prisma.taskDraft.findFirst({ where: { taskId: task.id }, orderBy: { version: "desc" }, select: { text: true } }) : null;
    const redo = last && task.changeNote ? { draft: last.text, note: task.changeNote } : null;
    const charge = async (credits: number) => {
      spent.credits += credits;
      await this.campaigns.charged(campaignId, credits);
    };

    const started = await this.runner.start({
      accountId,
      workspaceId,
      action: TASK_ACTION,
      turns: [taskSystemTurn(role, brief), taskRequest({ goal: context.goal, summary: context.summary, what: task.what, products: products.filter((product) => task.productIds.includes(product.id)).map((product) => product.name), startFrom: startFrom?.text ?? null, posts, redo })],
      maxOutputTokens: ROLES[role].maxOutputTokens,
      cache: "1h",
    });
    const written = await started.run(new AbortController().signal, () => undefined);
    await charge(written.credits);
    const text = written.text.trim();
    if (written.status !== "complete" || text === "") return null;
    if (ROLES[role].output !== "media") return { text, pictures: [] };

    const pictures: Made["pictures"] = [];
    for (const picture of splitPictures(text)) {
      try {
        const drawn = await this.draw({ accountId, workspaceId, userId: task.plan.approvedById }, picture);
        await charge(drawn.credits);
        if (drawn.file) pictures.push({ ...picture, fileId: drawn.file.id });
      } catch (error) {
        // The first picture decides for the task (paused, or failed). After it, what is drawn is kept: it is paid for.
        if (pictures.length === 0) throw error;
        this.logger.warn({ event: TaskEvent.setCutShort, workspaceId, campaignId, taskId: task.id, pictures: pictures.length, errorCode: error instanceof AppException ? error.errorCode : "failed" }, "A set of pictures was cut short");
        break;
      }
    }
    return pictures.length > 0 ? { text, pictures } : null;
  }

  /** Draws one picture in its format; a model that does not take that shape draws it square. */
  private async draw(who: { accountId: string; workspaceId: string; userId: string | null }, picture: SplitPicture) {
    const ask = (format: DesignFormat) => this.media.start({ kind: "image", ...who, action: DESIGN_ACTION, prompt: picture.prompt, width: DESIGN_FORMATS[format][0], height: DESIGN_FORMATS[format][1], format: "png" });
    try {
      return await (await ask(picture.format)).run();
    } catch (error) {
      if (picture.format === DESIGN_FORMAT_DEFAULT || !(error instanceof AppException) || error.errorCode !== "validation_failed") throw error;
      return (await ask(DESIGN_FORMAT_DEFAULT)).run();
    }
  }
}
