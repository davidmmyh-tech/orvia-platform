import { Injectable } from "@nestjs/common";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ROLE_IDS, type RoleId, ROLES, TASK_STATUSES, TASK_STUCK_MINUTES, type TaskChange, type TaskError, Tasks, WORK_KINDS, type WorkKind, workKindOf } from "@/modules/core/team/team.module";
import type { TaskRoleNumbersDto, TeamTasksDto } from "./team-tasks.dto";

const ATTENTION = 100;
/** The days the numbers by role cover: the same as the AI page's other tables. */
const ROLE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Staff's view of the team's tasks (docs/features/plan-and-tasks.md): the numbers, the tasks that
 * need someone, and running one again or cancelling it. What may be retried or cancelled is the
 * core's rule (Tasks); this adds the audit record. Never a task's text.
 */
@Injectable()
export class TeamTasks {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: Tasks,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
  ) {}

  async get(): Promise<TeamTasksDto> {
    const now = this.clock.now();
    const since = new Date(now.getTime() - TASK_STUCK_MINUTES * 60_000);
    const [numbers, byRole, rows] = await Promise.all([
      this.tasks.numbers(),
      this.byRole(new Date(now.getTime() - ROLE_DAYS * DAY_MS)),
      this.prisma.campaignTask.findMany({
        where: { OR: [{ status: "failed" }, { status: "working", startedAt: { lt: since } }, { status: "queued", error: { not: null } }] },
        orderBy: { updatedAt: "desc" },
        take: ATTENTION,
        select: { id: true, workspaceId: true, campaignId: true, role: true, status: true, error: true, startedAt: true, updatedAt: true, credits: true, workspace: { select: { name: true, accountId: true } } },
      }),
    ]);
    const counts = new Map(numbers.byStatus.map((row) => [row.status, row.tasks]));
    return {
      byStatus: TASK_STATUSES.map((status) => ({ status, tasks: counts.get(status) ?? 0 })),
      stuck: numbers.stuck,
      stuckMinutes: TASK_STUCK_MINUTES,
      byRole,
      roleDays: ROLE_DAYS,
      attention: rows.map(({ workspace, ...row }) => ({ ...row, role: row.role as RoleId, error: row.error as TaskError | null, stuck: row.status === "working", workspaceName: workspace.name, accountId: workspace.accountId })),
    };
  }

  /**
   * Each role's work since `since`: the tasks it was given, and its AI calls with their credits
   * by kind of work. From the call records, so the chat, plans and talks count though they are no task.
   */
  private async byRole(since: Date): Promise<TaskRoleNumbersDto[]> {
    const [tasks, calls] = await Promise.all([
      this.prisma.campaignTask.groupBy({ by: ["role"], where: { createdAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.aiCall.groupBy({ by: ["role", "action"], where: { role: { not: null }, createdAt: { gte: since } }, _count: { _all: true }, _sum: { credits: true } }),
    ]);
    const given = new Map(tasks.map((row) => [row.role, row._count._all]));
    return ROLE_IDS.map((role) => {
      const own = calls.filter((row) => row.role === role);
      const credits = Object.fromEntries(WORK_KINDS.map((kind) => [kind, 0])) as Record<WorkKind, number>;
      for (const row of own) {
        const kind = workKindOf(row.action);
        if (kind) credits[kind] += row._sum.credits ?? 0;
      }
      return {
        role,
        team: ROLES[role].team,
        tasks: given.get(role) ?? 0,
        calls: own.reduce((sum, row) => sum + row._count._all, 0),
        credits: own.reduce((sum, row) => sum + (row._sum.credits ?? 0), 0),
        chatCredits: credits.chat,
        planCredits: credits.plan,
        talkCredits: credits.talk,
        taskCredits: credits.task,
        siteCredits: credits.site,
        catalogCredits: credits.catalog,
      };
    });
  }

  /** Puts a failed or stuck task back in the queue. */
  async retry(taskId: string, actorId: string): Promise<TeamTasksDto> {
    await this.record(AuditAction.taskRetried, await this.tasks.requeue(taskId, true), "queued", actorId);
    return this.get();
  }

  /** Cancels a task that has not ended, and the tasks waiting for it. */
  async cancel(taskId: string, actorId: string): Promise<TeamTasksDto> {
    await this.record(AuditAction.taskCancelled, await this.tasks.cancel(taskId), "cancelled", actorId);
    return this.get();
  }

  private async record(action: (typeof AuditAction)[keyof typeof AuditAction], change: TaskChange, to: string, actorId: string): Promise<void> {
    await this.audit.record({ actor: staffActor(actorId), action, target: { type: AuditTarget.campaignTask, id: change.id }, before: { status: change.from }, after: { status: to, workspaceId: change.workspaceId, role: change.role } });
  }
}
