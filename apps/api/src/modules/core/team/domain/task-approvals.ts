import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { PrismaService } from "@/infra/database/prisma.service";
import { SocialAccounts } from "@/modules/core/social/social.module";
import { Posts } from "./posts";
import type { RoleId } from "./roles";
import type { TaskApprovalDto } from "./task-approval.dto";
import { effectOf } from "./task-approval-rules";
import { mayApprove } from "./task-rules";

/**
 * What approving a draft in review would do (docs/features/plan-and-tasks.md, What approving
 * does), read before the person approves and worked out by the rules approving itself follows:
 * who may (`mayApprove`), and the posts it would store (`Posts.planned`). It changes nothing.
 */
@Injectable()
export class TaskApprovals {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: Posts,
    private readonly accounts: SocialAccounts,
  ) {}

  /** `not_found`; `task_not_in_review` when there is nothing to approve. */
  async of(caller: { workspaceId: string; managesFiles: boolean }, taskId: string, utcOffsetMinutes?: number): Promise<TaskApprovalDto> {
    const { workspaceId } = caller;
    const task = await this.prisma.campaignTask.findFirst({
      where: { id: taskId, workspaceId },
      select: { status: true, campaignId: true, drafts: { orderBy: { version: "desc" }, take: 1, select: { preview: true } }, plan: { select: { postsStoredAt: true } } },
    });
    if (!task) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such task");
    if (task.status !== "in_review") throw new AppException(ErrorCode.task_not_in_review, HttpStatus.CONFLICT, "Only a draft in review can be approved");
    const { campaignId } = task;
    const others = campaignId ? await this.prisma.campaignTask.findMany({ where: { workspaceId, campaignId, id: { not: taskId }, status: { notIn: ["approved", "cancelled"] } }, orderBy: { position: "asc" }, select: { role: true, status: true, waitsForId: true } }) : [];
    const preview = task.drafts[0]?.preview ?? false;
    const effect = effectOf({ campaignId, preview, remaining: others.length, created: task.plan?.postsStoredAt != null });
    return {
      effect,
      mayApprove: mayApprove({ campaignId, preview }, caller.managesFiles),
      starts: [...new Set(others.filter((other) => other.status === "waiting" && other.waitsForId === taskId).map((other) => other.role as RoleId))],
      remaining: others.length,
      posts: campaignId && effect === "campaign_created" ? await this.posts.previewOf(workspaceId, campaignId, taskId, utcOffsetMinutes) : [],
      publishing: await this.accounts.isOpen(),
    };
  }
}
