import { randomInt } from "node:crypto";
import { InjectQueue } from "@nestjs/bullmq";
import { HttpStatus, Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { currentRequestId } from "@/common/responses/request-id.middleware";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { JobData } from "@/infra/queue/queue.module";
import type { TaskStatusName } from "./plan.dto";
import { directWorkNote } from "./plan-rules";
import { Posts } from "./posts";
import { Proposals } from "@/modules/core/ai/ai.module";
import { Files } from "@/modules/core/files/files.module";
import { PRODUCT_SEED_MAX } from "./product-rules";
import type { RoleId } from "./roles";
import { splitPosts } from "./post-rules";
import { mayApprove, needsPerson, PERSON_ENDS_CODES, TASK_ERRORS, TASK_STUCK_MINUTES, type TaskError } from "./task-rules";
import { readBrief, storyboardOfTask, type TaskBrief } from "./task-brief-rules";
import { isVideoShape, VIDEO_MAKE } from "./video-rules";
import { readDraftSound } from "./video-sound-rules";
import { readLeftOff } from "./put-on-rules";
import type { RoleOutputsDto, TaskWorkDto } from "./task-work.dto";
import { TaskEvent } from "./team.events";

/** One job runs a workspace's tasks, one after the other; a second job every minute finds work that was missed. */
export const RUN_TASKS_QUEUE = "team.run-tasks";
export type RunTasksJob = JobData<{ workspaceId?: string }>;

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such task");
const notRetryable = () => new AppException(ErrorCode.task_not_retryable, HttpStatus.CONFLICT, "Only a failed task, or one stuck working, is run again");
const notCancellable = () => new AppException(ErrorCode.task_not_cancellable, HttpStatus.CONFLICT, "Only a task that has not ended is cancelled");

const notInReview = () => new AppException(ErrorCode.task_not_in_review, HttpStatus.CONFLICT, "Only a task whose draft is in review is approved or sent back");

/** Statuses a task can still be cancelled from: nothing of it was approved or ended. */
const OPEN = ["queued", "waiting", "working", "changes_requested", "failed"] as const;
/** The most tasks listed for a role. */
const WORK_SHOWN = 50;
/** The most work asked for directly in a chat that its Team chat is told. */
const DIRECT_WORK_TOLD = 10;

const workSelect = { id: true, role: true, campaignId: true, make: true, format: true, scenes: true, sceneFileId: true, brief: true, waitsForId: true, plan: { select: { direction: true } }, faceFileIds: true, sourceFileIds: true, cleanFileIds: true, full: true, what: true, status: true, error: true, changeNote: true, changePicture: true, changeSound: true, silentFileId: true, updatedAt: true, approvedAutomatically: true, replacedById: true, campaign: { select: { title: true, conversation: { select: { id: true } } } }, drafts: { orderBy: { version: "desc" }, take: 1, select: { id: true, version: true, text: true, fileId: true, preview: true, pageId: true, sound: true, leftOff: true, credits: true, createdAt: true, pictures: { orderBy: { position: "asc" }, select: { id: true, fileId: true, format: true, forPosts: true } } } } } as const;
type WorkRow = Prisma.CampaignTaskGetPayload<{ select: typeof workSelect }>;
/** What was decided for a task, as it is answered: a video's storyboard (the one stored, or what a video asked before there were storyboards says), else its role's brief. */
const briefOf = (task: WorkRow): TaskBrief | null => {
  if (task.make !== VIDEO_MAKE) return readBrief(task.role, task.brief, { files: null, plan: true });
  // A video already made whose storyboard says nothing of sound was made before videos had any: it reads as silent.
  const video = storyboardOfTask(task, task.drafts.length > 0);
  return video ? { video } : null;
};
/** `kept`: the ids, among the tasks' `silentFileId`, of videos still kept without their sound. `chats`: the chat whose proposal started each task asked for directly, and each campaign, by its id. */
const toWork = (task: WorkRow, kept: ReadonlySet<string>, chats: ReadonlyMap<string, string>): TaskWorkDto => ({
  taskId: task.id,
  role: task.role as RoleId,
  campaignId: task.campaignId,
  campaignTitle: task.campaign?.title ?? null,
  // The chat that holds its card: a campaign started beside another has an empty one of its own.
  chatId: chats.get(task.campaignId ?? task.id) ?? task.campaign?.conversation?.id ?? null,
  replacedById: task.replacedById,
  approvedAutomatically: task.approvedAutomatically,
  make: task.make,
  shape: isVideoShape(task.format) ? task.format : null,
  brief: briefOf(task),
  direction: task.plan?.direction || null,
  // Said only while the task stands failed for it: run again, it has no reason yet.
  faceFileIds: task.error === "picture_has_face" ? task.faceFileIds : [],
  sourceFileIds: task.sourceFileIds,
  cleanFileIds: task.cleanFileIds,
  full: task.full,
  what: task.what,
  status: task.status,
  error: (TASK_ERRORS as readonly string[]).includes(task.error ?? "") ? (task.error as TaskError) : null,
  changeNote: task.changeNote,
  changePicture: task.changePicture,
  soundChangeable: task.make === VIDEO_MAKE && task.status === "in_review" && task.silentFileId !== null && kept.has(task.silentFileId),
  changeSound: task.changeSound && task.status !== "in_review" && task.status !== "approved",
  // The Social manager's draft is also given as its posts, read by the one reader that stores them.
  draft: task.drafts[0] ? { ...task.drafts[0], sound: readDraftSound(task.drafts[0].sound), leftOff: readLeftOff(task.drafts[0].leftOff), posts: task.role === "social" ? splitPosts(task.drafts[0].text) : [] } : null,
  updatedAt: task.updatedAt,
});

/** Which group of the tasks list a task is in. */
const groupOf = (task: { status: string; error: string | null }): "needs_you" | "working" | "done" => (needsPerson(task) ? "needs_you" : task.status === "approved" ? "done" : "working");
/** The same groups as a query (`needsPerson` in SQL): a task paused for something the person can end is with what needs them, not with what is being made. */
const PAUSED_FOR_PERSON: Prisma.CampaignTaskWhereInput = { status: "queued", error: { in: [...PERSON_ENDS_CODES] } };
const GROUP_WHERE: Record<"needs_you" | "working" | "done", Prisma.CampaignTaskWhereInput> = {
  needs_you: { OR: [{ status: { in: ["in_review", "failed"] } }, PAUSED_FOR_PERSON] },
  // Spelled out, not `NOT: PAUSED_FOR_PERSON`: in SQL a task with no reason (`error` null) is neither in nor out of a list, and would be left out of every group.
  working: { OR: [{ status: { in: ["working", "waiting", "changes_requested"] } }, { status: "queued", OR: [{ error: null }, { error: { notIn: [...PERSON_ENDS_CODES] } }] }] },
  done: { status: "approved" },
};
/** Within what needs the person: a draft waits for an answer, a failure for a retry, a pause for credits, a plan or the brief. */
const needOrder = (status: string): number => (status === "in_review" ? 0 : status === "failed" ? 1 : 2);

/** A seed for a 3D model's task: the same for its preview and its full model. */
export const newSeed = (): number => randomInt(1, PRODUCT_SEED_MAX + 1);

export interface TaskChange {
  id: string;
  workspaceId: string;
  /** Null for a task asked for directly. */
  campaignId: string | null;
  role: string;
  /** The status it had before. */
  from: string;
}

/**
 * A campaign's tasks once its plan is approved, and the ones asked for directly
 * (docs/features/plan-and-tasks.md): asking the worker to run them, reviewing their drafts,
 * running a failed one again, cancelling. Running itself is TaskRunner's job.
 * A task's text is never logged.
 */
@Injectable()
export class Tasks {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly posts: Posts,
    private readonly files: Files,
    private readonly proposals: Proposals,
    @InjectQueue(RUN_TASKS_QUEUE) private readonly queue: Queue<RunTasksJob>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Tasks.name);
  }

  /** Asks the worker to run what the workspace has ready. Asking twice is harmless: one run at a time per workspace. */
  async wake(workspaceId: string): Promise<void> {
    await this.queue.add("run", { workspaceId, requestId: currentRequestId() }, { attempts: 1, removeOnComplete: true, removeOnFail: 50 });
  }

  /** A person runs a failed or paused task of a campaign again. `task_not_retryable` when it is neither. */
  async retry(workspaceId: string, campaignId: string, taskId: string): Promise<void> {
    const task = await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId, campaignId }, select: { id: true } });
    if (!task) throw notFound();
    await this.requeue(taskId, false);
  }

  /** A task of the workspace with its latest draft: what a person reads before approving. */
  async work(workspaceId: string, taskId: string): Promise<TaskWorkDto> {
    const task = await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId }, select: workSelect });
    if (!task) throw notFound();
    return (await this.answered(workspaceId, [task]))[0]!;
  }

  /** Tasks as they are answered. One read says which videos in review are still kept without their sound, so their sound can be changed alone; another, which chat each one came from. */
  private async answered(workspaceId: string, tasks: WorkRow[]): Promise<TaskWorkDto[]> {
    const silent = tasks.flatMap((task) => (task.make === VIDEO_MAKE && task.status === "in_review" && task.silentFileId ? [task.silentFileId] : []));
    const kept = new Set(silent.length > 0 ? (await this.files.videoFacts(workspaceId, silent)).keys() : []);
    const chats = await this.proposals.chatsOf(workspaceId, [...new Set(tasks.map((task) => task.campaignId ?? task.id))]);
    return tasks.map((task) => toWork(task, kept, chats));
  }

  /**
   * A role's tasks in the workspace: the ones to review first, then the latest changed. With
   * `status`, only those; without, all but the cancelled ones.
   */
  async ofRole(workspaceId: string, role: RoleId, status?: TaskStatusName): Promise<RoleOutputsDto> {
    const tasks = await this.prisma.campaignTask.findMany({ where: { workspaceId, role, status: status ?? { not: "cancelled" } }, orderBy: { updatedAt: "desc" }, take: WORK_SHOWN, select: workSelect });
    const first = (task: WorkRow) => (task.status === "in_review" ? 0 : 1);
    return { outputs: await this.answered(workspaceId, [...tasks].sort((a, b) => first(a) - first(b))) };
  }

  /**
   * Every task of the workspace in one list (docs/features/plan-and-tasks.md, Tasks; plan 15, stage 7):
   * what needs a person first (a draft to review, a failed task, one paused for what they can end:
   * `needsPerson`), then what is being made, then the latest done. Filtered by group,
   * role, campaign or chat (its own campaign, and everything a proposal of it started). Cancelled tasks are left out.
   */
  async list(workspaceId: string, query: { group?: "needs_you" | "working" | "done"; role?: RoleId; campaignId?: string; chatId?: string }): Promise<{ items: TaskWorkDto[]; needsYou: number }> {
    const started = query.chatId ? await this.proposals.startedBy(workspaceId, query.chatId) : [];
    const where: Prisma.CampaignTaskWhereInput = { workspaceId, ...(query.role ? { role: query.role } : {}), ...(query.campaignId ? { campaignId: query.campaignId } : {}), ...(query.chatId ? { OR: [{ campaign: { conversation: { id: query.chatId } } }, { campaignId: { in: started } }, { id: { in: started }, campaignId: null }] } : {}) };
    const read = (group: "needs_you" | "working" | "done") => this.prisma.campaignTask.findMany({ where: { AND: [where, GROUP_WHERE[group]] }, orderBy: { updatedAt: "desc" }, take: WORK_SHOWN, select: workSelect });
    const wanted = query.group ? [query.group] : (["needs_you", "working", "done"] as const);
    const [rows, needsYou] = await Promise.all([Promise.all(wanted.map(read)), this.prisma.campaignTask.count({ where: { AND: [where, GROUP_WHERE.needs_you] } })]);
    const items = rows.flat().sort((a, b) => wanted.indexOf(groupOf(a)) - wanted.indexOf(groupOf(b)) || needOrder(a.status) - needOrder(b.status));
    return { items: await this.answered(workspaceId, items), needsYou };
  }

  /** What the Team chat is told of the work one chat asked for directly, done work included (directWorkNote). */
  async directWork(workspaceId: string, conversationId: string): Promise<string> {
    return directWorkNote(await this.directTasks(workspaceId, conversationId));
  }

  /** The pictures of the product shots one chat asked for and the person approved, by file id: the ones `directWork` names, which a product may be given. */
  async approvedShots(workspaceId: string, conversationId: string): Promise<string[]> {
    return (await this.directTasks(workspaceId, conversationId)).flatMap((task) => task.shots.map((shot) => shot.fileId));
  }

  /** The work one chat asked for directly, the latest first; approved product shots with their pictures, in the set's order. */
  private async directTasks(workspaceId: string, conversationId: string) {
    const ids = await this.proposals.startedBy(workspaceId, conversationId);
    if (ids.length === 0) return [];
    const tasks = await this.prisma.campaignTask.findMany({
      where: { workspaceId, id: { in: ids }, campaignId: null, status: { not: "cancelled" } },
      orderBy: { createdAt: "desc" },
      take: DIRECT_WORK_TOLD,
      select: { id: true, role: true, what: true, status: true, make: true, drafts: { orderBy: { version: "desc" }, take: 1, select: { pictures: { orderBy: { position: "asc" }, select: { fileId: true, file: { select: { originalName: true } } } } } } },
    });
    return tasks.map(({ drafts, make, ...task }) => ({
      ...task,
      shots: make === "shots" && task.status === "approved" ? (drafts[0]?.pictures ?? []).flatMap(({ fileId, file }) => (fileId && file ? [{ fileId, name: file.originalName }] : [])) : [],
    }));
  }

  /**
   * Work one chat asked for directly that new work can still take the place of, by its id: it was
   * neither approved nor put aside. Null for any other: what is asked for then is more work.
   */
  async replaceable(workspaceId: string, conversationId: string, taskId: string | null | undefined): Promise<string | null> {
    if (!taskId || !(await this.proposals.startedBy(workspaceId, conversationId)).includes(taskId)) return null;
    return (await this.prisma.campaignTask.findFirst({ where: { id: taskId, ...this.undecided(workspaceId) }, select: { id: true } }))?.id ?? null;
  }

  /** The new work a person confirmed (`by`) takes the place of work asked for directly: that one ends, outdated, and names it. Approved or put aside meanwhile, it stays as it was. */
  async replace(workspaceId: string, taskId: string, by: string, userId: string): Promise<void> {
    const { count } = await this.prisma.campaignTask.updateMany({ where: { id: taskId, ...this.undecided(workspaceId) }, data: { status: "cancelled", replacedById: by, error: null, changeNote: null, changePicture: null, updatedAt: this.clock.now() } });
    if (count > 0) this.logger.info({ event: TaskEvent.replaced, workspaceId, taskId, by, userId }, "Work asked for directly was replaced");
  }

  /** Work asked for directly that nobody approved or put aside. */
  private undecided(workspaceId: string) {
    return { workspaceId, campaignId: null, status: { in: [...OPEN, "in_review" as const] } };
  }

  /**
   * A person approves a draft in review: the task is done, and a task that waited for it starts
   * from this draft. `task_not_in_review` otherwise. Approving a 3D model's preview asks for the
   * full model: the task is queued again and comes back to review with it. Approving any other
   * work asked for directly keeps it: its files are saved to the workspace's files first, which
   * only those who manage the workspace's files may do (`forbidden`) and which storage may refuse
   * (`storage_full`, `plan_required`); the draft then stays in review. A campaign's video is kept
   * the same way when its draft is approved, with the same refusals from storage.
   */
  async approve(caller: { workspaceId: string; accountId: string; managesFiles: boolean }, taskId: string, userId: string, utcOffsetMinutes?: number): Promise<TaskWorkDto> {
    const { workspaceId } = caller;
    const made = await this.prisma.campaignTask.findFirst({
      where: { id: taskId, workspaceId, status: "in_review", campaignId: null },
      select: { role: true, drafts: { orderBy: { version: "desc" }, take: 1, select: { fileId: true, preview: true, pictures: { select: { fileId: true } } } } },
    });
    if (made?.drafts[0]?.preview) {
      // Only a task still in review, so two people deciding at once cannot both win.
      const { count } = await this.prisma.campaignTask.updateMany({ where: { id: taskId, workspaceId, status: "in_review" }, data: { status: "queued", full: true, error: null, updatedAt: this.clock.now() } });
      if (count === 0) throw notInReview();
      this.logger.info({ event: TaskEvent.fullAsked, workspaceId, taskId, role: made.role, userId }, "Preview approved: the full model is asked for");
      await this.wake(workspaceId);
      return this.work(workspaceId, taskId);
    }
    if (made) {
      if (!mayApprove({ campaignId: null, preview: false }, caller.managesFiles)) throw new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, "Only those who manage the workspace's files keep what was made");
      const draft = made.drafts[0];
      const fileIds = [...new Set([draft?.fileId, ...(draft?.pictures.map((picture) => picture.fileId) ?? [])].filter((id): id is string => !!id))];
      for (const fileId of fileIds) await this.files.keep(workspaceId, caller.accountId, fileId, userId);
    }
    // A campaign's video is kept too (docs/features/videos.md, Making it): it goes out in a post or is shown on the store, and a file nobody saved is deleted within days. A campaign's pictures are kept when a post uses them (Posts.keepUsed).
    const video = made ? null : await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId, status: "in_review", make: VIDEO_MAKE }, select: { drafts: { orderBy: { version: "desc" }, take: 1, select: { fileId: true } } } });
    if (video?.drafts[0]?.fileId) await this.files.keepAmong(workspaceId, [video.drafts[0].fileId], userId);
    const task = await this.review(workspaceId, taskId, { status: "approved", changeNote: null });
    this.logger.info({ event: TaskEvent.approved, workspaceId, campaignId: task.campaignId, taskId, role: task.role, userId }, "Draft approved");
    if (!task.campaignId) return task;
    await this.wake(workspaceId);
    // The last approval creates the campaign: its posts are stored, on the days the Social manager planned.
    await this.posts.storeForCampaign(workspaceId, task.campaignId, utcOffsetMinutes);
    // A campaign's video approved after its posts were stored (made again, or approved last): the posts that would have had it get it now (Posts.attachVideo). After the approval, since only an approved video is a campaign's.
    if (task.role === "video" && video?.drafts[0]?.fileId) await this.posts.attachVideo(workspaceId, task.campaignId, video.drafts[0].fileId);
    return task;
  }

  /**
   * Approves a draft just made, when its role approves by itself in the workspace (plan 15): the
   * same approval a person makes, in the name of who switched it on, marked as automatic. A plan's
   * tasks only. One that cannot be approved (the approval refused) stays in review for a person.
   */
  async autoApprove(task: { id: string; workspaceId: string; accountId: string; campaignId: string | null; role: string }, approverId: string): Promise<boolean> {
    return task.campaignId ? this.approveByItself(task, approverId) : false;
  }

  /** The approval of a draft nobody pressed a button for, in the name of who agreed to it before: a role that approves by itself, or a film made for a draft store's template (sites/fill.md, "The film"). False when refused: it stays in review. */
  async approveByItself(task: { id: string; workspaceId: string; accountId: string; campaignId: string | null; role: string }, approverId: string): Promise<boolean> {
    try {
      await this.approve({ workspaceId: task.workspaceId, accountId: task.accountId, managesFiles: true }, task.id, approverId);
      await this.prisma.campaignTask.update({ where: { id: task.id }, data: { approvedAutomatically: true }, select: { id: true } });
      this.logger.info({ event: TaskEvent.approved, workspaceId: task.workspaceId, campaignId: task.campaignId, taskId: task.id, role: task.role, automatic: true }, "Draft approved automatically");
      return true;
    } catch (error) {
      this.logger.warn({ event: TaskEvent.approved, workspaceId: task.workspaceId, taskId: task.id, role: task.role, automatic: false, errorCode: error instanceof AppException ? error.errorCode : "unknown" }, "Draft left for a person: it could not be approved automatically");
      return false;
    }
  }

  /**
   * A person asks for another preview of a 3D model, in place of the one in review: made again
   * from the same photos with a new seed, charged like the first. `task_not_in_review` for
   * anything else.
   */
  async again(workspaceId: string, taskId: string, userId: string, note = ""): Promise<TaskWorkDto> {
    const task = await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId }, select: { role: true, make: true, full: true } });
    if (!task) throw notFound();
    const { count } = task.make !== "model3d" || task.full ? { count: 0 } : await this.prisma.campaignTask.updateMany({ where: { id: taskId, workspaceId, status: "in_review", full: false }, data: { status: "changes_requested", seed: newSeed(), changeNote: note || null, changePicture: null, ...(note ? { cleanFileIds: [] } : {}), updatedAt: this.clock.now() } });
    if (count === 0) throw notInReview();
    this.logger.info({ event: TaskEvent.changesAsked, workspaceId, campaignId: null, taskId, role: task.role, userId, onePicture: false }, "Another preview asked for");
    await this.wake(workspaceId);
    return this.work(workspaceId, taskId);
  }

  /** A person runs again work they asked for directly that failed or is paused. `task_not_retryable` for a plan's task (its campaign's plan runs it again) and for one that is neither. */
  async retryOwn(workspaceId: string, taskId: string): Promise<TaskWorkDto> {
    const task = await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId }, select: { campaignId: true } });
    if (!task) throw notFound();
    if (task.campaignId) throw notRetryable();
    await this.requeue(taskId, false);
    return this.work(workspaceId, taskId);
  }

  /**
   * A person drops work they asked for directly, whatever it made: the task is cancelled, and
   * what it made is deleted on its day like any file nobody saved. `task_not_cancellable` for a
   * plan's task (it is part of its campaign) and for one that already ended.
   */
  async discard(workspaceId: string, taskId: string, userId: string): Promise<TaskWorkDto> {
    const task = await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId }, select: { campaignId: true, role: true, status: true } });
    if (!task) throw notFound();
    const { count } = task.campaignId ? { count: 0 } : await this.prisma.campaignTask.updateMany({ where: { id: taskId, ...this.undecided(workspaceId) }, data: { status: "cancelled", error: null, changeNote: null, changePicture: null, updatedAt: this.clock.now() } });
    if (count === 0) throw notCancellable();
    this.logger.info({ event: TaskEvent.discarded, workspaceId, taskId, role: task.role, from: task.status, userId }, "Work asked for directly was discarded");
    return this.work(workspaceId, taskId);
  }

  /**
   * A person sends a draft in review back with what to change: the role writes it again from its
   * last draft and the note, charged like the first time. The note is never logged.
   */
  async askChanges(workspaceId: string, taskId: string, userId: string, note: string, picture?: number): Promise<TaskWorkDto> {
    // One picture of a set: it must be in the draft being reviewed.
    if (picture !== undefined) {
      if (picture > (await this.latestPictures(workspaceId, taskId))) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [{ field: "picture", rule: "max" }]);
    }
    const task = await this.review(workspaceId, taskId, { status: "changes_requested", changeNote: note, changePicture: picture ?? null });
    this.logger.info({ event: TaskEvent.changesAsked, workspaceId, campaignId: task.campaignId, taskId, role: task.role, userId, onePicture: picture !== undefined }, "Changes asked for on a draft");
    await this.wake(workspaceId);
    return task;
  }

  /** How many pictures the task's latest draft holds. */
  private async latestPictures(workspaceId: string, taskId: string): Promise<number> {
    const draft = await this.prisma.taskDraft.findFirst({ where: { taskId, workspaceId }, orderBy: { version: "desc" }, select: { _count: { select: { pictures: true } } } });
    return draft?._count.pictures ?? 0;
  }

  /** Ends a review: only a task in review, so two people deciding at once cannot both win. */
  private async review(workspaceId: string, taskId: string, data: { status: "approved" | "changes_requested"; changeNote: string | null; changePicture?: number | null }): Promise<TaskWorkDto> {
    if (!(await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId }, select: { id: true } }))) throw notFound();
    const { count } = await this.prisma.campaignTask.updateMany({ where: { id: taskId, workspaceId, status: "in_review" }, data: { ...data, updatedAt: this.clock.now() } });
    if (count === 0) throw notInReview();
    return this.work(workspaceId, taskId);
  }

  /**
   * Puts a failed task back in the queue, and a paused one (queued with its reason: no credits, no
   * plan, AI unavailable) at once, without waiting for the sweep to come back to it; with `stuck`,
   * also one working longer than TASK_STUCK_MINUTES. Whatever its lost run still writes is dropped
   * (TaskRunner). A paused task whose reason still holds pauses again with it.
   */
  async requeue(taskId: string, stuck: boolean): Promise<TaskChange> {
    const task = await this.prisma.campaignTask.findUnique({ where: { id: taskId }, select: { id: true, workspaceId: true, campaignId: true, role: true, status: true } });
    if (!task) throw notFound();
    const now = this.clock.now();
    const since = new Date(now.getTime() - TASK_STUCK_MINUTES * 60_000);
    const { count } = await this.prisma.campaignTask.updateMany({
      where: { id: taskId, OR: [{ status: "failed" }, { status: "queued", error: { not: null } }, ...(stuck ? [{ status: "working" as const, startedAt: { lt: since } }] : [])] },
      data: { status: "queued", error: null, startedAt: null, updatedAt: now },
    });
    if (count === 0) throw notRetryable();
    this.logger.info({ event: TaskEvent.retried, workspaceId: task.workspaceId, campaignId: task.campaignId, taskId, role: task.role, from: task.status }, "Task queued again");
    await this.wake(task.workspaceId);
    return { id: task.id, workspaceId: task.workspaceId, campaignId: task.campaignId, role: task.role, from: task.status };
  }

  /** Cancels a task that has not ended, and with it the tasks waiting for it: they could never start. */
  async cancel(taskId: string): Promise<TaskChange> {
    const task = await this.prisma.campaignTask.findUnique({ where: { id: taskId }, select: { id: true, workspaceId: true, campaignId: true, role: true, status: true } });
    if (!task) throw notFound();
    const now = this.clock.now();
    const { count } = await this.prisma.campaignTask.updateMany({ where: { id: taskId, status: { in: [...OPEN] } }, data: { status: "cancelled", error: null, updatedAt: now } });
    if (count === 0) throw notCancellable();
    let waiting = [taskId];
    while (waiting.length > 0) {
      const next = await this.prisma.campaignTask.findMany({ where: { waitsForId: { in: waiting }, status: "waiting" }, select: { id: true } });
      waiting = next.map((each) => each.id);
      if (waiting.length > 0) await this.prisma.campaignTask.updateMany({ where: { id: { in: waiting }, status: "waiting" }, data: { status: "cancelled", updatedAt: now } });
    }
    this.logger.info({ event: TaskEvent.cancelled, workspaceId: task.workspaceId, campaignId: task.campaignId, taskId, role: task.role, from: task.status }, "Task cancelled");
    // Cancelling the last open task also creates the campaign.
    if (task.campaignId) await this.posts.storeForCampaign(task.workspaceId, task.campaignId);
    return { id: task.id, workspaceId: task.workspaceId, campaignId: task.campaignId, role: task.role, from: task.status };
  }

  /** For staff: tasks in each status, and how many are stuck. Counts only. */
  async numbers(): Promise<{ byStatus: { status: string; tasks: number }[]; stuck: number }> {
    const since = new Date(this.clock.now().getTime() - TASK_STUCK_MINUTES * 60_000);
    const [statuses, stuck] = await Promise.all([
      this.prisma.campaignTask.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.campaignTask.count({ where: { status: "working", startedAt: { lt: since } } }),
    ]);
    return {
      byStatus: statuses.map((row) => ({ status: row.status, tasks: row._count._all })),
      stuck,
    };
  }
}
