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
import { CAMPAIGN_STYLE_DEFAULT, type CampaignStyle, styleOf } from "./campaign-styles";
import { ChatCampaigns } from "./chat-campaigns";
import { AiRunner, Campaigns, type Dropped, droppedForLog, type MadeBy, madeBy, MediaRunner } from "@/modules/core/ai/ai.module";
import { Briefs, firstJsonObject } from "@/modules/core/brief/brief.module";
import type { PlanDto, PlanTaskDto } from "./plan.dto";
import type { Prisma } from "@/generated/prisma/client";
import { Files } from "@/modules/core/files/files.module";
import { PlanMakers } from "./plan-makers";
import { PutOn } from "./put-on";
import { changedPlan, directionOf, parsePlan, standingPlanNote, PLAN_ACTION, type PlanLine, planRequest, planRetryNote, planSystemTurn, type ReadPlan, startingStatus, storedLines, unavailableIn, VIDEO_MAKER, videoAfterPictures, withoutLine, withWhat } from "./plan-rules";
import { severalProducts } from "./picture-products";
import { CHANGEABLE } from "./posts";
import { TEAM_CHAT, type RoleId, ROLES } from "./roles";
import { briefPartOf, filesOfBrief, readBrief, storyboardProblem, type TaskBrief } from "./task-brief-rules";
import type { TaskError } from "./task-rules";
import { Tasks } from "./tasks";
import { PlanEvent } from "./team.events";
import { VIDEO_MAKE, VIDEO_PICTURES_MAX } from "./video-rules";
import { soundMade } from "./video-sound-rules";

/** The most of a campaign's posts the Team chat is told, and the most of a chat's campaigns: its own, and the latest started from it. */
const STANDING_POSTS = 40;
const STANDING_CAMPAIGNS = 3;
const CAIRO = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", dateStyle: "full", timeStyle: "short" });
/** A moment as the Team chat says it to the person: on Cairo's clock. */
const cairoTime = (at: Date): string => `${CAIRO.format(at)} (Cairo)`;
const CAIRO_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" });
/** How far a day is, said for it: a model counts days wrong (seen 2026-12-26: two days ahead called tomorrow). */
function daysAway(at: Date, now: Date): string {
  const days = Math.round((Date.parse(CAIRO_DAY.format(at)) - Date.parse(CAIRO_DAY.format(now))) / 86_400_000);
  return days === 0 ? "today" : days === 1 ? "tomorrow" : days < 0 ? "already past" : `in ${String(days)} days`;
}

/** One request for a plan at a time per campaign; released when it ends, and by itself if the process dies. */
const LOCK_MS = 3 * 60_000;

const running = () => new AppException(ErrorCode.plan_running, HttpStatus.CONFLICT, "A plan is already being written for this campaign");
const alreadyApproved = () => new AppException(ErrorCode.plan_approved, HttpStatus.CONFLICT, "The plan is approved: its tasks exist");
const changedSince = () => new AppException(ErrorCode.plan_changed, HttpStatus.CONFLICT, "The campaign no longer has a task the change names");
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
  style: true,
  credits: true,
  approvedAt: true,
  createdBy: { select: { name: true } },
  approvedBy: { select: { name: true } },
  // One that a change took the place of is no part of the plan any more: the task that replaced it is.
  tasks: { where: { replacedById: null }, orderBy: { position: "asc" }, select: { id: true, role: true, what: true, productIds: true, waitsForId: true, status: true, error: true, credits: true, brief: true } },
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
    private readonly chatCampaigns: ChatCampaigns,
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
      const draft = await this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: { lines: true, direction: true, style: true, directionEdited: true } });
      // The person's own direction stands: the plan is written to it.
      const kept = draft?.directionEdited && draft.direction !== "" ? draft.direction : null;
      const before = draft && note ? JSON.stringify({ direction: draft.direction, ...(draft.style ? { style: draft.style } : {}), tasks: storedLines(draft.lines).map(({ role, what, brief }) => ({ role, what, ...(brief ? { brief } : {}) })) }) : null;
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
      const data = { lines: lines as object[], direction: kept ?? plan.direction, style: (kept === null ? null : styleOf(draft?.style)) ?? plan.style ?? CAMPAIGN_STYLE_DEFAULT, directionEdited: kept !== null, credits, ...by, createdAt: now, createdById: userId };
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
      const part = briefPartOf(line.role);
      // Another role's part is refused, never read as this one's being cleared.
      const parts = Object.entries(brief).filter(([, value]) => value !== undefined);
      if (!part || (parts.length > 0 && !parts.some(([key]) => key === part))) throw invalid("brief", "role");
      const read = readBrief(line.role, brief, { files: null, plan: true });
      const named = read ? filesOfBrief(read) : [];
      if ((await this.files.picturesAmong(workspaceId, named)).size !== named.length) throw invalid("brief", "exists");
      // A brief emptied by the person is none: the role then works from the task's text alone. A video set on the Designer's pictures waits for them.
      return videoAfterPictures(withWhat(lines, taskId, what, read));
    });
  }

  /**
   * The person writes the campaign's direction themselves, on a draft plan. It is then theirs:
   * asking for the plan again keeps it, and the look with it. Cleared (an empty text), the next
   * plan writes one anew. `style`: the campaign's look; left out, it stays as it is.
   */
  async editDirection(caller: Membership, campaignId: string, direction: string, style?: CampaignStyle): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    await this.campaigns.assertIn(workspaceId, campaignId);
    const plan = await this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: { status: true } });
    if (plan?.status === "approved") throw alreadyApproved();
    if (!plan) throw noDraft();
    const kept = directionOf(direction);
    const { count } = await this.prisma.campaignPlan.updateMany({ where: { campaignId, status: "draft" }, data: { direction: kept, directionEdited: kept !== "", ...(style ? { style } : {}) } });
    if (count === 0) throw alreadyApproved();
    this.logger.info({ event: PlanEvent.edited, accountId: caller.accountId, workspaceId, campaignId, direction: kept !== "", ...(style ? { style } : {}) }, "Plan direction edited");
    return this.read(workspaceId, campaignId);
  }

  /** Removes a line of a draft plan. Removing the last one removes the plan. */
  async removeTask(caller: Membership, campaignId: string, taskId: string): Promise<PlanDto> {
    return this.change(caller, campaignId, taskId, (lines) => withoutLine(lines, taskId));
  }

  /**
   * A plan given whole (plan 15): the tasks the Team chat proposed in a chat, read by the same
   * rules as a written plan (`parsePlan`), saved and approved at once, since the person confirmed
   * them there. No AI is asked. A campaign whose plan is approved is changed (`reapprove`), refused
   * with `plan_changed` when a task it changes is no longer there;
   * `plan_page_unavailable` or `plan_video_unavailable` when a task is for a role that cannot
   * work here now (`assertAdoptable`), and `validation_failed` when the tasks are no plan at all.
   * `direction`: the campaign's, as proposed and as the person left it on the card. `style`: its
   * look, the same way; none is the default for a new plan, and leaves an approved one's as it is.
   */
  async adopt(caller: Membership, userId: string, campaignId: string, tasks: unknown, photos: readonly string[] = [], direction = "", style: CampaignStyle | null = null): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    await this.campaigns.assertIn(workspaceId, campaignId);
    const approved = (await this.prisma.campaignPlan.findUnique({ where: { campaignId }, select: { status: true } }))?.status === "approved";
    const proposed = await this.linesOf(workspaceId, await this.assertAdoptable(workspaceId, tasks), tasks, photos, direction);
    if (!proposed) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The proposed tasks are not a plan this workspace can run", [{ field: "tasks", rule: "plan" }]);
    const { lines } = proposed;
    if (approved) return this.reapprove(caller, userId, campaignId, lines, proposed.changes, proposed.direction, style);
    const now = this.clock.now();
    const data = { lines: lines as object[], direction: proposed.direction, style: style ?? CAMPAIGN_STYLE_DEFAULT, directionEdited: false, credits: 0, createdAt: now, createdById: userId };
    const { count } = await this.prisma.campaignPlan.updateMany({ where: { campaignId, status: "draft" }, data });
    if (count === 0) await this.prisma.campaignPlan.create({ data: { campaignId, workspaceId, ...data } });
    this.logger.info({ event: PlanEvent.drafted, accountId: caller.accountId, workspaceId, campaignId, tasks: lines.length, credits: 0, from: "chat" }, "Plan given from a chat");
    return this.approve(caller, userId, campaignId);
  }

  /**
   * The tasks of a campaign that these proposed ones would take the place of, by id: the ones
   * `adopt` ends, by the same reading. None when they are no plan, or name a task it has no more.
   */
  async wouldReplace(workspaceId: string, campaignId: string, tasks: unknown, photos: readonly string[]): Promise<string[]> {
    const proposed = await this.linesOf(workspaceId, await this.planMakers.of(workspaceId), tasks, photos, "");
    if (!proposed) return [];
    const standing = await this.prisma.campaignTask.findMany({ where: { campaignId, workspaceId, status: { not: "cancelled" } }, orderBy: { position: "asc" }, select: { id: true, role: true, waitsForId: true } });
    return [...(changedPlan(proposed.lines, proposed.changes, standing)?.ended.keys() ?? [])];
  }

  /** The tasks a chat proposed as a plan's lines, read by the rules of a written plan (`parsePlan`) and given the photos they start from; and, by line, the task each one says it changes. Null: they are no plan these roles can run. */
  private async linesOf(workspaceId: string, makers: readonly RoleId[], tasks: unknown, photos: readonly string[], direction: string): Promise<{ lines: PlanLine[]; direction: string; changes: Map<string, string> } | null> {
    const { products } = await this.briefs.get(workspaceId);
    // A brief names only pictures of this workspace: the photos the campaign carries, and those its scenes and pictures name themselves (all the person's own from its chat, held to it when the card was made).
    const named = (Array.isArray(tasks) ? (tasks as Array<{ role?: unknown; brief?: unknown }>) : []).flatMap((task) => filesOfBrief(readBrief(String(task?.role), task?.brief, { files: null, plan: true })));
    const files = new Set([...photos, ...(await this.files.picturesAmong(workspaceId, [...new Set(named)]))]);
    // Each task's id is known by its place, so what it changes is still known once the lines are put in order.
    const ids = (Array.isArray(tasks) ? tasks : []).map(() => randomUUID() as string);
    const left = [...ids];
    const planned = parsePlan(JSON.stringify({ direction, tasks }), makers, products, () => left.shift() ?? randomUUID(), files);
    if (!planned) return null;
    const designers = new Set(planned.lines.filter((line) => line.role === "designer").map((line) => line.id));
    // Of several products, a photo no picture ties to one could be shown as another: the Designer is given only those that are tied.
    const several = severalProducts(planned.lines.map((line, index) => ({ products: (tasks as Array<{ products?: string[] | null }>)[index]?.products, brief: line.brief })));
    // The product's photos go to whoever draws it: the Designer's pictures start from them, by what was decided for each when something was. A video with a storyboard starts from what its scenes name; one with none and no Designer's pictures to wait for is made of the photos themselves.
    const given = (line: PlanLine): PlanLine =>
      line.role === VIDEO_MAKER && line.brief?.video
        ? { ...line, sourceFileIds: filesOfBrief(line.brief) }
        : line.role === "designer" && line.brief?.pictures
          ? { ...line, sourceFileIds: filesOfBrief(line.brief) }
          : photos.length === 0 || (line.role === "designer" && several)
          ? line
          : line.role === "designer"
            ? { ...line, sourceFileIds: [...photos] }
            : line.role === VIDEO_MAKER && !designers.has(line.waitsForId ?? "")
              ? { ...line, sourceFileIds: photos.slice(0, VIDEO_PICTURES_MAX) }
              : line;
    return { lines: planned.lines.map(given), direction: planned.direction, changes: new Map((tasks as Array<{ changes?: string | null }>).flatMap((task, index) => (task.changes ? [[ids[index]!, task.changes] as const] : []))) };
  }

  /**
   * Changes an approved plan and approves it again (decided 2026-12-26, the owner): the new lines
   * become tasks, the ones they take the place of end, each outdated and naming the one that
   * replaced it (`replacedById`), with their posts that have not gone
   * out, and what waited for one waits for the new one (changedPlan). The posts of the new tasks
   * are stored once all of the campaign is approved again (Posts.storeForCampaign).
   */
  private async reapprove(caller: Membership, userId: string, campaignId: string, lines: PlanLine[], changes: ReadonlyMap<string, string>, direction: string, style: CampaignStyle | null): Promise<PlanDto> {
    const workspaceId = caller.workspaceId!;
    const counts = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "campaign_plans" WHERE "campaign_id" = ${campaignId}::uuid FOR UPDATE`;
      const plan = await tx.campaignPlan.findUniqueOrThrow({ where: { campaignId }, select: { id: true } });
      const tasks = await tx.campaignTask.findMany({ where: { campaignId, workspaceId }, orderBy: { position: "asc" }, select: { id: true, role: true, waitsForId: true, position: true, status: true } });
      const next = changedPlan(lines, changes, tasks.filter((task) => task.status !== "cancelled"));
      if (!next) throw changedSince();
      const now = this.clock.now();
      const ended = [...next.ended.keys()];
      const off = await tx.post.deleteMany({ where: { workspaceId, campaignId, taskId: { in: ended }, publishState: { in: [...CHANGEABLE] } } });
      await this.createTasks(tx, { planId: plan.id, campaignId, workspaceId }, next.lines, (tasks.at(-1)?.position ?? -1) + 1, now);
      for (const [before, line] of next.ended) {
        await tx.campaignTask.update({ where: { id: before }, data: { status: "cancelled", replacedById: line, error: null, changeNote: null, changePicture: null, updatedAt: now }, select: { id: true } });
        await tx.campaignTask.updateMany({ where: { campaignId, waitsForId: before, id: { not: line }, status: { not: "cancelled" } }, data: { waitsForId: line } });
      }
      await tx.campaignPlan.update({ where: { id: plan.id }, data: { approvedAt: now, approvedById: userId, postsStoredAt: null, ...(direction ? { direction } : {}), ...(style ? { style } : {}) }, select: { id: true } });
      return { ended: ended.length, posts: off.count };
    });
    this.logger.info({ event: PlanEvent.changed, accountId: caller.accountId, workspaceId, campaignId, userId, tasks: lines.length, ...counts }, "Approved plan changed and approved again");
    await this.tasks.wake(workspaceId);
    return this.read(workspaceId, campaignId);
  }

  /** The tasks of a plan's lines, from `first` on in its order. First without what they wait for, so the order of the rows does not matter. */
  private async createTasks(tx: Prisma.TransactionClient, of: { planId: string; campaignId: string; workspaceId: string }, lines: readonly PlanLine[], first: number, now: Date): Promise<void> {
    await tx.campaignTask.createMany({
      data: lines.map((line, index) => ({ id: line.id, ...of, role: line.role, make: line.role === VIDEO_MAKER ? VIDEO_MAKE : null, format: line.brief?.video?.shape ?? null, ...(line.brief ? { brief: line.brief as unknown as Prisma.InputJsonObject } : {}), what: line.what, productIds: line.productIds, // A photo the person put on a picture on the plan page starts it too.
        sourceFileIds: line.sourceFileIds ?? (line.role === "designer" ? filesOfBrief(line.brief) : []), position: first + index, status: startingStatus(line), createdAt: now, updatedAt: now })),
    });
    for (const line of lines.filter((each) => each.waitsForId)) await tx.campaignTask.update({ where: { id: line.id }, data: { waitsForId: line.waitsForId }, select: { id: true } });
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
      await this.createTasks(tx, { planId: plan.id, campaignId, workspaceId }, lines, 0, now);
      await tx.campaignPlan.update({ where: { id: plan.id }, data: { status: "approved", lines: [], approvedAt: now, approvedById: userId }, select: { id: true } });
      return lines.length;
    });
    if (approved > 0) {
      this.logger.info({ event: PlanEvent.approved, accountId: caller.accountId, workspaceId, campaignId, userId, tasks: approved }, "Plan approved");
      await this.tasks.wake(workspaceId);
    }
    return this.read(workspaceId, campaignId);
  }

  /** What the Team chat is told of a chat's campaigns whose plans are approved (its own, and those started from it): their tasks by id and their posts, so it changes them and never plans them twice. "" when it has none. */
  async standing(workspaceId: string, conversationId: string): Promise<string> {
    const approved = (await this.chatCampaigns.of(workspaceId, conversationId)).filter((campaign) => campaign.plan === "approved");
    const told = approved.length > STANDING_CAMPAIGNS ? [approved[0]!, ...approved.slice(1 - STANDING_CAMPAIGNS)] : approved;
    const plans = await this.prisma.campaignPlan.findMany({
      where: { workspaceId, status: "approved", campaignId: { in: told.map((campaign) => campaign.id) } },
      select: {
        campaignId: true,
        style: true,
        tasks: { where: { status: { not: "cancelled" } }, orderBy: { position: "asc" }, select: { id: true, role: true, waitsForId: true, what: true, status: true } },
        campaign: { select: { posts: { orderBy: { scheduledAt: "asc" }, take: STANDING_POSTS, select: { taskId: true, channel: true, scheduledAt: true, fileId: true, videoFileId: true, publishState: true } } } },
      },
    });
    return standingPlanNote(told.flatMap(({ id, title }) => {
      const plan = plans.find((each) => each.campaignId === id);
      return plan ? [{ title, style: styleOf(plan.style), tasks: plan.tasks, posts: plan.campaign.posts.map((post) => ({ taskId: post.taskId, channel: post.channel, at: `${cairoTime(post.scheduledAt)}, ${daysAway(post.scheduledAt, this.clock.now())}`, picture: post.fileId !== null, video: post.videoFileId !== null, state: post.publishState })) }] : [];
    }));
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
    if (!plan) return { id: null, status: "none", direction: "", style: null, tasks: [], credits: 0, askedByName: null, approvedAt: null, approvedByName: null };
    const names = new Map(products.map((product) => [product.id, product.name]));
    const productsOf = (ids: readonly string[]) => ids.filter((id) => names.has(id)).map((id) => ({ id, name: names.get(id)! }));
    const tasks: PlanTaskDto[] =
      plan.status === "approved"
        ? plan.tasks.map((task) => ({ id: task.id, role: task.role as RoleId, what: task.what, products: productsOf(task.productIds), waitsForId: task.waitsForId, status: task.status, error: task.error as TaskError | null, credits: task.credits, brief: briefOf(task.role, task.brief), dropped: [] }))
        : storedLines(plan.lines).map((line) => ({ id: line.id, role: line.role, what: line.what, products: productsOf(line.productIds), waitsForId: line.waitsForId, status: null, error: null, credits: 0, brief: line.brief ?? null, dropped: line.dropped ?? [] }));
    return { id: plan.id, status: plan.status, direction: plan.direction, style: styleOf(plan.style), tasks, credits: plan.credits, askedByName: plan.createdBy?.name ?? null, approvedAt: plan.approvedAt, approvedByName: plan.approvedBy?.name ?? null };
  }
}
