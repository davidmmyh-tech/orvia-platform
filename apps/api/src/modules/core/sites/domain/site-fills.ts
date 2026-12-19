import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import { type FillTarget, fillTargets, type PictureSlot, pictureSlots, readFill, valueAt } from "@orvistra/templates";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { currentRequestId } from "@/common/responses/request-id.middleware";
import { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { AiRunner, type MediaOutcome, MediaRunner } from "@/modules/core/ai/ai.module";
import { pictureForPost, ROLES, splitPictures } from "@/modules/core/team/team.module";
import { briefIncomplete, Briefs, firstJsonObject } from "@/modules/core/brief/brief.module";
import { ErrorCode } from "@/common/errors/error-codes";
import { fillRunning, noSuchProposal, nothingToFill, proposalOpen, siteOutOfDate, storeNotSetUp } from "./errors";
import type { StoreSiteEditorDto } from "./site-editor.dto";
import type { SiteFillDto, StartSiteFillDto } from "./site-fill.dto";
import {
  FILL_RUNNING,
  FILL_SITE_QUEUE,
  FILL_STUCK_MINUTES,
  type FillError,
  fillErrorOf,
  fillMaxTokens,
  fillRequest,
  type FillSiteJob,
  type FillStatus,
  fillSystemTurn,
  isLost,
  PICTURE_SQUARE,
  type PictureError,
  pictureErrorOf,
  pictureSize,
  proposalStateOf,
  picturesRequest,
  picturesSystemTurn,
  SITE_ARTIST,
  SITE_FILL_ACTION,
  SITE_PICTURE_ACTION,
  SITE_PICTURES_ACTION,
  SITE_WRITER,
} from "./site-fill-rules";
import { templateOf } from "./site-rules";
import { SitesEvent } from "./sites.events";
import { StoreSites } from "./store-sites";

const fillSelect = { id: true, status: true, groupKey: true, error: true, filled: true, picturesAsked: true, pictures: true, pictureError: true, credits: true, proposal: true, changes: true, createdAt: true, finishedAt: true } as const;
type FillRow = Prisma.StoreSiteFillGetPayload<{ select: typeof fillSelect }>;

const toDto = (row: FillRow): SiteFillDto => ({
  id: row.id,
  status: row.status as FillStatus,
  group: row.groupKey,
  error: row.error === null ? null : fillErrorOf(row.error),
  filled: row.filled,
  picturesAsked: row.picturesAsked,
  pictures: row.pictures,
  pictureError: row.pictureError === null ? null : pictureErrorOf(row.pictureError),
  credits: row.credits,
  proposal: proposalStateOf(row.proposal),
  proposed: row.proposal === "open" && row.changes !== null && typeof row.changes === "object" && !Array.isArray(row.changes) ? (row.changes as Record<string, unknown>) : null,
  createdAt: row.createdAt.toISOString(),
  finishedAt: row.finishedAt?.toISOString() ?? null,
});

/** What both parts of a run work from. */
interface FillWork {
  fillId: string;
  template: ReturnType<typeof templateOf>;
  site: Omit<StoreSiteEditorDto, "canEdit">;
  brief: string;
  note: string | null;
  group: string | null;
  accountId: string;
  workspaceId: string;
  userId: string | null;
  /** The store is public: what is made is not saved, it is proposed. */
  proposes: boolean;
}
type Changes = Record<string, unknown>;
const NO_TEXTS = { changes: {} as Changes, credits: 0, error: null } as const;
const NO_PICTURES = { changes: {} as Changes, credits: 0, error: null } as const;

/**
 * The fill action (docs/features/sites/fill.md): the person asks, and two roles of the team
 * draft the store's site from its brief, for the whole site or for one group with a note. The
 * Web designer writes the texts and chooses which sections show and how they are laid out; the
 * Designer makes the pictures, when asked for. The asking is quick and the work is the worker's.
 * Each answer is read by rules that trust none of it. On a draft store what was made is saved
 * the way the editor saves; on a public store nothing is written: it is kept on the run as a
 * proposal, applied only when the person approves it. The note and what is written are never
 * logged.
 */
@Injectable()
export class SiteFills {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly sites: StoreSites,
    private readonly briefs: Briefs,
    private readonly runner: AiRunner,
    private readonly media: MediaRunner,
    private readonly counters: DailyCounters,
    @InjectQueue(FILL_SITE_QUEUE) private readonly queue: Queue<FillSiteJob>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SiteFills.name);
  }

  /** The store's last run, so the editor knows whether one is running and how the last one ended. */
  async latest(workspaceId: string): Promise<SiteFillDto | null> {
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { id: true } });
    if (!store) return null;
    await this.endLost(store.id);
    const row = await this.prisma.storeSiteFill.findFirst({ where: { storeId: store.id }, orderBy: { createdAt: "desc" }, select: fillSelect });
    return row ? toDto(row) : null;
  }

  /**
   * Asks for a run. Refused before anything is queued when it could not write anything: no
   * address, a proposal still waiting for its answer, another template than the editor shows, a
   * group with nothing to write, a brief that is not complete, or a run already going. What only the model's side can refuse (credits, the plan, the AI
   * switch) ends the run as failed with its reason.
   */
  async start(workspaceId: string, userId: string, input: StartSiteFillDto): Promise<SiteFillDto> {
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { id: true, slug: true, templateKey: true } });
    if (!store?.slug) throw storeNotSetUp();
    // One proposal at a time: the person answers it before asking for another.
    if ((await this.prisma.storeSiteFill.count({ where: { storeId: store.id, proposal: "open" } })) > 0) throw proposalOpen();
    const template = templateOf(store.templateKey);
    if (input.template !== template.key || input.version !== template.version) throw siteOutOfDate();
    const withPictures = input.pictures === true;
    if (fillTargets(template, input.group).length === 0 && !(withPictures && pictureSlots(template, input.group).length > 0)) throw nothingToFill();
    if (!(await this.briefs.ready(workspaceId))) throw briefIncomplete();

    await this.endLost(store.id);
    const note = input.note?.trim() || null;
    let row: FillRow;
    try {
      row = await this.prisma.storeSiteFill.create({
        data: { storeId: store.id, templateKey: template.key, version: template.version, groupKey: input.group ?? null, note, withPictures, status: "queued", requestedById: userId, createdAt: this.clock.now() },
        select: fillSelect,
      });
    } catch (error) {
      // The index that allows one running run per store.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw fillRunning();
      throw error;
    }
    try {
      await this.queue.add("fill", { fillId: row.id, requestId: currentRequestId() }, { attempts: 1, removeOnComplete: true, removeOnFail: 50 });
    } catch (error) {
      await this.end(row.id, "failed", { error: "failed" });
      throw error;
    }
    this.logger.info({ event: SitesEvent.fillAsked, workspaceId, storeId: store.id, fillId: row.id, actorId: userId, group: input.group ?? null, hasNote: note !== null, withPictures }, "Site fill asked for");
    return toDto(row);
  }

  /**
   * The worker's part: one run. The Web designer drafts and the Designer makes the pictures at the
   * same time, neither waiting for the other. On a draft store each saves what it made the way
   * the editor saves; on a store that is public when the run starts, what both made is kept as
   * the run's proposal and the store is not touched. Never throws: a run records how it ended.
   */
  async run(fillId: string): Promise<void> {
    const now = this.clock.now();
    const claimed = await this.prisma.storeSiteFill.updateMany({ where: { id: fillId, status: "queued" }, data: { status: "working", startedAt: now } });
    if (claimed.count === 0) return;
    const fill = await this.prisma.storeSiteFill.findUniqueOrThrow({
      where: { id: fillId },
      select: { templateKey: true, version: true, groupKey: true, note: true, withPictures: true, requestedById: true, store: { select: { id: true, workspaceId: true, templateKey: true, publishedAt: true, workspace: { select: { accountId: true } } } } },
    });
    const { store } = fill;
    const base = { workspaceId: store.workspaceId, storeId: store.id, fillId, group: fill.groupKey };
    const failed = async (code: FillError, err?: unknown) => {
      await this.end(fillId, "failed", { error: code });
      await this.counters.add("site_fills_failed");
      this.logger.warn({ event: SitesEvent.fillFailed, ...base, errorCode: code, credits: 0, ...(err === undefined ? {} : { err }) }, "Site fill failed");
    };
    try {
      const template = templateOf(store.templateKey);
      if (template.key !== fill.templateKey || template.version !== fill.version) return await failed("site_out_of_date");
      const group = fill.groupKey ?? undefined;
      const [site, brief] = await Promise.all([this.sites.forEditor(store.workspaceId), this.briefs.compiled(store.workspaceId)]);
      const targets = fillTargets(template, group);
      const has = (path: string): boolean => Boolean(valueAt(site.settings, path));
      // The whole site: a picture only where there is none, so a merchant's own photo is never replaced. One group: its pictures again.
      const slots = fill.withPictures ? pictureSlots(template, group).filter((slot) => group !== undefined || !has(slot.path)) : [];
      const pictures = pictureSlots(template, group).map((slot) => ({ path: slot.path, state: slots.includes(slot) ? ("coming" as const) : has(slot.path) ? ("there" as const) : ("none" as const) }));
      const job: FillWork = { fillId, template, site, brief, note: fill.note, group: fill.groupKey, accountId: store.workspace.accountId, workspaceId: store.workspaceId, userId: fill.requestedById, proposes: store.publishedAt !== null };

      const [wrote, drew] = await Promise.all([targets.length > 0 ? this.write(job, targets, pictures) : NO_TEXTS, slots.length > 0 ? this.draw(job, slots) : NO_PICTURES]);
      const credits = wrote.credits + drew.credits;
      const filled = Object.keys(wrote.changes).length;
      const drawn = Object.keys(drew.changes).length;
      const pictureError = drawn < slots.length ? (drew.error ?? "failed") : null;
      const made = { filled, pictures: drawn, picturesAsked: slots.length, pictureError, credits };
      if (filled + drawn === 0) {
        const code = wrote.error ?? (drew.error ? fillErrorOf(drew.error) : "nothing_usable");
        await this.end(fillId, "failed", { ...made, error: code });
        await this.counters.add("site_fills_failed");
        this.logger.warn({ event: SitesEvent.fillFailed, ...base, errorCode: code, pictureError, credits }, "Site fill failed");
        return;
      }
      // Done with pictures alone still says why the Web designer wrote nothing.
      await this.end(fillId, "done", { ...made, error: wrote.error, ...(job.proposes ? { proposal: "open", changes: { ...wrote.changes, ...drew.changes } as Prisma.InputJsonObject } : {}) });
      await this.counters.add("site_fills_used");
      this.logger.info({ event: SitesEvent.fillDone, ...base, filled, pictures: drawn, picturesAsked: slots.length, errorCode: wrote.error, pictureError, credits, proposal: job.proposes }, "Site fill done");
    } catch (error) {
      await failed(fillErrorOf(error instanceof AppException ? error.errorCode : null), error instanceof AppException ? undefined : error);
    }
  }

  /**
   * The Web designer's part: one call for the texts and its choices of sections and layout, read
   * by the template's rules and saved. Never throws.
   */
  private async write(job: FillWork, targets: FillTarget[], pictures: Array<{ path: string; state: "there" | "coming" | "none" }>): Promise<{ changes: Changes; credits: number; error: FillError | null }> {
    let credits = 0;
    try {
      const { languages } = job.site.facts;
      // One group again: what it says now goes with the asking.
      const written = job.group === null ? null : Object.fromEntries(targets.map((target) => [target.path, valueAt(job.site.settings, target.path)]));
      // Refused before anything is sent: `ai_unavailable`, `plan_required`, `credits_exhausted`, `workspace_locked`.
      const started = await this.runner.start({
        accountId: job.accountId,
        workspaceId: job.workspaceId,
        action: SITE_FILL_ACTION,
        role: SITE_WRITER,
        turns: [fillSystemTurn(job.brief), fillRequest({ targets, languages, note: job.note, now: written, pictures })],
        maxOutputTokens: Math.min(ROLES[SITE_WRITER].maxOutputTokens, fillMaxTokens(targets, languages)),
        cache: "5m",
      });
      const outcome = await started.run(new AbortController().signal, () => undefined);
      credits = outcome.credits;
      if (outcome.status !== "complete") return { changes: {}, credits, error: "failed" };
      const changes = readFill(job.template, targets, firstJsonObject(outcome.text), job.site.settings, languages);
      if (Object.keys(changes).length === 0) return { changes: {}, credits, error: "nothing_usable" };
      if (!job.proposes) await this.sites.save(job.workspaceId, { template: job.template.key, version: job.template.version, changes }, job.userId);
      return { changes, credits, error: null };
    } catch (error) {
      if (!(error instanceof AppException)) this.logger.warn({ event: SitesEvent.fillFailed, fillId: job.fillId, part: "texts", err: error }, "Site fill: the draft failed");
      return { changes: {}, credits, error: fillErrorOf(error instanceof AppException ? error.errorCode : null) };
    }
  }

  /**
   * The Designer's part: it writes what each place's picture shows (one call), each picture is
   * drawn (at the same time) and kept in the workspace's files, and the ones made are put in
   * their places. A picture that was not made leaves its place as it was. Never throws.
   */
  private async draw(job: FillWork, slots: PictureSlot[]): Promise<{ changes: Changes; credits: number; error: PictureError | null }> {
    let credits = 0;
    try {
      const started = await this.runner.start({
        accountId: job.accountId,
        workspaceId: job.workspaceId,
        action: SITE_PICTURES_ACTION,
        role: SITE_ARTIST,
        turns: [picturesSystemTurn(job.brief), picturesRequest({ slots, note: job.note })],
        maxOutputTokens: ROLES[SITE_ARTIST].maxOutputTokens,
        cache: "5m",
      });
      const outcome = await started.run(new AbortController().signal, () => undefined);
      credits = outcome.credits;
      if (outcome.status !== "complete" || outcome.text.trim() === "") return { changes: {}, credits, error: "failed" };
      const described = splitPictures(outcome.text);

      const drawn = await Promise.all(
        slots.map(async (slot, index): Promise<{ path: string; fileId: string | null; credits: number; error: PictureError | null }> => {
          const picture = pictureForPost(described, index + 1);
          if (!picture) return { path: slot.path, fileId: null, credits: 0, error: "nothing_usable" };
          try {
            const made = await this.picture(job, picture.prompt, pictureSize(slot.ratio));
            return { path: slot.path, fileId: made.file?.id ?? null, credits: made.credits, error: made.file ? null : pictureErrorOf(made.errorCode) };
          } catch (error) {
            if (!(error instanceof AppException)) this.logger.warn({ event: SitesEvent.fillFailed, fillId: job.fillId, part: "picture", err: error }, "Site fill: a picture failed");
            return { path: slot.path, fileId: null, credits: 0, error: pictureErrorOf(error instanceof AppException ? error.errorCode : null) };
          }
        }),
      );
      credits += drawn.reduce((sum, picture) => sum + picture.credits, 0);
      const error = drawn.find((picture) => picture.error !== null)?.error ?? null;
      const changes: Changes = Object.fromEntries(drawn.flatMap((picture) => (picture.fileId ? [[picture.path, picture.fileId]] : [])));
      if (!job.proposes && Object.keys(changes).length > 0) await this.sites.save(job.workspaceId, { template: job.template.key, version: job.template.version, changes }, job.userId);
      return { changes, credits, error };
    } catch (error) {
      if (!(error instanceof AppException)) this.logger.warn({ event: SitesEvent.fillFailed, fillId: job.fillId, part: "pictures", err: error }, "Site fill: the pictures failed");
      return { changes: {}, credits, error: pictureErrorOf(error instanceof AppException ? error.errorCode : null) };
    }
  }

  /** One picture in its place's shape; an image model that does not take that shape draws it square. */
  private async picture(job: FillWork, prompt: string, size: { width: number; height: number }): Promise<MediaOutcome> {
    const ask = (shape: { width: number; height: number }) =>
      this.media.start({ kind: "image", accountId: job.accountId, workspaceId: job.workspaceId, userId: job.userId, action: SITE_PICTURE_ACTION, role: SITE_ARTIST, prompt, ...shape, format: "png" });
    try {
      return await (await ask(size)).run();
    } catch (error) {
      if (size.width === size.height || !(error instanceof AppException) || error.errorCode !== "validation_failed") throw error;
      return (await ask(PICTURE_SQUARE)).run();
    }
  }

  /**
   * Applies an open proposal: everything in it, over whatever the settings say now (owner,
   * 2026-12-19: the proposal wins over a later edit by hand). A change the site no longer takes
   * (its picture was deleted since) is left out and the rest is applied. The proposal is taken
   * first, so two people approving apply it once; if nothing could be saved it is open again.
   */
  async approve(workspaceId: string, userId: string, fillId: string): Promise<SiteFillDto> {
    const fill = await this.prisma.storeSiteFill.findFirst({ where: { id: fillId, proposal: "open", store: { workspaceId } }, select: { templateKey: true, version: true, changes: true, storeId: true } });
    if (!fill) throw noSuchProposal();
    const taken = await this.prisma.storeSiteFill.updateMany({ where: { id: fillId, proposal: "open" }, data: { proposal: "applied", decidedAt: this.clock.now() } });
    if (taken.count === 0) throw noSuchProposal();
    let changes = { ...(fill.changes as Changes) };
    try {
      const save = () => this.sites.save(workspaceId, { template: fill.templateKey, version: fill.version, changes }, userId);
      try {
        if (Object.keys(changes).length > 0) await save();
      } catch (error) {
        if (!(error instanceof AppException) || error.errorCode !== ErrorCode.validation_failed) throw error;
        const refused = new Set((error.details ?? []).map((detail) => detail.field));
        changes = Object.fromEntries(Object.entries(changes).filter(([path]) => !refused.has(path)));
        if (Object.keys(changes).length > 0) await save();
      }
    } catch (error) {
      await this.prisma.storeSiteFill.updateMany({ where: { id: fillId, proposal: "applied" }, data: { proposal: "open", decidedAt: null } });
      throw error;
    }
    const row = await this.prisma.storeSiteFill.update({ where: { id: fillId }, data: { changes: Prisma.DbNull }, select: fillSelect });
    this.logger.info({ event: SitesEvent.proposalApproved, workspaceId, storeId: fill.storeId, fillId, actorId: userId, settings: Object.keys(changes) }, "Site proposal approved");
    return toDto(row);
  }

  /** Discards an open proposal: the store stays as it is. Pictures made for it stay in the workspace's files. */
  async discard(workspaceId: string, userId: string, fillId: string): Promise<SiteFillDto> {
    const discarded = await this.prisma.storeSiteFill.updateMany({ where: { id: fillId, proposal: "open", store: { workspaceId } }, data: { proposal: "discarded", decidedAt: this.clock.now(), changes: Prisma.DbNull } });
    if (discarded.count === 0) throw noSuchProposal();
    const row = await this.prisma.storeSiteFill.findUniqueOrThrow({ where: { id: fillId }, select: { ...fillSelect, storeId: true } });
    this.logger.info({ event: SitesEvent.proposalDiscarded, workspaceId, storeId: row.storeId, fillId, actorId: userId }, "Site proposal discarded");
    return toDto(row);
  }

  /** Runs in the last 30 days that worked and that did not, for staff. */
  async numbers(): Promise<{ fillsUsed: number; fillsFailed: number; fillsRunning: number }> {
    const [counts, fillsRunning] = await Promise.all([this.counters.read(30), this.prisma.storeSiteFill.count({ where: { status: { in: [...FILL_RUNNING] } } })]);
    const total = (series: number[]) => series.reduce((sum, value) => sum + value, 0);
    return { fillsUsed: total(counts.series.site_fills_used), fillsFailed: total(counts.series.site_fills_failed), fillsRunning };
  }

  private async end(fillId: string, status: "done" | "failed", data: { error?: FillError | null; filled?: number; pictures?: number; picturesAsked?: number; pictureError?: PictureError | null; credits?: number; proposal?: "open"; changes?: Prisma.InputJsonObject }): Promise<void> {
    await this.prisma.storeSiteFill.update({ where: { id: fillId }, data: { status, finishedAt: this.clock.now(), ...data } });
  }

  /** A run nobody is working on any more (its worker died) is ended, so the store is not held by it. */
  private async endLost(storeId: string): Promise<void> {
    const now = this.clock.now();
    const running = await this.prisma.storeSiteFill.findFirst({ where: { storeId, status: { in: [...FILL_RUNNING] } }, select: { id: true, status: true, createdAt: true } });
    if (!running || !isLost(running.status, running.createdAt, now)) return;
    await this.prisma.storeSiteFill.updateMany({ where: { id: running.id, status: { in: [...FILL_RUNNING] } }, data: { status: "failed", error: "failed", finishedAt: now } });
    this.logger.warn({ event: SitesEvent.fillLost, storeId, fillId: running.id, minutes: FILL_STUCK_MINUTES }, "Site fill lost by its worker");
  }
}
