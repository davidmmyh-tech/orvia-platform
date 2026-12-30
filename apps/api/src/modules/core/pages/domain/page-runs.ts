import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { describeUses, isPageBlock, type PageNode } from "@orvistra/templates";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { currentRequestId } from "@/common/responses/request-id.middleware";
import { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { AiRunner, Campaigns, type MadeBy, madeBy } from "@/modules/core/ai/ai.module";
import { briefIncomplete, Briefs } from "@/modules/core/brief/brief.module";
import { Catalogs, textOf } from "@/modules/core/commerce/commerce.module";
import { Files } from "@/modules/core/files/files.module";
import { DrawnPictures, type PictureError, pictureErrorOf, StoreOrderNumbers, templateOf } from "@/modules/core/sites/sites.module";
import { type LandingPageAsk, type LandingPageMade, type LandingPageMaker, LandingPages, type PageKind, pageKindOf, ROLES } from "@/modules/core/team/team.module";
import { pageNotFound, pageRunGoing } from "./errors";
import { cleanPage, pageHtml } from "./page-cleaner";
import { bodiesOf, filesIn, PAGE_LIMITS, type PageBodies, type PageState, pageStateOf, showsAnything, shownIn, withPictures } from "./page-rules";
import type { PageNumbersDto, PageRunDto, StartPageRunDto } from "./page-run.dto";
import { type AskedPicture, isRunLost, PAGE_ACTION, PAGE_CHOICES, PAGE_RUN_GOING, PAGE_RUN_STUCK_MINUTES, PAGE_WRITER, type PageChoices, pageRequest, type PageRunError, pageRunErrorOf, type PageRunStatus, pageSystemTurn, readPages, WRITE_PAGE_QUEUE, type WritePageJob } from "./page-run-rules";
import { PagesEvent } from "./pages.events";
import { StorePages } from "./store-pages";

const runSelect = { id: true, status: true, error: true, picturesAsked: true, pictures: true, pictureError: true, credits: true, revision: true, createdAt: true, finishedAt: true, page: { select: { revision: true } } } as const satisfies Prisma.StorePageRunSelect;
type RunRow = Prisma.StorePageRunGetPayload<{ select: typeof runSelect }>;

const toDto = (row: RunRow): PageRunDto => ({
  id: row.id,
  status: row.status as PageRunStatus,
  error: row.error === null ? null : pageRunErrorOf(row.error),
  picturesAsked: row.picturesAsked,
  pictures: row.pictures,
  pictureError: row.pictureError === null ? null : pictureErrorOf(row.pictureError),
  credits: row.credits,
  canUndo: row.revision !== null && row.revision === row.page.revision,
  createdAt: row.createdAt.toISOString(),
  finishedAt: row.finishedAt?.toISOString() ?? null,
});

/** A page's words in reading order, for a person who reviews it as text. */
function wordsOf(nodes: readonly PageNode[]): string {
  const inline = (node: PageNode): string => (typeof node === "string" ? node : isPageBlock(node) ? "" : (node.children ?? []).map(inline).join(""));
  const lines = (node: PageNode): string[] => {
    if (typeof node === "string" || isPageBlock(node)) return [inline(node)];
    const holds = (node.children ?? []).some((child) => typeof child !== "string" && !isPageBlock(child) && !["a", "strong", "em", "b", "i", "span", "br", "small"].includes(child.tag));
    return holds ? (node.children ?? []).flatMap(lines) : [inline(node)];
  };
  return nodes.flatMap(lines).map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n\n");
}

interface Asked {
  accountId: string;
  workspaceId: string;
  pageId: string;
  userId: string | null;
  note: string | null;
  kind: PageKind | null;
  /** Its sections were decided one by one. */
  sectioned: boolean;
  /** The Designer makes pictures for it. */
  withPictures: boolean;
}
/** What became of the pictures a run asked for. */
interface PicturesMade {
  picturesAsked: number;
  pictures: number;
  pictureError: PictureError | null;
}
interface Wrote extends PicturesMade {
  /** The model that wrote it. */
  by: MadeBy;
  before: unknown;
  revision: number;
  languages: string[];
  text: string;
}

/**
 * The Web designer's pages (docs/features/sites/custom-pages.md): a person asks for a page, or
 * asks again with a note, and the worker writes it in every language of the store. The Web
 * designer says where pictures go and what they show, the Designer makes them, and they are on
 * the page when it is saved; one that was not made leaves no gap. What comes back is cleaned
 * like anything else and becomes the draft; a visitor sees it only when a person
 * publishes it. The draft it replaced can be put back until the page is saved again. A
 * campaign's plan may ask for a landing page the same way (`LandingPages`). The note and what is
 * written are never logged.
 */
@Injectable()
export class PageRuns implements LandingPageMaker, OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orderNumbers: StoreOrderNumbers,
    private readonly clock: Clock,
    private readonly pages: StorePages,
    private readonly catalogs: Catalogs,
    private readonly briefs: Briefs,
    private readonly campaigns: Campaigns,
    private readonly runner: AiRunner,
    private readonly drawnPictures: DrawnPictures,
    private readonly files: Files,
    private readonly counters: DailyCounters,
    private readonly landingPages: LandingPages,
    @InjectQueue(WRITE_PAGE_QUEUE) private readonly queue: Queue<WritePageJob>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PageRuns.name);
  }

  onModuleInit(): void {
    this.landingPages.use(this);
  }

  /** The page's last run, so the editor knows whether one is going and how the last one ended. */
  async latest(workspaceId: string, pageId: string): Promise<PageRunDto | null> {
    await this.pages.get(workspaceId, pageId);
    await this.endLost(pageId);
    const row = await this.prisma.storePageRun.findFirst({ where: { pageId }, orderBy: { createdAt: "desc" }, select: runSelect });
    return row ? toDto(row) : null;
  }

  /** Those of these pages that the store still has, the latest first, each with whether it is being written now: for the chat that asked for them (page-proposals.ts). */
  async standing(workspaceId: string, pageIds: readonly string[]): Promise<Array<{ id: string; title: string; state: PageState; going: boolean }>> {
    if (pageIds.length === 0) return [];
    const now = this.clock.now();
    const rows = await this.prisma.storePage.findMany({
      where: { id: { in: [...pageIds] }, store: { workspaceId } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { id: true, title: true, publishedAt: true, revision: true, liveRevision: true, runs: { where: { status: { in: [...PAGE_RUN_GOING] } }, select: { status: true, createdAt: true } } },
    });
    return rows.map((row) => ({ id: row.id, title: textOf(row.title).en || textOf(row.title).ar, state: pageStateOf(row), going: row.runs.some((run) => !isRunLost(run.status, run.createdAt, now)) }));
  }

  /** Asks for the page. Refused before anything is queued: no such page, a brief that is not complete, a run already going. */
  async start(workspaceId: string, pageId: string, userId: string, input: StartPageRunDto): Promise<PageRunDto> {
    await this.pages.get(workspaceId, pageId);
    if (!(await this.briefs.ready(workspaceId))) throw briefIncomplete();
    await this.endLost(pageId);
    const note = input.note?.trim() || null;
    let row: RunRow;
    try {
      row = await this.prisma.storePageRun.create({ data: { pageId, note, kind: input.kind ?? null, withPictures: input.pictures ?? false, status: "queued", requestedById: userId, createdAt: this.clock.now() }, select: runSelect });
    } catch (error) {
      // The index that allows one running run per page.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw pageRunGoing();
      throw error;
    }
    try {
      await this.queue.add("write", { runId: row.id, requestId: currentRequestId() }, { attempts: 1, removeOnComplete: true, removeOnFail: 50 });
    } catch (error) {
      await this.end(row.id, "failed", { error: "failed" });
      throw error;
    }
    this.logger.info({ event: PagesEvent.asked, workspaceId, pageId, runId: row.id, actorId: userId, hasNote: note !== null, kind: input.kind ?? null, withPictures: input.pictures ?? false }, "Page asked of the Web designer");
    return toDto(row);
  }

  /** The worker's part: one run. Never throws: a run records how it ended. */
  async run(runId: string): Promise<void> {
    const claimed = await this.prisma.storePageRun.updateMany({ where: { id: runId, status: "queued" }, data: { status: "working", startedAt: this.clock.now() } });
    if (claimed.count === 0) return;
    const run = await this.prisma.storePageRun.findUniqueOrThrow({ where: { id: runId }, select: { note: true, kind: true, withPictures: true, requestedById: true, pageId: true, page: { select: { campaignId: true, store: { select: { workspaceId: true, workspace: { select: { accountId: true } } } } } } } });
    const { workspaceId, workspace } = run.page.store;
    const base = { workspaceId, pageId: run.pageId, runId };
    const spent = { credits: 0 };
    try {
      const wrote = await this.write({ accountId: workspace.accountId, workspaceId, pageId: run.pageId, userId: run.requestedById, note: run.note, kind: pageKindOf(run.kind), sectioned: false, withPictures: run.withPictures }, async (credits) => {
        spent.credits += credits;
        if (run.page.campaignId) await this.campaigns.charged(run.page.campaignId, credits);
      });
      if (wrote === null) return await this.failed(base, "nothing_usable", spent.credits);
      const { picturesAsked, pictures, pictureError } = wrote;
      await this.end(runId, "done", { ...wrote.by, credits: spent.credits, picturesAsked, pictures, pictureError, before: wrote.before as Prisma.InputJsonObject, revision: wrote.revision });
      await this.counters.add("page_runs_done");
      this.logger.info({ event: PagesEvent.written, ...base, credits: spent.credits, languages: wrote.languages, picturesAsked, pictures, pictureError }, "Page written by the Web designer");
    } catch (error) {
      await this.failed(base, pageRunErrorOf(error instanceof AppException ? error.errorCode : null), spent.credits, error instanceof AppException ? undefined : error);
    }
  }

  /** Puts back the draft the last run replaced. Refused with `page_changed` once the page was saved again. */
  async undo(workspaceId: string, pageId: string, userId: string): Promise<void> {
    await this.pages.get(workspaceId, pageId);
    const run = await this.prisma.storePageRun.findFirst({ where: { pageId }, orderBy: { createdAt: "desc" }, select: { id: true, before: true, revision: true } });
    if (!run || run.revision === null || run.before === null) throw pageNotFound();
    await this.pages.putDraft(workspaceId, pageId, () => bodiesOf(run.before), run.revision);
    await this.prisma.storePageRun.update({ where: { id: run.id }, data: { before: Prisma.DbNull, revision: null } });
    this.logger.info({ event: PagesEvent.undone, workspaceId, pageId, runId: run.id, actorId: userId }, "Page put back as it was before the Web designer");
  }

  /** Whether a campaign's plan may ask for a landing page: the store has an address and custom pages are open. */
  async offered(workspaceId: string): Promise<boolean> {
    if (!(await this.pages.isOpen())) return false;
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { slug: true, _count: { select: { pages: true } } } });
    return Boolean(store?.slug) && store!._count.pages < PAGE_LIMITS.perStore;
  }

  /** A campaign task's landing page: a new page of the campaign, or the one it made before written again with the changes asked for. */
  async make(ask: LandingPageAsk, charge: (credits: number) => Promise<void>): Promise<LandingPageMade | null> {
    const kept = ask.pageId ? await this.prisma.storePage.findFirst({ where: { id: ask.pageId, store: { workspaceId: ask.workspaceId } }, select: { id: true } }) : null;
    const pageId = kept?.id ?? (await this.newPage(ask));
    const note = [ask.what, ask.startFrom ? `Start from these approved words:\n${ask.startFrom}` : "", ask.note ? `Changes asked for on the page as it is now:\n${ask.note}` : ""].filter(Boolean).join("\n\n");
    let wrote: { text: string; by: MadeBy } | null = null;
    try {
      wrote = await this.write({ accountId: ask.accountId, workspaceId: ask.workspaceId, pageId, userId: ask.userId, note, kind: ask.note ? null : ask.kind, sectioned: ask.sectioned, withPictures: true }, charge);
      return wrote ? { pageId, text: wrote.text, by: wrote.by } : null;
    } finally {
      // Nothing was written: no empty page is left in the store.
      if (!wrote && !kept) await this.pages.remove(ask.workspaceId, pageId, ask.userId);
    }
  }

  private async newPage(ask: LandingPageAsk): Promise<string> {
    const { defaultLanguage } = await this.catalogs.storeOf(ask.workspaceId);
    return (await this.pages.create(ask.workspaceId, { kind: "campaign", campaignId: ask.campaignId, title: { [defaultLanguage]: ask.title.slice(0, PAGE_LIMITS.title) } }, ask.userId)).id;
  }

  /** For staff: pages across every store, and the Web designer's runs. */
  async numbers(): Promise<PageNumbersDto> {
    const [counts, pages, published, running] = await Promise.all([this.counters.read(30), this.prisma.storePage.count(), this.prisma.storePage.count({ where: { publishedAt: { not: null } } }), this.prisma.storePageRun.count({ where: { status: { in: [...PAGE_RUN_GOING] } } })]);
    const total = (series: number[]) => series.reduce((sum, value) => sum + value, 0);
    return { pages, published, written: total(counts.series.page_runs_done), failed: total(counts.series.page_runs_failed), running };
  }

  /**
   * One call to the Web designer, its answer cleaned, the pictures it asks for made by the
   * Designer and put in their places, and the whole saved as the draft. A picture that cannot be
   * made never costs the page. Null when the answer held no usable page in the store's
   * main language: no picture is made for that.
   */
  private async write(asked: Asked, charge: (credits: number) => Promise<void>): Promise<Wrote | null> {
    const { accountId, workspaceId, pageId } = asked;
    const [store, brief, page, look, canDraw] = await Promise.all([
      this.catalogs.storeOf(workspaceId),
      this.briefs.compiled(workspaceId),
      this.prisma.storePage.findFirst({ where: { id: pageId, store: { workspaceId } }, select: { title: true, draft: true, campaignId: true } }),
      Promise.all([this.prisma.store.findUniqueOrThrow({ where: { workspaceId }, select: { templateKey: true } }), this.orderNumbers.of({ workspaceId })]).then(([row, orderChatPhone]) => ({ ...row, orderChatPhone })),
      asked.withPictures ? this.drawnPictures.available() : false,
    ]);
    if (!page) throw pageNotFound();
    const [choices, campaign] = await Promise.all([this.choices(store.id, look.orderChatPhone !== null), page.campaignId ? this.campaigns.forPlanning(workspaceId, page.campaignId, false) : null]);
    const title = textOf(page.title);
    const before = bodiesOf(page.draft);
    const now = before[store.defaultLanguage];
    const started = await this.runner.start({
      accountId,
      workspaceId,
      action: PAGE_ACTION,
      role: PAGE_WRITER,
      turns: [
        pageSystemTurn(templateOf(look.templateKey).customPage.instructions, brief, describeUses(templateOf(look.templateKey).uses)),
        pageRequest({ title: title[store.defaultLanguage] || title.en || title.ar, note: asked.note, kind: asked.kind, sectioned: asked.sectioned, languages: store.languages, campaign, choices, pictures: canDraw, now: now && showsAnything(now) ? { html: pageHtml(now.tree), css: now.css } : null }),
      ],
      maxOutputTokens: ROLES[PAGE_WRITER].maxOutputTokens,
      cache: "5m",
    });
    const outcome = await started.run(new AbortController().signal, () => undefined);
    await charge(outcome.credits);
    // An answer cut short is a page cut short.
    const answer = outcome.status === "complete" ? readPages(outcome.text, store.languages, { choices, pictures: canDraw, kept: shownIn(before) }) : null;
    let written: PageBodies = {};
    for (const language of store.languages) {
      const source = answer?.pages[language];
      const cleaned = source ? cleanPage(source.html, source.css) : null;
      if (cleaned && "body" in cleaned && showsAnything(cleaned.body)) written[language] = cleaned.body;
    }
    if (!written[store.defaultLanguage]) return null;

    // Only what a place on the page waits for is made.
    const waited = new Set(filesIn(written));
    const places = answer!.pictures.filter((picture) => waited.has(picture.stand));
    const drew = places.length > 0 ? await this.draw(asked, brief, templateOf(look.templateKey).look, places) : { files: new Map<string, string | null>(), credits: 0, error: null };
    if (drew.credits > 0) await charge(drew.credits);
    written = Object.fromEntries(Object.entries(written).map(([language, body]) => [language, { ...body, tree: withPictures(body.tree, drew.files) }]));
    // A page that was only pictures, and none was made.
    if (!showsAnything(written[store.defaultLanguage])) return null;
    const pictures = [...drew.files.values()].filter(Boolean).length;
    const made: PicturesMade = { picturesAsked: places.length, pictures, pictureError: asked.withPictures && !canDraw ? "ai_unavailable" : pictures < places.length ? (drew.error ?? "failed") : null };
    const saved = await this.pages.putDraft(workspaceId, pageId, (old) => ({ ...old, ...written }));
    return { ...saved, ...made, by: madeBy(outcome), languages: Object.keys(written), text: wordsOf(written[store.defaultLanguage]!.tree) };
  }

  /** The Designer's part: each picture made and kept in the workspace's files, as the page will show it. Null for one that was not made, or that the account has no room for. */
  private async draw(asked: Asked, brief: string, look: string, places: readonly AskedPicture[]): Promise<{ files: Map<string, string | null>; credits: number; error: PictureError | null }> {
    const { files, credits, error } = await this.drawnPictures.draw({ ...asked, brief, look, places: places.map(({ stand, ratio, note }) => ({ key: stand, ratio, note })), about: { pageId: asked.pageId } });
    const kept = new Map<string, string | null>(places.map(({ stand }) => [stand, null]));
    let refused: PictureError | null = null;
    for (const [stand, file] of Object.entries(files)) {
      try {
        await this.files.keepAmong(asked.workspaceId, [file], asked.userId);
        kept.set(stand, file);
      } catch (failure) {
        if (!(failure instanceof AppException)) throw failure;
        refused = pictureErrorOf(failure.errorCode);
      }
    }
    return { files: kept, credits, error: error ?? refused };
  }

  /** What the page may place, by name: the newest products on the store, its categories and the discounts running now. */
  private async choices(storeId: string, chat: boolean): Promise<PageChoices> {
    const now = this.clock.now();
    const named = (rows: ReadonlyArray<{ id: string; name: unknown }>) => rows.map(({ id, name }) => ({ id, name: [textOf(name).en, textOf(name).ar].filter(Boolean).join(" / ") }));
    const [products, categories, discounts] = await Promise.all([
      this.prisma.product.findMany({ where: { storeId, publishedAt: { not: null }, archivedAt: null }, orderBy: [{ publishedAt: "desc" }, { id: "asc" }], take: PAGE_CHOICES.products, select: { id: true, title: true } }),
      this.prisma.category.findMany({ where: { storeId }, orderBy: { position: "asc" }, take: PAGE_CHOICES.categories, select: { id: true, name: true } }),
      this.prisma.discount.findMany({ where: { storeId, endedAt: null, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: PAGE_CHOICES.discounts, select: { id: true, name: true, code: true } }),
    ]);
    return { products: named(products.map(({ id, title }) => ({ id, name: title }))), categories: named(categories), discounts: named(discounts).map((one, index) => ({ ...one, name: one.name || discounts[index]!.code || "Discount" })), chat };
  }

  private async failed(base: { workspaceId: string; pageId: string; runId: string }, error: PageRunError, credits: number, err?: unknown): Promise<void> {
    await this.end(base.runId, "failed", { error, credits });
    await this.counters.add("page_runs_failed");
    this.logger.warn({ event: PagesEvent.runFailed, ...base, errorCode: error, credits, ...(err === undefined ? {} : { err }) }, "The Web designer wrote no page");
  }

  /** A page deleted while it was written took its run with it: nothing to record. */
  private async end(runId: string, status: "done" | "failed", data: Omit<Prisma.StorePageRunUpdateManyMutationInput, "status">): Promise<void> {
    await this.prisma.storePageRun.updateMany({ where: { id: runId }, data: { status, finishedAt: this.clock.now(), ...data } });
  }

  /** A run nobody is working on any more (its worker died) is ended, so the page is not held by it. */
  private async endLost(pageId: string): Promise<void> {
    const now = this.clock.now();
    const going = await this.prisma.storePageRun.findFirst({ where: { pageId, status: { in: [...PAGE_RUN_GOING] } }, select: { id: true, status: true, createdAt: true } });
    if (!going || !isRunLost(going.status, going.createdAt, now)) return;
    await this.prisma.storePageRun.updateMany({ where: { id: going.id, status: { in: [...PAGE_RUN_GOING] } }, data: { status: "failed", error: "failed", finishedAt: now } });
    this.logger.warn({ event: PagesEvent.runLost, pageId, runId: going.id, minutes: PAGE_RUN_STUCK_MINUTES }, "Page run lost by its worker");
  }
}
