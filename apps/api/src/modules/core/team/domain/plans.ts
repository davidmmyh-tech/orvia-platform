import { randomUUID } from "node:crypto";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import { AiRunner, Campaigns, type MadeBy, madeBy } from "@/modules/core/ai/ai.module";
import { Briefs } from "@/modules/core/brief/brief.module";
import type { PlanDto, PlanTaskDto } from "./plan.dto";
import { parsePlan, PLAN_ACTION, PLAN_MAKERS, PLAN_RETRY_NOTE, type PlanLine, planRequest, planSystemTurn, startingStatus, withoutLine, withWhat } from "./plan-rules";
import { CHAT_LEAD, type RoleId, ROLES } from "./roles";
import type { TaskError } from "./task-rules";
import { LandingPages } from "./landing-pages";
import { Tasks } from "./tasks";
import { PlanEvent } from "./team.events";

/** One request for a plan at a time per campaign; released when it ends, and by itself if the process dies. */
const LOCK_MS = 3 * 60_000;

const running = () => new AppException(ErrorCode.plan_running, HttpStatus.CONFLICT, "A plan is already being written for this campaign");
const alreadyApproved = () => new AppException(ErrorCode.plan_approved, HttpStatus.CONFLICT, "The plan is approved: its tasks exist");
const failed = () => new AppException(ErrorCode.plan_failed, HttpStatus.UNPROCESSABLE_ENTITY, "No valid plan came back");
const noDraft = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No draft plan, or no such task in it");

const planSelect = {
  id: true,
  status: true,
  lines: true,
  credits: true,
  approvedAt: true,
  createdBy: { select: { name: true } },
  approvedBy: { select: { name: true } },
  tasks: { orderBy: { position: "asc" }, select: { id: true, role: true, what: true, productIds: true, waitsForId: true, status: true, error: true, credits: true } },
} as const;

/**
 * A campaign's plan (docs/features/plan-and-tasks.md): the Team lead writes a task list in one
 * AI action, the person edits and approves it, and only then do tasks exist. Approving asks the
 * worker to run them (Tasks, TaskRunner). The goal, the messages and the tasks' text are never logged.
 */
@Injectable()
export class Plans {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: Tasks,
    private readonly landingPages: LandingPages,
    private readonly campaigns: Campaigns,
    private readonly briefs: Briefs,
    private readonly runner: AiRunner,
    private readonly clock: Clock,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Plans.name);
  }

  async get(workspaceId: string, campaignId: string): Promise<PlanDto> {
    await this.campaigns.assertIn(workspaceId, campaignId);
    return this.read(workspaceId, campaignId);
  }

  /**
   * Asks the Team lead for a plan, in place of a draft there may be. One AI action, asked once
   * more when the answer is not a valid plan; both are charged. Refused before anything is sent:
   * `plan_approved`, `brief_incomplete`, `plan_running`, `ai_unavailable`,
   * `plan_required`, `credits_exhausted`. `plan_failed` when no valid plan came back.
   */
  async draft(caller: Membership, userId: string, campaignId: string, signal: AbortSignal, note: string | null = null): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    const context = await this.campaigns.forPlanning(workspaceId, campaignId);
    if ((await this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: { status: true } }))?.status === "approved") throw alreadyApproved();
    // A landing page is planned only where the store can have one.
    const pages = await this.landingPages.offered(workspaceId);
    const makers = PLAN_MAKERS.filter((role) => ROLES[role].output !== "site" || pages);
    // Throws `brief_incomplete`: the plan starts from the brief.
    const [brief, { products }] = await Promise.all([this.briefs.compiled(workspaceId), this.briefs.get(workspaceId)]);

    const lock = `campaign-plan:${campaignId}`;
    if ((await this.redis.set(lock, "1", "PX", LOCK_MS, "NX")) !== "OK") throw running();
    const base = { accountId: caller.accountId, workspaceId, campaignId };
    try {
      // Asked again with a note: the draft as it is goes with it, so the change is made to it.
      const draft = note ? await this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: { lines: true } }) : null;
      const before = draft ? JSON.stringify({ tasks: (draft.lines as unknown as PlanLine[]).map(({ role, what }) => ({ role, what })) }) : null;
      const turns = [planSystemTurn(brief), planRequest({ ...context, makers, products: products.map((product) => product.name), note, before })];
      let credits = 0;
      let lines: PlanLine[] | null = null;
      let by: MadeBy | null = null;
      for (const attempt of [1, 2] as const) {
        const started = await this.runner.start({
          accountId: caller.accountId,
          workspaceId,
          action: PLAN_ACTION,
          role: CHAT_LEAD,
          turns: attempt === 1 ? turns : [...turns, { role: "user", content: PLAN_RETRY_NOTE }],
          maxOutputTokens: ROLES[CHAT_LEAD].maxOutputTokens,
          cache: "1h",
        });
        const outcome = await started.run(signal, () => undefined);
        credits += outcome.credits;
        by = madeBy(outcome);
        await this.campaigns.charged(campaignId, outcome.credits);
        lines = outcome.status === "complete" ? parsePlan(outcome.text, makers, products, randomUUID) : null;
        // A stopped or failed call is not asked again: only an answer that is not a plan is.
        if (lines || outcome.status !== "complete" || signal.aborted) break;
      }
      if (!lines) {
        this.logger.warn({ event: PlanEvent.draftFailed, ...base, credits }, "Plan draft failed");
        throw failed();
      }
      const now = this.clock.now();
      const data = { lines: lines as object[], credits, ...by, createdAt: now, createdById: userId };
      // Approved meanwhile by someone else: their tasks stand.
      const { count } = await this.prisma.campaignPlan.updateMany({ where: { campaignId, status: "draft" }, data });
      if (count === 0) {
        try {
          await this.prisma.campaignPlan.create({ data: { campaignId, workspaceId, ...data } });
        } catch {
          throw alreadyApproved();
        }
      }
      this.logger.info({ event: PlanEvent.drafted, ...base, tasks: lines.length, credits }, "Plan drafted");
      return await this.read(workspaceId, campaignId);
    } finally {
      await this.redis.del(lock);
    }
  }

  /** Changes what one line of a draft plan asks for. */
  async editTask(caller: Membership, campaignId: string, taskId: string, what: string): Promise<PlanDto> {
    return this.change(caller, campaignId, taskId, (lines) => withWhat(lines, taskId, what));
  }

  /** Removes a line of a draft plan. Removing the last one removes the plan. */
  async removeTask(caller: Membership, campaignId: string, taskId: string): Promise<PlanDto> {
    return this.change(caller, campaignId, taskId, (lines) => withoutLine(lines, taskId));
  }

  /**
   * A plan given whole (plan 15): the tasks the Team lead proposed in a chat, read by the same
   * rules as a written plan (`parsePlan`), saved and approved at once, since the person confirmed
   * them there. No AI is asked. Refused with `plan_approved` when the campaign's plan already is,
   * and `validation_failed` when the tasks are not a plan this workspace can run.
   */
  async adopt(caller: Membership, userId: string, campaignId: string, tasks: unknown, photos: readonly string[] = []): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    await this.campaigns.assertIn(workspaceId, campaignId);
    if ((await this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: { status: true } }))?.status === "approved") throw alreadyApproved();
    const pages = await this.landingPages.offered(workspaceId);
    const makers = PLAN_MAKERS.filter((role) => ROLES[role].output !== "site" || pages);
    const { products } = await this.briefs.get(workspaceId);
    // The product's photos go to whoever draws it: the Designer's pictures start from them.
    const lines = parsePlan(JSON.stringify({ tasks }), makers, products, randomUUID)?.map((line) => (line.role === "designer" && photos.length > 0 ? { ...line, sourceFileIds: [...photos] } : line)) ?? null;
    if (!lines) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The proposed tasks are not a plan this workspace can run", [{ field: "tasks", rule: "plan" }]);
    const now = this.clock.now();
    const data = { lines: lines as object[], credits: 0, createdAt: now, createdById: userId };
    const { count } = await this.prisma.campaignPlan.updateMany({ where: { campaignId, status: "draft" }, data });
    if (count === 0) await this.prisma.campaignPlan.create({ data: { campaignId, workspaceId, ...data } });
    this.logger.info({ event: PlanEvent.drafted, accountId: caller.accountId, workspaceId, campaignId, tasks: lines.length, credits: 0, from: "chat" }, "Plan given from a chat");
    return this.approve(caller, userId, campaignId);
  }

  /**
   * The person approves the plan: each line becomes a task, queued, or waiting when it starts
   * from another task's approved draft.
   * Approving an approved plan changes nothing.
   */
  async approve(caller: Membership, userId: string, campaignId: string): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    await this.campaigns.assertIn(workspaceId, campaignId);
    const approved = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "campaign_plans" WHERE "campaign_id" = ${campaignId}::uuid FOR UPDATE`;
      const plan = await tx.campaignPlan.findUnique({ where: { campaignId }, select: { id: true, status: true, lines: true } });
      if (!plan) throw noDraft();
      if (plan.status === "approved") return 0;
      const lines = plan.lines as unknown as PlanLine[];
      const now = this.clock.now();
      // Tasks first without what they wait for, so the order of the rows does not matter.
      await tx.campaignTask.createMany({
        data: lines.map((line, position) => ({ id: line.id, planId: plan.id, campaignId, workspaceId, role: line.role, what: line.what, productIds: line.productIds, sourceFileIds: line.sourceFileIds ?? [], position, status: startingStatus(line), createdAt: now, updatedAt: now })),
      });
      for (const line of lines.filter((each) => each.waitsForId)) await tx.campaignTask.update({ where: { id: line.id }, data: { waitsForId: line.waitsForId }, select: { id: true } });
      await tx.campaignPlan.update({ where: { id: plan.id }, data: { status: "approved", lines: [], approvedAt: now, approvedById: userId }, select: { id: true } });
      return lines.length;
    });
    if (approved > 0) {
      this.logger.info({ event: PlanEvent.approved, accountId: caller.accountId, workspaceId, campaignId, userId, tasks: approved }, "Plan approved");
      await this.tasks.wake(workspaceId);
    }
    return this.read(workspaceId, campaignId);
  }

  private async change(caller: Membership, campaignId: string, taskId: string, next: (lines: PlanLine[]) => PlanLine[]): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    await this.campaigns.assertIn(workspaceId, campaignId);
    const left = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "campaign_plans" WHERE "campaign_id" = ${campaignId}::uuid FOR UPDATE`;
      const plan = await tx.campaignPlan.findUnique({ where: { campaignId }, select: { id: true, status: true, lines: true } });
      if (plan?.status === "approved") throw alreadyApproved();
      const lines = (plan?.lines ?? []) as unknown as PlanLine[];
      if (!plan || !lines.some((line) => line.id === taskId)) throw noDraft();
      const changed = next(lines);
      if (changed.length === 0) await tx.campaignPlan.delete({ where: { id: plan.id } });
      else await tx.campaignPlan.update({ where: { id: plan.id }, data: { lines: changed as object[] }, select: { id: true } });
      return changed.length;
    });
    this.logger.info({ event: PlanEvent.edited, accountId: caller.accountId, workspaceId, campaignId, tasks: left }, "Plan edited");
    return this.read(workspaceId, campaignId);
  }

  private async read(workspaceId: string, campaignId: string): Promise<PlanDto> {
    const [plan, { products }] = await Promise.all([this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: planSelect }), this.briefs.get(workspaceId)]);
    if (!plan) return { id: null, status: "none", tasks: [], credits: 0, askedByName: null, approvedAt: null, approvedByName: null };
    const names = new Map(products.map((product) => [product.id, product.name]));
    const productsOf = (ids: readonly string[]) => ids.filter((id) => names.has(id)).map((id) => ({ id, name: names.get(id)! }));
    const tasks: PlanTaskDto[] =
      plan.status === "approved"
        ? plan.tasks.map((task) => ({ id: task.id, role: task.role as RoleId, what: task.what, products: productsOf(task.productIds), waitsForId: task.waitsForId, status: task.status, error: task.error as TaskError | null, credits: task.credits }))
        : (plan.lines as unknown as PlanLine[]).map((line) => ({ id: line.id, role: line.role, what: line.what, products: productsOf(line.productIds), waitsForId: line.waitsForId, status: null, error: null, credits: 0 }));
    return { id: plan.id, status: plan.status, tasks, credits: plan.credits, askedByName: plan.createdBy?.name ?? null, approvedAt: plan.approvedAt, approvedByName: plan.approvedBy?.name ?? null };
  }
}
