import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { currentRequestId } from "@/common/responses/request-id.middleware";
import { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { AiRunner, AutoApprovals, madeBy, Proposals } from "@/modules/core/ai/ai.module";
import { briefIncomplete, Briefs, firstJsonObject } from "@/modules/core/brief/brief.module";
import { Files } from "@/modules/core/files/files.module";
import { ROLES } from "@/modules/core/team/team.module";
import type { ProductDto, UpdateVariantDto } from "./catalog.dto";
import { type CatalogLanguage, isWritten, type LocalText, MAX_PICTURES, STORE_CURRENCY, STORE_MINOR_UNITS, tidy } from "./catalog-rules";
import { Catalogs, type CatalogStore } from "./catalogs";
import { Categories } from "./categories";
import { CommerceEvent } from "./commerce.events";
import { draftNotFound, draftOpen, productArchived, refused } from "./errors";
import { ProductDetails } from "./product-details";
import type { ApproveDraftDto, AskDraftsDto, DraftNumbersDto, ProductDraftDto, ProductProposalDto, RedoDraftDto } from "./product-draft.dto";
import {
  changesSomething,
  DRAFT_ACTION,
  DRAFT_PICTURES_READ,
  DRAFT_PRODUCT_QUEUE,
  DRAFT_ROLE,
  DRAFT_RUNNING,
  DRAFT_STUCK_MINUTES,
  type DraftContext,
  draftDecisionOf,
  draftEffect,
  type DraftError,
  draftErrorOf,
  type DraftGroup,
  draftMissing,
  type DraftProductJob,
  draftRequest,
  draftsNote,
  type DraftStatus,
  draftSystemTurn,
  EMPTY_PROPOSAL,
  isLostDraft,
  isUsable,
  numbersPlan,
  type ProductProposal,
  readDraft,
  replacesNumbers,
  withGroup,
} from "./product-draft-rules";
import { Products } from "./products";
import { ProductVariants } from "./product-variants";
import { Specs } from "./specs";

const draftSelect = { id: true, storeId: true, productId: true, words: true, fileIds: true, groupKey: true, note: true, status: true, error: true, proposal: true, decision: true, credits: true, requestedById: true, createdAt: true, queuedAt: true, finishedAt: true } as const;
type DraftRow = Prisma.ProductDraftGetPayload<{ select: typeof draftSelect }>;

/** A run of a draft: the asking it answers, by when it was asked. Asked for differently since, the draft is another run's, and this one's result is dropped. */
type DraftRun = Pick<DraftRow, "id" | "queuedAt">;
/** A draft nobody decided on yet. */
const UNDECIDED = { OR: [{ decision: null }, { decision: "open" }] } satisfies Prisma.ProductDraftWhereInput;

/** How long an undecided draft is listed. */
const LISTED_DAYS = 30;
const LISTED = 50;
/** The most drafts of a chat its Team chat is told. */
const TOLD = 10;

const proposalOf = (stored: unknown): ProductProposal | null => (stored !== null && typeof stored === "object" && !Array.isArray(stored) ? ({ ...EMPTY_PROPOSAL, ...(stored as Partial<ProductProposal>) } as ProductProposal) : null);

const shown = (proposal: ProductProposal): ProductProposalDto => ({
  ...proposal,
  category: proposal.category === null ? null : "id" in proposal.category ? { id: proposal.category.id, name: null } : { id: null, name: proposal.category.name },
  specs: proposal.specs.map((spec) => ({
    specId: "specId" in spec ? spec.specId : null,
    key: "key" in spec ? spec.key : null,
    name: "key" in spec ? spec.name : null,
    type: "key" in spec ? spec.type : null,
    text: spec.text ?? null,
    number: spec.number ?? null,
    choiceId: "specId" in spec ? (spec.choiceId ?? null) : null,
  })),
});

/** What a product already has, so a draft's missing list says only what approving would still leave empty. */
const hasOf = (product: ProductDto | null) => ({
  price: product !== null && product.variants.every((variant) => variant.price !== null),
  stock: product !== null && product.variants.every((variant) => variant.stock !== null),
  pictures: product !== null && product.pictures.length > 0,
  description: product?.description ?? EMPTY_PROPOSAL.description,
});

/** A product's own texts and pictures as a draft's: what "now" is for a product that has no draft yet. */
const asProposal = (product: ProductDto): ProductProposal => ({ ...EMPTY_PROPOSAL, title: product.title, description: product.description, pictures: product.pictures.map((picture) => ({ fileId: picture.fileId, alt: picture.alt })) });

const written = (text: LocalText): { en?: string; ar?: string } => Object.fromEntries(Object.entries(text).filter(([, value]) => value !== ""));

/**
 * The Store manager's work (docs/features/commerce/store-manager.md): a person says what a
 * product is, with pictures if they have them, and the role drafts it for the store. The asking
 * is quick and the work is the worker's: one run per product, each its own charge. The answer is
 * read by rules that trust none of it, and nothing in the catalog changes until the person
 * approves the draft; approving goes through the catalog's own services, so every rule of the
 * catalog holds. What the person wrote and what was drafted are never logged.
 */
@Injectable()
export class ProductDrafts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly catalogs: Catalogs,
    private readonly products: Products,
    private readonly variants: ProductVariants,
    private readonly details: ProductDetails,
    private readonly categories: Categories,
    private readonly specs: Specs,
    private readonly files: Files,
    private readonly briefs: Briefs,
    private readonly runner: AiRunner,
    private readonly autoApprovals: AutoApprovals,
    private readonly proposals: Proposals,
    private readonly counters: DailyCounters,
    @InjectQueue(DRAFT_PRODUCT_QUEUE) private readonly queue: Queue<DraftProductJob>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProductDrafts.name);
  }

  /** The drafts nobody decided on yet, newest first. */
  async list(workspaceId: string): Promise<ProductDraftDto[]> {
    const store = await this.catalogs.storeOf(workspaceId);
    await this.endLost(store.id);
    const since = new Date(this.clock.now().getTime() - LISTED_DAYS * 86_400_000);
    const rows = await this.prisma.productDraft.findMany({ where: { storeId: store.id, createdAt: { gte: since }, ...UNDECIDED }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: LISTED, select: draftSelect });
    return this.answered(store, rows);
  }

  async get(workspaceId: string, draftId: string): Promise<ProductDraftDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    await this.endLost(store.id);
    const row = await this.prisma.productDraft.findFirst({ where: { id: draftId, storeId: store.id }, select: draftSelect });
    if (!row) throw draftNotFound();
    return (await this.answered(store, [row]))[0]!;
  }

  /** The drafts one chat asked for that nobody decided on yet, as its Team chat is told of them (draftsNote): each can be asked for differently there. */
  async toldOf(workspaceId: string, conversationId: string): Promise<string> {
    const ids = await this.proposals.startedBy(workspaceId, conversationId);
    if (ids.length === 0) return "";
    const rows = await this.prisma.productDraft.findMany({ where: { id: { in: ids }, store: { workspaceId }, ...UNDECIDED }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: TOLD, select: draftSelect });
    return draftsNote(
      rows.map((row) => {
        const { title } = proposalOf(row.proposal) ?? EMPTY_PROPOSAL;
        return { id: row.id, name: title.en || title.ar || row.words, productId: row.productId, state: (DRAFT_RUNNING as readonly string[]).includes(row.status) ? ("making" as const) : row.decision === "open" ? ("waiting" as const) : ("failed" as const) };
      }),
    );
  }

  /**
   * What a draft of one chat stands for when it is asked for differently there: the draft itself
   * while nobody decided on it, or the product it became once approved, so that one is changed and
   * not made twice. Null for any other: what is asked for then is one more.
   */
  async askedIn(workspaceId: string, conversationId: string, draftId: string): Promise<{ draftId: string } | { productId: string } | null> {
    if (!(await this.proposals.startedBy(workspaceId, conversationId)).includes(draftId)) return null;
    const row = await this.prisma.productDraft.findFirst({ where: { id: draftId, store: { workspaceId } }, select: { decision: true, productId: true, product: { select: { archivedAt: true } } } });
    if (!row || row.decision === "discarded") return null;
    if (row.decision !== "applied") return { draftId };
    return row.productId && row.product?.archivedAt === null ? { productId: row.productId } : null;
  }

  /**
   * The draft of a product in the store that this chat asked for and that is still being made or
   * waits. A product has one at a time, so when it is asked for again there and no draft is named,
   * that one is what is meant. Null for none, or for one asked for elsewhere: that is not this
   * chat's to change, and asking again is refused (`product_draft_open`).
   */
  async openFor(workspaceId: string, conversationId: string, productId: string): Promise<{ draftId: string; words: string; fileIds: string[] } | null> {
    const ids = await this.proposals.startedBy(workspaceId, conversationId);
    if (ids.length === 0) return null;
    const row = await this.prisma.productDraft.findFirst({ where: { id: { in: ids }, productId, store: { workspaceId }, OR: [{ decision: "open" }, { decision: null, status: { in: [...DRAFT_RUNNING] } }] }, select: { id: true, words: true, fileIds: true } });
    return row && { draftId: row.id, words: row.words, fileIds: row.fileIds };
  }

  /**
   * Asks for one draft per entry. `again`, by an entry's place: the undecided draft it takes the
   * place of, made again whole from what is said now. That draft stays as it was if the run fails;
   * one still being made is dropped. Refused before anything is queued: an entry for a new product
   * with neither words nor pictures (`words`, `required`), a file that is not a picture of this
   * workspace (`fileIds`, `not_a_picture`), a product that is not this store's (`productId`,
   * `unknown`), is archived, or has a draft running or waiting (`product_draft_open`), a brief that
   * is not complete (`brief_incomplete`). What only
   * the model's side can refuse (credits, the plan, the AI switch) ends that run as failed.
   */
  async ask(workspaceId: string, userId: string, input: AskDraftsDto, again: ReadonlyArray<string | null> = []): Promise<ProductDraftDto[]> {
    const store = await this.catalogs.storeOf(workspaceId);
    const items = input.items.map((item) => ({ productId: item.productId ?? null, words: item.words.trim(), fileIds: item.fileIds ?? [] }));
    const problems: Array<{ field: string; rule: string }> = [];
    const pictures = await this.files.picturesAmong(workspaceId, [...new Set(items.flatMap((item) => item.fileIds))]);
    const productIds = items.flatMap((item) => (item.productId ? [item.productId] : []));
    const known = new Map((await this.prisma.product.findMany({ where: { storeId: store.id, id: { in: productIds } }, select: { id: true, archivedAt: true } })).map((product) => [product.id, product]));
    items.forEach((item, at) => {
      const field = `items.${String(at)}`;
      if (!item.productId && item.words === "" && item.fileIds.length === 0) problems.push({ field: `${field}.words`, rule: "required" });
      if (item.fileIds.some((id) => !pictures.has(id))) problems.push({ field: `${field}.fileIds`, rule: "not_a_picture" });
      if (item.productId && !known.has(item.productId)) problems.push({ field: `${field}.productId`, rule: "unknown" });
      if (item.productId && productIds.filter((id) => id === item.productId).length > 1) problems.push({ field: `${field}.productId`, rule: "repeated" });
    });
    if (problems.length > 0) throw refused(problems);
    if ([...known.values()].some((product) => product.archivedAt)) throw productArchived();
    // The role writes in the business's voice, which it has only from a complete brief: said now, not as a failed run.
    if (!(await this.briefs.ready(workspaceId))) throw briefIncomplete();

    await this.endLost(store.id);
    const now = this.clock.now();
    let rows: DraftRow[];
    try {
      rows = await this.prisma.$transaction(async (tx) => {
        const asked: DraftRow[] = [];
        for (const [at, { productId, ...item }] of items.entries()) {
          const data = { ...item, status: "queued", requestedById: userId, queuedAt: now };
          const before = again[at];
          if (before) {
            const { count } = await tx.productDraft.updateMany({ where: { id: before, storeId: store.id, ...UNDECIDED }, data: { ...data, ...(productId ? { productId } : {}), groupKey: null, note: null, error: null, finishedAt: null } });
            // Decided by someone else meanwhile: there is nothing to make again.
            if (count === 0) throw draftNotFound();
          }
          asked.push(before ? await tx.productDraft.findUniqueOrThrow({ where: { id: before }, select: draftSelect }) : await tx.productDraft.create({ data: { ...data, storeId: store.id, productId, createdAt: now }, select: draftSelect }));
        }
        return asked;
      });
    } catch (error) {
      // The index that allows one draft at a time per product.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw draftOpen();
      throw error;
    }
    await Promise.all(rows.map((row) => this.enqueue(row)));
    this.logger.info({ event: CommerceEvent.draftAsked, workspaceId, storeId: store.id, draftIds: rows.map((row) => row.id), actorId: userId, existing: productIds.length, again: again.filter(Boolean).length }, "Product drafts asked for");
    return this.answered(store, rows);
  }

  /** One part of an open draft again, with what the person wants changed: its own run and charge. The rest of the draft stays. */
  async redo(workspaceId: string, userId: string, draftId: string, input: RedoDraftDto): Promise<ProductDraftDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    if (!(await this.briefs.ready(workspaceId))) throw briefIncomplete();
    await this.endLost(store.id);
    const now = this.clock.now();
    const taken = await this.prisma.productDraft.updateMany({
      where: { id: draftId, storeId: store.id, decision: "open", status: { notIn: [...DRAFT_RUNNING] } },
      data: { status: "queued", groupKey: input.group, note: input.note?.trim() || null, error: null, queuedAt: now, finishedAt: null },
    });
    if (taken.count === 0) throw draftNotFound();
    await this.enqueue({ id: draftId, queuedAt: now });
    this.logger.info({ event: CommerceEvent.draftAsked, workspaceId, storeId: store.id, draftIds: [draftId], actorId: userId, group: input.group }, "Part of a product draft asked for again");
    return this.get(workspaceId, draftId);
  }

  /**
   * The worker's part: one run. Reads the store's categories and specs, shows the model the first
   * pictures, reads its answer, and keeps the draft for the person to decide. Never throws: a run
   * records how it ended. A draft made again, or a part of it, that fails stays as it was; one asked
   * for differently while it was made drops this run's result.
   */
  async run(draftId: string): Promise<void> {
    const claimed = await this.prisma.productDraft.updateMany({ where: { id: draftId, status: "queued" }, data: { status: "working" } });
    if (claimed.count === 0) return;
    const draft = await this.prisma.productDraft.findUniqueOrThrow({ where: { id: draftId }, select: { ...draftSelect, store: { select: { workspaceId: true, workspace: { select: { accountId: true } } } } } });
    const { workspaceId } = draft.store;
    const base = { workspaceId, storeId: draft.storeId, draftId, group: draft.groupKey };
    let credits = 0;
    const failed = async (code: DraftError, err?: unknown) => {
      if (!(await this.end(draft, "failed", { error: code, credits }))) return;
      await this.counters.add("product_drafts_failed");
      this.logger.warn({ event: CommerceEvent.draftFailed, ...base, errorCode: code, credits, ...(err === undefined ? {} : { err }) }, "Product draft failed");
    };
    try {
      const store = await this.catalogs.storeOf(workspaceId);
      const [product, categories, specs, brief, reads] = await Promise.all([
        draft.productId ? this.products.read(store, draft.productId) : null,
        this.categories.list(workspaceId),
        this.specs.list(workspaceId),
        this.briefs.compiled(workspaceId),
        this.runner.readsImages(),
      ]);
      const before = proposalOf(draft.proposal);
      const group = (draft.groupKey as DraftGroup | null) ?? null;
      // The product's own pictures when none were given with the asking.
      const fileIds = (draft.fileIds.length > 0 ? draft.fileIds : (product?.pictures.map((picture) => picture.fileId) ?? [])).slice(0, MAX_PICTURES);
      const context: DraftContext = {
        languages: store.languages,
        minorUnits: STORE_MINOR_UNITS,
        // A number may come from the first asking or from the note with "again".
        words: [draft.words, draft.note ?? ""].join("\n").trim(),
        categories,
        specs,
        fileIds,
        hasOptions: (product?.options.length ?? 0) > 0,
      };
      const images = reads ? (await Promise.all(fileIds.slice(0, DRAFT_PICTURES_READ).map((id) => this.files.pictureBytes(workspaceId, id)))).flatMap((picture) => (picture ? [picture.bytes] : [])) : [];
      // Refused before anything is sent: `ai_unavailable`, `plan_required`, `credits_exhausted`, `workspace_locked`.
      const started = await this.runner.start({
        accountId: draft.store.workspace.accountId,
        workspaceId,
        action: DRAFT_ACTION,
        role: DRAFT_ROLE,
        turns: [draftSystemTurn(brief), draftRequest({ context: { ...context, words: draft.words }, currency: STORE_CURRENCY, now: group && before ? before : product ? asProposal(product) : null, replaced: group ? null : before, exists: product !== null, group, note: draft.note, picturesShown: images.length })],
        maxOutputTokens: ROLES[DRAFT_ROLE].maxOutputTokens,
        cache: "5m",
        ...(images.length > 0 ? { images } : {}),
      });
      const outcome = await started.run(new AbortController().signal, () => undefined);
      credits = outcome.credits;
      if (outcome.status !== "complete") return await failed("failed");
      const fresh = readDraft(firstJsonObject(outcome.text), context);
      const proposal = before && group ? withGroup(before, fresh, group) : fresh;
      // A new product needs a name; for one that exists, there must be something to change.
      if (product ? !changesSomething(proposal, draft.fileIds.length > 0) : !isUsable(proposal)) return await failed("nothing_usable");
      if (!(await this.end(draft, "done", { ...madeBy(outcome), credits, proposal: proposal as unknown as Prisma.InputJsonObject, decision: "open" }))) return;
      await this.counters.add("product_drafts_made");
      // The Store manager approves by itself (plan 15): the product is made as a draft, never published. A price or a stock number that takes another's place waits for a person: shoppers may see it at once.
      const approver = product && replacesNumbers(numbersPlan(proposal, product.variants)) ? null : await this.autoApprovals.approver(workspaceId, DRAFT_ROLE);
      if (approver) {
        try {
          await this.approve(workspaceId, approver, draftId, {});
          await this.prisma.productDraft.update({ where: { id: draftId }, data: { approvedAutomatically: true }, select: { id: true } });
        } catch (error) {
          this.logger.warn({ event: CommerceEvent.draftDone, ...base, automatic: false, errorCode: error instanceof AppException ? error.errorCode : "unknown" }, "Product draft left for a person: it could not be approved automatically");
        }
      }
      this.logger.info({ event: CommerceEvent.draftDone, ...base, credits, pictures: images.length, hasPrice: proposal.price !== null, hasStock: proposal.stock !== null }, "Product draft made");
    } catch (error) {
      await failed(draftErrorOf(error instanceof AppException ? error.errorCode : null), error instanceof AppException ? undefined : error);
    }
  }

  /**
   * Approves an open draft: the product is made (or the one it prepares is changed) through the
   * catalog's own services, and it stays a draft product: nothing is published here. A proposed
   * new category or spec is created unless the person left it out. On a product that exists, options
   * are set only where it has none, and a price and a stock number as `numbersPlan` says: what the
   * draft showed before it was approved. The draft is taken first,
   * so two people approving apply it once; if a step fails it is open again and what was applied
   * so far stays on the product it now names.
   */
  async approve(workspaceId: string, userId: string, draftId: string, input: ApproveDraftDto): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const row = await this.prisma.productDraft.findFirst({ where: { id: draftId, storeId: store.id, decision: "open", status: { notIn: [...DRAFT_RUNNING] } }, select: draftSelect });
    const proposal = proposalOf(row?.proposal);
    if (!row || !proposal) throw draftNotFound();
    const taken = await this.prisma.productDraft.updateMany({ where: { id: draftId, decision: "open", status: { notIn: [...DRAFT_RUNNING] } }, data: { decision: "applied", decidedAt: this.clock.now() } });
    if (taken.count === 0) throw draftNotFound();
    try {
      const product = await this.apply(store, userId, row, proposal, input);
      await this.prisma.productDraft.update({ where: { id: draftId }, data: { proposal: Prisma.DbNull } });
      this.logger.info({ event: CommerceEvent.draftApproved, workspaceId, storeId: store.id, draftId, productId: product.id, actorId: userId, created: row.productId === null }, "Product draft approved");
      return product;
    } catch (error) {
      await this.prisma.productDraft.updateMany({ where: { id: draftId, decision: "applied" }, data: { decision: "open", decidedAt: null } });
      throw error;
    }
  }

  /** Discards a draft that is not running: nothing in the catalog changes. Also how a failed one is put away. */
  async discard(workspaceId: string, userId: string, draftId: string): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    const discarded = await this.prisma.productDraft.updateMany({
      where: { id: draftId, storeId: store.id, status: { notIn: [...DRAFT_RUNNING] }, ...UNDECIDED },
      data: { decision: "discarded", decidedAt: this.clock.now(), proposal: Prisma.DbNull },
    });
    if (discarded.count === 0) throw draftNotFound();
    this.logger.info({ event: CommerceEvent.draftDiscarded, workspaceId, storeId: store.id, draftId, actorId: userId }, "Product draft discarded");
  }

  /** Runs in the last 30 days that made a draft and that did not, and what waits now, for staff. */
  async numbers(): Promise<DraftNumbersDto> {
    const [counts, running, waiting] = await Promise.all([this.counters.read(30), this.prisma.productDraft.count({ where: { status: { in: [...DRAFT_RUNNING] } } }), this.prisma.productDraft.count({ where: { decision: "open" } })]);
    const total = (series: number[]) => series.reduce((sum, value) => sum + value, 0);
    return { made: total(counts.series.product_drafts_made), failed: total(counts.series.product_drafts_failed), running, waiting };
  }

  private async apply(store: CatalogStore, userId: string, row: DraftRow, proposal: ProductProposal, input: ApproveDraftDto): Promise<ProductDto> {
    const { workspaceId } = store;
    let product: ProductDto;
    const isNew = row.productId === null;
    if (row.productId) product = await this.products.get(workspaceId, row.productId);
    else {
      product = await this.products.create(workspaceId, { title: written(proposal.title) }, userId);
      // Named at once: an approval tried again goes on with this product instead of making another.
      await this.prisma.productDraft.update({ where: { id: row.id }, data: { productId: product.id } });
    }
    const productId = product.id;

    let categoryId = proposal.category && "id" in proposal.category ? proposal.category.id : null;
    if (proposal.category && "name" in proposal.category && !input.withoutNewCategory) categoryId = (await this.categories.create(workspaceId, { name: written(proposal.category.name) }, userId)).id;
    // A category deleted since the draft was made is simply not used.
    const categoryIds = categoryId && !product.categoryIds.includes(categoryId) && (await this.prisma.category.count({ where: { id: categoryId, storeId: store.id } })) > 0 ? [...product.categoryIds, categoryId] : null;

    // The draft's pictures first, then any the product has that the draft does not name; one deleted since is left out.
    const still = await this.files.picturesAmong(workspaceId, proposal.pictures.map((picture) => picture.fileId));
    const drafted = proposal.pictures.filter((picture) => still.has(picture.fileId));
    const pictures = [...drafted.map((picture) => ({ fileId: picture.fileId, alt: written(picture.alt) })), ...product.pictures.filter((picture) => !drafted.some((one) => one.fileId === picture.fileId)).map((picture) => ({ fileId: picture.fileId }))].slice(0, MAX_PICTURES);

    product = await this.products.update(workspaceId, productId, { title: written(proposal.title), description: written(proposal.description), ...(pictures.length > 0 ? { pictures } : {}), ...(categoryIds ? { categoryIds } : {}) }, userId);
    // The proposed address, for a new product only; one that is taken leaves the address it was given.
    if (isNew && proposal.slug && proposal.slug !== product.slug) {
      try {
        product = await this.products.update(workspaceId, productId, { slug: proposal.slug }, userId);
      } catch (error) {
        if (!(error instanceof AppException) || error.errorCode !== ErrorCode.validation_failed) throw error;
      }
    }

    const setNumbers = async () => {
      for (const { id, ...numbers } of numbersPlan(proposal, product.variants).variants) product = await this.variants.update(workspaceId, productId, id, numbers satisfies UpdateVariantDto, userId);
    };
    // On the product as the person saw it, then on what its new options made: those start from its price, and were never counted.
    await setNumbers();
    if (proposal.options.length > 0 && product.options.length === 0) {
      product = await this.variants.saveOptions(workspaceId, productId, { options: proposal.options.map((option) => ({ name: written(option.name), values: option.values.map((label) => ({ label: written(label) })) })), allCombinations: true }, userId);
      await setNumbers();
    }

    const leftOut = new Set(input.withoutNewSpecs ?? []);
    const known = new Map((await this.specs.list(workspaceId)).map((spec) => [spec.id, spec]));
    const values = new Map(product.specs.map((value) => [value.specId, { specId: value.specId, text: value.text, number: value.number, choiceId: value.choiceId }]));
    for (const spec of proposal.specs) {
      let specId: string;
      if ("specId" in spec) {
        // A spec, or a choice of it, deleted since the draft was made is not stated.
        const now = known.get(spec.specId);
        if (!now || (spec.choiceId && !now.choices.some((choice) => choice.id === spec.choiceId))) continue;
        specId = spec.specId;
      } else {
        if (leftOut.has(spec.key)) continue;
        // The same name made meanwhile (an approval tried again, or another draft) is that spec.
        const same = [...known.values()].find((one) => one.type === spec.type && (["en", "ar"] as CatalogLanguage[]).some((language) => spec.name[language] !== "" && tidy(one.name[language]).toLowerCase() === spec.name[language].toLowerCase()));
        const made = same ?? (await this.specs.create(workspaceId, { name: written(spec.name), type: spec.type }, userId));
        known.set(made.id, made);
        specId = made.id;
      }
      values.set(specId, { specId, text: spec.text && isWritten(spec.text) ? spec.text : null, number: spec.number ?? null, choiceId: "specId" in spec ? (spec.choiceId ?? null) : null });
    }
    if (proposal.specs.length > 0) product = await this.details.saveSpecValues(workspaceId, productId, { specs: [...values.values()] }, userId);
    return product;
  }

  /** Drafts as they are answered, each with the chat that asked for it. */
  private async answered(store: CatalogStore, rows: readonly DraftRow[]): Promise<ProductDraftDto[]> {
    const chats = await this.proposals.chatsOf(store.workspaceId, rows.map((row) => row.id));
    return Promise.all(rows.map((row) => this.toDto(store, row, chats.get(row.id) ?? null)));
  }

  private async toDto(store: CatalogStore, row: DraftRow, chatId: string | null): Promise<ProductDraftDto> {
    const decision = draftDecisionOf(row.decision);
    const proposal = decision === "open" ? proposalOf(row.proposal) : null;
    const product = proposal && row.productId ? await this.products.read(store, row.productId).catch(() => null) : null;
    const numbers = proposal && product ? numbersPlan(proposal, product.variants) : null;
    return {
      id: row.id,
      productId: row.productId,
      words: row.words,
      status: row.status as DraftStatus,
      error: row.error === null ? null : draftErrorOf(row.error),
      group: (row.groupKey as DraftGroup | null) ?? null,
      decision,
      proposal: proposal ? shown(proposal) : null,
      missing: proposal ? draftMissing(proposal, hasOf(product), store.languages) : [],
      product: product && numbers ? { title: product.title, price: numbers.price, stock: numbers.stock, saleEnds: numbers.saleEnds } : null,
      approves: proposal ? draftEffect(product) : null,
      chatId,
      credits: row.credits,
      createdAt: row.createdAt.toISOString(),
      finishedAt: row.finishedAt?.toISOString() ?? null,
    };
  }

  private async enqueue(run: DraftRun): Promise<void> {
    try {
      await this.queue.add("draft", { draftId: run.id, requestId: currentRequestId() }, { attempts: 1, removeOnComplete: true, removeOnFail: 50 });
    } catch (error) {
      await this.end(run, "failed", { error: "failed", credits: 0 });
      throw error;
    }
  }

  /** Records how a run ended. False when the draft was asked for differently while it ran: what it took is counted, and what it made is dropped. */
  private async end({ id, queuedAt }: DraftRun, status: "done" | "failed", data: { error?: DraftError; credits: number; proposal?: Prisma.InputJsonObject; decision?: "open"; model?: string; provider?: string }): Promise<boolean> {
    const { credits, ...rest } = data;
    const { count } = await this.prisma.productDraft.updateMany({ where: { id, queuedAt }, data: { status, finishedAt: this.clock.now(), error: null, ...rest, credits: { increment: credits } } });
    if (count > 0) return true;
    await this.prisma.productDraft.updateMany({ where: { id }, data: { credits: { increment: credits } } });
    this.logger.info({ event: CommerceEvent.draftSuperseded, draftId: id, credits }, "Product draft asked for differently while it was made: this run's result is dropped");
    return false;
  }

  /** Runs nobody is working on any more (their worker died) are ended, so their products are not held by them. */
  private async endLost(storeId: string): Promise<void> {
    const now = this.clock.now();
    const running = await this.prisma.productDraft.findMany({ where: { storeId, status: { in: [...DRAFT_RUNNING] } }, select: { id: true, status: true, queuedAt: true } });
    const lost = running.filter((row) => isLostDraft(row.status, row.queuedAt, now)).map((row) => row.id);
    if (lost.length === 0) return;
    await this.prisma.productDraft.updateMany({ where: { id: { in: lost }, status: { in: [...DRAFT_RUNNING] } }, data: { status: "failed", error: "failed", finishedAt: now } });
    this.logger.warn({ event: CommerceEvent.draftLost, storeId, draftIds: lost, minutes: DRAFT_STUCK_MINUTES }, "Product drafts lost by their worker");
  }
}
