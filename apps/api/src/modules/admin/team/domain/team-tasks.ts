import { Injectable } from "@nestjs/common";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { type RoleId, TASK_STATUSES, TASK_STUCK_MINUTES, type TaskChange, type TaskError, Tasks } from "@/modules/core/team/team.module";
import type { TeamTasksDto } from "./team-tasks.dto";

const ATTENTION = 100;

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
    const [numbers, rows] = await Promise.all([
      this.tasks.numbers(),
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
      byRole: numbers.byRole,
      attention: rows.map(({ workspace, ...row }) => ({ ...row, role: row.role as RoleId, error: row.error as TaskError | null, stuck: row.status === "working", workspaceName: workspace.name, accountId: workspace.accountId })),
    };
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
