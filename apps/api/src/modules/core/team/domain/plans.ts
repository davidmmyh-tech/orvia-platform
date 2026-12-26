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
import { AiRunner, Campaigns, type Dropped, droppedForLog, type MadeBy, madeBy, MediaRunner } from "@/modules/core/ai/ai.module";
import { Briefs, firstJsonObject } from "@/modules/core/brief/brief.module";
import type { PlanDto, PlanTaskDto } from "./plan.dto";
import type { Prisma } from "@/generated/prisma/client";
import { Files } from "@/modules/core/files/files.module";
import { PlanMakers } from "./plan-makers";
import { PutOn } from "./put-on";
import { directionOf, parsePlan, PLAN_ACTION, type PlanLine, planRequest, planRetryNote, planSystemTurn, type ReadPlan, startingStatus, storedLines, unavailableIn, VIDEO_MAKER, videoAfterPictures, withoutLine, withWhat } from "./plan-rules";
import { TEAM_CHAT, type RoleId, ROLES } from "./roles";
import { briefPartOf, filesOfBrief, readBrief, storyboardProblem, type TaskBrief } from "./task-brief-rules";
import type { TaskError } from "./task-rules";
import { Tasks } from "./tasks";
import { PlanEvent } from "./team.events";
import { VIDEO_MAKE, VIDEO_PICTURES_MAX } from "./video-rules";
import { soundMade } from "./video-sound-rules";

/** One request for a plan at a time per campaign; released when it ends, and by itself if the process dies. */
const LOCK_MS = 3 * 60_000;

const running = () => new AppException(ErrorCode.plan_running, HttpStatus.CONFLICT, "A plan is already being written for this campaign");
const alreadyApproved = () => new AppException(ErrorCode.plan_approved, HttpStatus.CONFLICT, "The plan is approved: its tasks exist");
const failed = () => new AppException(ErrorCode.plan_failed, HttpStatus.UNPROCESSABLE_ENTITY, "No valid plan came back");
const noDraft = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No draft plan, or no such task in it");
const invalid = (field: string, rule: string) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [{ field, rule }]);
/** A plan a chat proposed gives work to a role that cannot work in this workspace now (`unavailableIn`). */
const unavailable = (what: "page" | "video") =>
  what === "page"
    ? new AppException(ErrorCode.plan_page_unavailable, HttpStatus.CONFLICT, "The plan holds a landing page, and the store has no address a page can open at")
    : new AppException(ErrorCode.plan_video_unavailable, HttpStatus.CONFLICT, "The plan holds a video, and videos are off");

const planSelect = {
  id: true,
  status: true,
  lines: true,
  direction: true,
  credits: true,
  approvedAt: true,
  createdBy: { select: { name: true } },
  approvedBy: { select: { name: true } },
  tasks: { orderBy: { position: "asc" }, select: { id: true, role: true, what: true, productIds: true, waitsForId: true, status: true, error: true, credits: true, brief: true } },
} as const;

/** A stored task's brief, as it is answered: read by the one reader, so a task with none, or one stored before there were briefs, answers null. */
const briefOf = (role: string, stored: unknown): TaskBrief | null => readBrief(role, stored, { files: null, plan: true });

/**
 * A campaign's plan (docs/features/plan-and-tasks.md): the Team chat writes a task list in one
 * AI action, the person edits and approves it, and only then do tasks exist. Approving asks the
 * worker to run them (Tasks, TaskRunner). The goal, the messages and the tasks' text are never logged.
 */
@Injectable()
export class Plans {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: Tasks,
    private readonly planMakers: PlanMakers,
    private readonly files: Files,
    private readonly campaigns: Campaigns,
    private readonly briefs: Briefs,
    private readonly runner: AiRunner,
    private readonly media: MediaRunner,
    private readonly putOn: PutOn,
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
   * Asks the Team chat for a plan, in place of a draft there may be. One AI action, asked once
   * more when the answer is not a valid plan, or a part of it could not be read, and told what was
   * wrong; both are charged. What is still lost is kept on its line and said on the plan page. A direction the person wrote or
   * changed themselves is kept: the Team chat is given it and plans to it, and what it answers as
   * the direction is not read; a direction they cleared is written anew. Refused before anything is sent:
   * `plan_approved`, `brief_incomplete`, `plan_running`, `ai_unavailable`,
   * `plan_required`, `credits_exhausted`. `plan_failed` when no valid plan came back.
   */
  async draft(caller: Membership, userId: string, campaignId: string, signal: AbortSignal, note: string | null = null): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    const context = await this.campaigns.forPlanning(workspaceId, campaignId);
    if ((await this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: { status: true } }))?.status === "approved") throw alreadyApproved();
    const makers = await this.planMakers.of(workspaceId);
    // Throws `brief_incomplete`: the plan starts from the brief.
    const [brief, { products }] = await Promise.all([this.briefs.compiled(workspaceId), this.briefs.get(workspaceId)]);

    const lock = `campaign-plan:${campaignId}`;
    if ((await this.redis.set(lock, "1", "PX", LOCK_MS, "NX")) !== "OK") throw running();
    const base = { accountId: caller.accountId, workspaceId, campaignId };
    try {
      // Asked again with a note: the draft as it is goes with it, so the change is made to it.
      const draft = await this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: { lines: true, direction: true, directionEdited: true } });
      // The person's own direction stands: the plan is written to it.
      const kept = draft?.directionEdited && draft.direction !== "" ? draft.direction : null;
      const before = draft && note ? JSON.stringify({ direction: draft.direction, tasks: storedLines(draft.lines).map(({ role, what, brief }) => ({ role, what, ...(brief ? { brief } : {}) })) }) : null;
      const turns = [planSystemTurn(brief, makers, soundMade(await this.media.soundOptions())), planRequest({ now: this.clock.now(), ...context, makers, products: products.map((product) => product.name), note, before, direction: kept })];
      let credits = 0;
      let plan: ReadPlan | null = null;
      let by: MadeBy | null = null;
      let lost: Dropped[] = [];
      let help = "";
      let said = "";
      for (const attempt of [1, 2] as const) {
        const asked = this.runner.start({
          accountId: caller.accountId,
          workspaceId,
          action: PLAN_ACTION,
          role: TEAM_CHAT,
          turns: attempt === 1 ? turns : [...turns, ...(said ? [{ role: "assistant" as const, content: said }] : []), { role: "user", content: planRetryNote(lost, help) }],
          maxOutputTokens: ROLES[TEAM_CHAT].maxOutputTokens,
          cache: "1h",
        });
        // A plan that was read, with something lost, stands when it cannot be asked again (no credits left).
        const started = plan ? await asked.catch((error: unknown) => { if (error instanceof AppException) return null; throw error; }) : await asked;
        if (!started) break;
        const outcome = await started.run(signal, () => undefined);
        credits += outcome.credits;
        await this.campaigns.charged(campaignId, outcome.credits);
        // A stopped or failed call is not asked again: only an answer that could not be read whole is. The plan already read stands.
        if (outcome.status !== "complete") {
          by ??= madeBy(outcome);
          break;
        }
        const dropped: Dropped[] = [];
        const written = await this.putOn.named(workspaceId, firstJsonObject(outcome.text));
        const read = parsePlan(JSON.stringify(written.written ?? null), makers, products, randomUUID, undefined, (each) => dropped.push(each));
        // The second answer takes the first one's place only when it loses less.
        if (!plan || (read && dropped.length < lost.length)) {
          plan = read;
          by = madeBy(outcome);
          lost = dropped;
          help = written.help;
        }
        said = outcome.text;
        if (dropped.length > 0) this.logger.warn({ event: PlanEvent.partUnread, ...base, attempt, model: outcome.model, unread: droppedForLog(dropped) }, "Part of a plan could not be read");
        if ((plan && lost.length === 0) || signal.aborted) break;
      }
      if (!plan) {
        this.logger.warn({ event: PlanEvent.draftFailed, ...base, credits }, "Plan draft failed");
        throw failed();
      }
      const now = this.clock.now();
      const { lines } = plan;
      const data = { lines: lines as object[], direction: kept ?? plan.direction, directionEdited: kept !== null, credits, ...by, createdAt: now, createdById: userId };
      // Approved meanwhile by someone else: their tasks stand.
      const { count } = await this.prisma.campaignPlan.updateMany({ where: { campaignId, status: "draft" }, data });
      if (count === 0) {
        try {
          await this.prisma.campaignPlan.create({ data: { campaignId, workspaceId, ...data } });
        } catch {
          throw alreadyApproved();
        }
      }
      this.logger.info({ event: PlanEvent.drafted, ...base, tasks: lines.length, briefs: lines.filter((line) => line.brief).length, direction: data.direction !== "", credits }, "Plan drafted");
      return await this.read(workspaceId, campaignId);
    } finally {
      await this.redis.del(lock);
    }
  }

  /**
   * Changes what one line of a draft plan asks for, and with `brief` what was decided for it: the
   * part of the line's own role, read by the one reader. Refused with `validation_failed` for a
   * brief that is not the role's or holds nothing (`brief`), a storyboard that cannot be made
   * (its field), or a file that is not a picture of this workspace (`brief`, `exists`).
   */
  async editTask(caller: Membership, campaignId: string, taskId: string, what: string, brief?: unknown): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    if (brief === undefined || brief === null) return this.change(caller, campaignId, taskId, (lines) => withWhat(lines, taskId, what));
    const sent = brief as { video?: { scenes?: unknown } };
    const board = Array.isArray(sent.video?.scenes) ? storyboardProblem({ scenes: sent.video.scenes as Parameters<typeof storyboardProblem>[0]["scenes"] }, true) : null;
    if (board) throw invalid(`brief.video.${board.field}`, board.rule);
    return this.change(caller, campaignId, taskId, async (lines) => {
      const line = lines.find((each) => each.id === taskId)!;
      if (!briefPartOf(line.role)) throw invalid("brief", "role");
      const read = readBrief(line.role, brief, { files: null, plan: true });
      const named = read ? filesOfBrief(read) : [];
      if ((await this.files.picturesAmong(workspaceId, named)).size !== named.length) throw invalid("brief", "exists");
      // A brief emptied by the person is none: the role then works from the task's text alone. A video set on the Designer's pictures waits for them.
      return videoAfterPictures(withWhat(lines, taskId, what, read));
    });
  }

  /**
   * The person writes the campaign's direction themselves, on a draft plan. It is then theirs:
   * asking for the plan again keeps it. Cleared (an empty text), the next plan writes one anew.
   */
  async editDirection(caller: Membership, campaignId: string, direction: string): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    await this.campaigns.assertIn(workspaceId, campaignId);
    const plan = await this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: { status: true } });
    if (plan?.status === "approved") throw alreadyApproved();
    if (!plan) throw noDraft();
    const kept = directionOf(direction);
    const { count } = await this.prisma.campaignPlan.updateMany({ where: { campaignId, status: "draft" }, data: { direction: kept, directionEdited: kept !== "" } });
    if (count === 0) throw alreadyApproved();
    this.logger.info({ event: PlanEvent.edited, accountId: caller.accountId, workspaceId, campaignId, direction: kept !== "" }, "Plan direction edited");
    return this.read(workspaceId, campaignId);
  }

  /** Removes a line of a draft plan. Removing the last one removes the plan. */
  async removeTask(caller: Membership, campaignId: string, taskId: string): Promise<PlanDto> {
    return this.change(caller, campaignId, taskId, (lines) => withoutLine(lines, taskId));
  }

  /**
   * A plan given whole (plan 15): the tasks the Team chat proposed in a chat, read by the same
   * rules as a written plan (`parsePlan`), saved and approved at once, since the person confirmed
   * them there. No AI is asked. Refused with `plan_approved` when the campaign's plan already is,
   * `plan_page_unavailable` or `plan_video_unavailable` when a task is for a role that cannot
   * work here now (`assertAdoptable`), and `validation_failed` when the tasks are no plan at all.
   * `direction`: the campaign's, as proposed and as the person left it on the card.
   */
  async adopt(caller: Membership, userId: string, campaignId: string, tasks: unknown, photos: readonly string[] = [], direction = ""): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    await this.campaigns.assertIn(workspaceId, campaignId);
    if ((await this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: { status: true } }))?.status === "approved") throw alreadyApproved();
    const makers = await this.assertAdoptable(workspaceId, tasks);
    const { products } = await this.briefs.get(workspaceId);
    // A brief names only pictures of this workspace: the photos the campaign carries, and those its scenes and pictures name themselves (all the person's own from its chat, held to it when the card was made).
    const named = (Array.isArray(tasks) ? (tasks as Array<{ role?: unknown; brief?: unknown }>) : []).flatMap((task) => filesOfBrief(readBrief(String(task?.role), task?.brief, { files: null, plan: true })));
    const files = new Set([...photos, ...(await this.files.picturesAmong(workspaceId, [...new Set(named)]))]);
    const planned = parsePlan(JSON.stringify({ direction, tasks }), makers, products, randomUUID, files);
    const designers = new Set((planned?.lines ?? []).filter((line) => line.role === "designer").map((line) => line.id));
    // The product's photos go to whoever draws it: the Designer's pictures start from them. A video with a storyboard starts from what its scenes name; one with none and no Designer's pictures to wait for is made of the photos themselves.
    const given = (line: PlanLine): PlanLine =>
      line.role === VIDEO_MAKER && line.brief?.video
        ? { ...line, sourceFileIds: filesOfBrief(line.brief) }
        : photos.length === 0
          ? line
          : line.role === "designer"
            ? { ...line, sourceFileIds: [...photos] }
            : line.role === VIDEO_MAKER && !designers.has(line.waitsForId ?? "")
              ? { ...line, sourceFileIds: photos.slice(0, VIDEO_PICTURES_MAX) }
              : line;
    const lines = planned?.lines.map(given) ?? null;
    if (!planned || !lines) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The proposed tasks are not a plan this workspace can run", [{ field: "tasks", rule: "plan" }]);
    const now = this.clock.now();
    const data = { lines: lines as object[], direction: planned.direction, directionEdited: false, credits: 0, createdAt: now, createdById: userId };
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
      const lines = storedLines(plan.lines);
      const now = this.clock.now();
      // Tasks first without what they wait for, so the order of the rows does not matter.
      await tx.campaignTask.createMany({
        data: lines.map((line, position) => ({ id: line.id, planId: plan.id, campaignId, workspaceId, role: line.role, make: line.role === VIDEO_MAKER ? VIDEO_MAKE : null, format: line.brief?.video?.shape ?? null, ...(line.brief ? { brief: line.brief as unknown as Prisma.InputJsonObject } : {}), what: line.what, productIds: line.productIds, sourceFileIds: line.sourceFileIds ?? [], position, status: startingStatus(line), createdAt: now, updatedAt: now })),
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

  /**
   * The roles this workspace's plan may give work to now, once the tasks a chat proposed are held
   * to them: `plan_page_unavailable` for a landing page where the store has no address for one,
   * `plan_video_unavailable` for a video while videos are off. Asked before a campaign is started
   * from a chat, so a plan that cannot run starts nothing.
   */
  async assertAdoptable(workspaceId: string, tasks: unknown): Promise<RoleId[]> {
    const makers = await this.planMakers.of(workspaceId);
    const missing = unavailableIn(tasks, makers);
    if (missing) throw unavailable(missing);
    return makers;
  }

  private async change(caller: Membership, campaignId: string, taskId: string, next: (lines: PlanLine[]) => PlanLine[] | Promise<PlanLine[]>): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    await this.campaigns.assertIn(workspaceId, campaignId);
    const left = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "campaign_plans" WHERE "campaign_id" = ${campaignId}::uuid FOR UPDATE`;
      const plan = await tx.campaignPlan.findUnique({ where: { campaignId }, select: { id: true, status: true, lines: true } });
      if (plan?.status === "approved") throw alreadyApproved();
      const lines = storedLines(plan?.lines);
      if (!plan || !lines.some((line) => line.id === taskId)) throw noDraft();
      const changed = await next(lines);
      if (changed.length === 0) await tx.campaignPlan.delete({ where: { id: plan.id } });
      else await tx.campaignPlan.update({ where: { id: plan.id }, data: { lines: changed as object[] }, select: { id: true } });
      return changed.length;
    });
    this.logger.info({ event: PlanEvent.edited, accountId: caller.accountId, workspaceId, campaignId, tasks: left }, "Plan edited");
    return this.read(workspaceId, campaignId);
  }

  private async read(workspaceId: string, campaignId: string): Promise<PlanDto> {
    const [plan, { products }] = await Promise.all([this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: planSelect }), this.briefs.get(workspaceId)]);
    if (!plan) return { id: null, status: "none", direction: "", tasks: [], credits: 0, askedByName: null, approvedAt: null, approvedByName: null };
    const names = new Map(products.map((product) => [product.id, product.name]));
    const productsOf = (ids: readonly string[]) => ids.filter((id) => names.has(id)).map((id) => ({ id, name: names.get(id)! }));
    const tasks: PlanTaskDto[] =
      plan.status === "approved"
        ? plan.tasks.map((task) => ({ id: task.id, role: task.role as RoleId, what: task.what, products: productsOf(task.productIds), waitsForId: task.waitsForId, status: task.status, error: task.error as TaskError | null, credits: task.credits, brief: briefOf(task.role, task.brief), dropped: [] }))
        : storedLines(plan.lines).map((line) => ({ id: line.id, role: line.role, what: line.what, products: productsOf(line.productIds), waitsForId: line.waitsForId, status: null, error: null, credits: 0, brief: line.brief ?? null, dropped: line.dropped ?? [] }));
    return { id: plan.id, status: plan.status, direction: plan.direction, tasks, credits: plan.credits, askedByName: plan.createdBy?.name ?? null, approvedAt: plan.approvedAt, approvedByName: plan.approvedBy?.name ?? null };
  }
}
