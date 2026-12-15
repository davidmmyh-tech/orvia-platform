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
import { Posts } from "./posts";
import { ROLE_IDS, type RoleId } from "./roles";
import { TASK_ERRORS, TASK_STUCK_MINUTES, type TaskError } from "./task-rules";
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

const workSelect = { id: true, role: true, campaignId: true, what: true, status: true, error: true, changeNote: true, updatedAt: true, campaign: { select: { title: true } }, drafts: { orderBy: { version: "desc" }, take: 1, select: { version: true, text: true, fileId: true, createdAt: true, pictures: { orderBy: { position: "asc" }, select: { fileId: true, format: true, forPosts: true } } } } } as const;
type WorkRow = Prisma.CampaignTaskGetPayload<{ select: typeof workSelect }>;
const toWork = (task: WorkRow): TaskWorkDto => ({
  taskId: task.id,
  role: task.role as RoleId,
  campaignId: task.campaignId,
  campaignTitle: task.campaign.title,
  what: task.what,
  status: task.status,
  error: (TASK_ERRORS as readonly string[]).includes(task.error ?? "") ? (task.error as TaskError) : null,
  changeNote: task.changeNote,
  draft: task.drafts[0] ?? null,
  updatedAt: task.updatedAt,
});

export interface TaskChange {
  id: string;
  workspaceId: string;
  campaignId: string;
  role: string;
  /** The status it had before. */
  from: string;
}

/**
 * A campaign's tasks once its plan is approved (docs/features/plan-and-tasks.md): asking the
 * worker to run them, running a failed one again, cancelling. Running itself is TaskRunner's job.
 * A task's text is never logged.
 */
@Injectable()
export class Tasks {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly posts: Posts,
    @InjectQueue(RUN_TASKS_QUEUE) private readonly queue: Queue<RunTasksJob>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Tasks.name);
  }

  /** Asks the worker to run what the workspace has ready. Asking twice is harmless: one run at a time per workspace. */
  async wake(workspaceId: string): Promise<void> {
    await this.queue.add("run", { workspaceId, requestId: currentRequestId() }, { attempts: 1, removeOnComplete: true, removeOnFail: 50 });
  }

  /** A person runs a failed task of a campaign again. `task_not_retryable` when it did not fail. */
  async retry(workspaceId: string, campaignId: string, taskId: string): Promise<void> {
    const task = await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId, campaignId }, select: { id: true } });
    if (!task) throw notFound();
    await this.requeue(taskId, false);
  }

  /** A task of the workspace with its latest draft: what a person reads before approving. */
  async work(workspaceId: string, taskId: string): Promise<TaskWorkDto> {
    const task = await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId }, select: workSelect });
    if (!task) throw notFound();
    return toWork(task);
  }

  /**
   * A role's tasks in the workspace: the ones to review first, then the latest changed. With
   * `status`, only those; without, all but the cancelled ones.
   */
  async ofRole(workspaceId: string, role: RoleId, status?: TaskStatusName): Promise<RoleOutputsDto> {
    const tasks = await this.prisma.campaignTask.findMany({ where: { workspaceId, role, status: status ?? { not: "cancelled" } }, orderBy: { updatedAt: "desc" }, take: WORK_SHOWN, select: workSelect });
    const first = (task: WorkRow) => (task.status === "in_review" ? 0 : 1);
    return { outputs: [...tasks].sort((a, b) => first(a) - first(b)).map(toWork) };
  }

  /**
   * A person approves a draft in review: the task is done, and a task that waited for it starts
   * from this draft. `task_not_in_review` otherwise.
   */
  async approve(workspaceId: string, taskId: string, userId: string, utcOffsetMinutes = 0): Promise<TaskWorkDto> {
    const task = await this.review(workspaceId, taskId, { status: "approved", changeNote: null });
    this.logger.info({ event: TaskEvent.approved, workspaceId, campaignId: task.campaignId, taskId, role: task.role, userId }, "Draft approved");
    await this.wake(workspaceId);
    // The last approval creates the campaign: its posts are stored, on the days the Social manager planned.
    await this.posts.storeForCampaign(workspaceId, task.campaignId, utcOffsetMinutes);
    return task;
  }

  /**
   * A person sends a draft in review back with what to change: the role writes it again from its
   * last draft and the note, charged like the first time. The note is never logged.
   */
  async askChanges(workspaceId: string, taskId: string, userId: string, note: string): Promise<TaskWorkDto> {
    const task = await this.review(workspaceId, taskId, { status: "changes_requested", changeNote: note });
    this.logger.info({ event: TaskEvent.changesAsked, workspaceId, campaignId: task.campaignId, taskId, role: task.role, userId }, "Changes asked for on a draft");
    await this.wake(workspaceId);
    return task;
  }

  /** Ends a review: only a task in review, so two people deciding at once cannot both win. */
  private async review(workspaceId: string, taskId: string, data: { status: "approved" | "changes_requested"; changeNote: string | null }): Promise<TaskWorkDto> {
    if (!(await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId }, select: { id: true } }))) throw notFound();
    const { count } = await this.prisma.campaignTask.updateMany({ where: { id: taskId, workspaceId, status: "in_review" }, data: { ...data, updatedAt: this.clock.now() } });
    if (count === 0) throw notInReview();
    return this.work(workspaceId, taskId);
  }

  /**
   * Puts a failed task back in the queue; with `stuck`, also one working longer than
   * TASK_STUCK_MINUTES. Whatever its lost run still writes is dropped (TaskRunner).
   */
  async requeue(taskId: string, stuck: boolean): Promise<TaskChange> {
    const task = await this.prisma.campaignTask.findUnique({ where: { id: taskId }, select: { id: true, workspaceId: true, campaignId: true, role: true, status: true } });
    if (!task) throw notFound();
    const now = this.clock.now();
    const since = new Date(now.getTime() - TASK_STUCK_MINUTES * 60_000);
    const { count } = await this.prisma.campaignTask.updateMany({
      where: { id: taskId, OR: [{ status: "failed" }, ...(stuck ? [{ status: "working" as const, startedAt: { lt: since } }] : [])] },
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
    await this.posts.storeForCampaign(task.workspaceId, task.campaignId);
    return { id: task.id, workspaceId: task.workspaceId, campaignId: task.campaignId, role: task.role, from: task.status };
  }

  /** For staff: tasks in each status, how many are stuck, and the credits each role's tasks used. Counts only. */
  async numbers(): Promise<{ byStatus: { status: string; tasks: number }[]; stuck: number; byRole: { role: RoleId; tasks: number; credits: number }[] }> {
    const since = new Date(this.clock.now().getTime() - TASK_STUCK_MINUTES * 60_000);
    const [statuses, stuck, roles] = await Promise.all([
      this.prisma.campaignTask.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.campaignTask.count({ where: { status: "working", startedAt: { lt: since } } }),
      this.prisma.campaignTask.groupBy({ by: ["role"], _count: { _all: true }, _sum: { credits: true } }),
    ]);
    const byRole = new Map(roles.map((row) => [row.role, row]));
    return {
      byStatus: statuses.map((row) => ({ status: row.status, tasks: row._count._all })),
      stuck,
      byRole: ROLE_IDS.map((role) => ({ role, tasks: byRole.get(role)?._count._all ?? 0, credits: byRole.get(role)?._sum.credits ?? 0 })),
    };
  }
}
