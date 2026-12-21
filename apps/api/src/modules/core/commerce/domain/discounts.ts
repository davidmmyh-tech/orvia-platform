import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { STORE_COUNTRY, STORE_CURRENCY, STORE_MINOR_UNITS, textOf } from "./catalog-rules";
import { Catalogs } from "./catalogs";
import { CommerceEvent } from "./commerce.events";
import { amountOf, runningWhere, bestOf, DISCOUNT_BOUNDS, type DiscountCopy, type DiscountLine, type DiscountRule, isCode, meetsMinimum, normalCode, stateOf, windowOf } from "./discount-rules";
import type { CartCodeDto, CartDiscountDto, DiscountDto, DiscountInputDto, DiscountsDto } from "./discounts.dto";
import { refused } from "./errors";
import { addDays, dayOf, daysBetween, startOf, storeTimeZone } from "./sales-rules";
import { StoreCatalog } from "./store-catalog";

type Db = PrismaService | Prisma.TransactionClient;

const SELECT = {
  id: true, kind: true, code: true, name: true, valueKind: true, value: true, target: true, minimumSubtotal: true, usageLimit: true, used: true, oncePerShopper: true, startsAt: true, endsAt: true, endedAt: true, createdAt: true,
  products: { select: { product: { select: { id: true, title: true } } } },
} as const satisfies Prisma.DiscountSelect;
type Row = Prisma.DiscountGetPayload<{ select: typeof SELECT }>;

const ruleOf = (row: Row): DiscountRule & { row: Row } => ({ id: row.id, kind: row.kind, valueKind: row.valueKind, value: row.value, target: row.target, productIds: row.products.map((item) => item.product.id), minimumSubtotal: row.minimumSubtotal, row });
const running = (storeId: string, now: Date) => runningWhere(storeId, now) satisfies Prisma.DiscountWhereInput;
const usable = (row: Pick<Row, "usageLimit" | "used">) => row.usageLimit === null || row.used < row.usageLimit;

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Discount not found");
const unknownCode = () => new AppException(ErrorCode.discount_code_unknown, HttpStatus.CONFLICT, "No discount the store runs now has this code", [{ field: "code", rule: "unknown" }]);

/** What an order is priced with: the discount that applies and what it takes off, and the code's own state. */
export interface CartPricing {
  best: { rule: DiscountRule & { row: Row }; amount: number } | null;
  code: CartCodeDto | null;
}

/**
 * A store's discounts (docs/features/commerce/discounts.md): the merchant's list and changes
 * (anyone in the workspace, owner 2026-12-20), what a cart is priced with, the use an order takes
 * (counted when it is placed, so two shoppers cannot both take the last one) and gives back, and
 * the sweep that tells the store's pages when one starts or ends.
 */
@Injectable()
export class Discounts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly storeCatalog: StoreCatalog,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Discounts.name);
  }

  async list(workspaceId: string): Promise<DiscountsDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const zone = storeTimeZone(STORE_COUNTRY);
    const now = this.clock.now();
    const rows = await this.prisma.discount.findMany({ where: { storeId: store.id }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], select: SELECT });
    return {
      items: rows.map((row) => this.toDto(row, zone, now)),
      currency: STORE_CURRENCY,
      minorUnits: STORE_MINOR_UNITS,
      today: dayOf(now, zone),
      canAdd: rows.length < DISCOUNT_BOUNDS.perStore,
    };
  }

  async create(workspaceId: string, input: DiscountInputDto, actorId: string): Promise<DiscountDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const zone = storeTimeZone(STORE_COUNTRY);
    const now = this.clock.now();
    if ((await this.prisma.discount.count({ where: { storeId: store.id } })) >= DISCOUNT_BOUNDS.perStore) throw refused([{ field: "discounts", rule: "too_many" }]);
    const fields = await this.read(store, input, zone, now, null);
    const row = await this.saving(() =>
      this.prisma.$transaction(async (tx) => {
        const made = await tx.discount.create({ data: { storeId: store.id, ...fields.data, createdAt: now, updatedAt: now, products: { create: fields.productIds.map((productId) => ({ productId })) } }, select: SELECT });
        await this.audit.record({ actor: userActor(actorId), action: AuditAction.discountCreated, target: { type: AuditTarget.discount, id: made.id }, after: auditOf(made) }, tx);
        return made;
      }),
    );
    this.logger.info({ event: CommerceEvent.discountSaved, storeId: store.id, discountId: row.id }, "Discount added");
    await this.pagesFollow(workspaceId);
    return this.toDto(row, zone, now);
  }

  async update(workspaceId: string, discountId: string, input: DiscountInputDto, actorId: string): Promise<DiscountDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const zone = storeTimeZone(STORE_COUNTRY);
    const now = this.clock.now();
    const before = await this.prisma.discount.findFirst({ where: { id: discountId, storeId: store.id }, select: SELECT });
    if (!before) throw notFound();
    if (stateOf(before, now) === "ended") throw new AppException(ErrorCode.discount_ended, HttpStatus.CONFLICT, "An ended discount is not changed");
    const fields = await this.read(store, input, zone, now, before);
    const row = await this.saving(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.discountProduct.deleteMany({ where: { discountId } });
        // A start or an end that moves is told to the pages again.
        const moved = { ...(fields.data.startsAt.getTime() !== before.startsAt.getTime() ? { startSeenAt: null } : {}), ...(fields.data.endsAt?.getTime() !== before.endsAt?.getTime() ? { endSeenAt: null } : {}) };
        const saved = await tx.discount.update({ where: { id: discountId }, data: { ...fields.data, ...moved, updatedAt: now, products: { create: fields.productIds.map((productId) => ({ productId })) } }, select: SELECT });
        await this.audit.record({ actor: userActor(actorId), action: AuditAction.discountSaved, target: { type: AuditTarget.discount, id: discountId }, before: auditOf(before), after: auditOf(saved) }, tx);
        return saved;
      }),
    );
    this.logger.info({ event: CommerceEvent.discountSaved, storeId: store.id, discountId }, "Discount changed");
    await this.pagesFollow(workspaceId);
    return this.toDto(row, zone, now);
  }

  /** Ends it now. Orders that used it keep it; nothing is deleted. Ending one that has ended changes nothing. */
  async end(workspaceId: string, discountId: string, actorId: string): Promise<DiscountDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const zone = storeTimeZone(STORE_COUNTRY);
    const now = this.clock.now();
    const before = await this.prisma.discount.findFirst({ where: { id: discountId, storeId: store.id }, select: SELECT });
    if (!before) throw notFound();
    if (stateOf(before, now) === "ended") return this.toDto(before, zone, now);
    const row = await this.prisma.$transaction(async (tx) => {
      const ended = await tx.discount.update({ where: { id: discountId }, data: { endedAt: now, endSeenAt: now, updatedAt: now }, select: SELECT });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.discountEnded, target: { type: AuditTarget.discount, id: discountId }, before: { state: stateOf(before, now) }, after: { state: "ended" } }, tx);
      return ended;
    });
    this.logger.info({ event: CommerceEvent.discountEnded, storeId: store.id, discountId }, "Discount ended by hand");
    await this.pagesFollow(workspaceId);
    return this.toDto(row, zone, now);
  }

  /** The discounts a custom page's banners name (sites/custom-pages.md), as they stand at `now`. A code is shown: the merchant put it on the page. */
  async onPage(storeId: string, ids: readonly string[], now: Date) {
    if (ids.length === 0) return [];
    const rows = await this.prisma.discount.findMany({ where: { storeId, id: { in: [...ids] } }, select: SELECT });
    return rows.map((row) => {
      const state = stateOf(row, now);
      return { id: row.id, code: row.code, name: textOf(row.name), valueKind: row.valueKind, value: row.value, minimumSubtotal: row.minimumSubtotal, state: state === "active" || state === "scheduled" ? state : ("over" as const), endsAt: row.endsAt?.toISOString() ?? null };
    });
  }

  /** A code a shopper typed, checked before it goes in their cart. Answers it as it is kept. */
  async checkCode(storeId: string, typed: string): Promise<string> {
    const code = normalCode(typed);
    if (!isCode(code)) throw unknownCode();
    const row = await this.prisma.discount.findFirst({ where: { ...running(storeId, this.clock.now()), kind: "code", code }, select: { usageLimit: true, used: true } });
    if (!row) {
      this.logger.info({ event: CommerceEvent.discountRefused, storeId, reason: "unknown" }, "A code no running discount has was typed");
      throw unknownCode();
    }
    if (!usable(row)) throw usedUp();
    return code;
  }

  /**
   * What a cart is priced with: the automatic discounts that run now and the cart's code, the one
   * that saves the most applied (owner, 2026-12-20), and what the code's state is. A code whose
   * shopper already used it once is left out at placing (`except`).
   */
  async price(storeId: string, lines: readonly DiscountLine[], subtotal: number, code: string | null, db: Db = this.prisma, except: ReadonlySet<string> = new Set()): Promise<CartPricing> {
    const now = this.clock.now();
    const rows = await db.discount.findMany({ where: { ...running(storeId, now), OR: [{ kind: "automatic" }, ...(code ? [{ kind: "code" as const, code }] : [])] }, select: SELECT, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    const rules = rows.filter((row) => usable(row) && !except.has(row.id)).map(ruleOf);
    const best = bestOf(rules, lines, subtotal);
    if (!code) return { best, code: null };
    const own = rules.find((rule) => rule.kind === "code");
    const spent = rows.some((row) => row.kind === "code" && !usable(row));
    const state: CartCodeDto["state"] = !own ? (spent ? "used_up" : "unavailable") : best?.rule.id === own.id ? "applied" : !meetsMinimum(own, subtotal) ? "minimum" : amountOf(own, lines, subtotal) === 0 ? "no_products" : "beaten";
    return { best, code: { code, state, minimumSubtotal: own?.minimumSubtotal ?? null } };
  }

  /**
   * Takes one use of the discount an order is placed with, in its transaction: the count moves only
   * while uses are left, so the last one goes to one order; a code once per shopper is refused to a
   * phone that used it (`discount_already_used`).
   */
  async use(tx: Prisma.TransactionClient, rule: DiscountRule & { row: Row }, orderId: string, phone: string, now: Date): Promise<void> {
    const taken = await tx.$executeRaw`UPDATE discounts SET used = used + 1 WHERE id = ${rule.id}::uuid AND (usage_limit IS NULL OR used < usage_limit)`;
    if (taken === 0) throw usedUp();
    try {
      await tx.discountUse.create({ data: { discountId: rule.id, orderId, shopperKey: rule.row.oncePerShopper ? phone : null, at: now } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw alreadyUsed();
      throw error;
    }
  }

  /** The discounts this phone already used once and may not again. */
  async usedBy(storeId: string, phone: string, db: Db = this.prisma): Promise<Set<string>> {
    const uses = await db.discountUse.findMany({ where: { shopperKey: phone, discount: { storeId, oncePerShopper: true } }, select: { discountId: true } });
    return new Set(uses.map((use) => use.discountId));
  }

  /** An order declined or cancelled before it shipped gives its use back (owner, 2026-12-20). */
  async giveBack(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
    const use = await tx.discountUse.findUnique({ where: { orderId }, select: { id: true, discountId: true } });
    if (!use) return;
    await tx.discountUse.delete({ where: { id: use.id } });
    await tx.$executeRaw`UPDATE discounts SET used = greatest(used - 1, 0) WHERE id = ${use.discountId}::uuid`;
  }

  /**
   * The worker's round: each automatic discount on products that started or ended since the last
   * round has its store's pages drawn again, so a cached page never shows a price that is over.
   * Others change no page and are only marked.
   */
  async sweep(): Promise<number> {
    const now = this.clock.now();
    const [started, ended] = await Promise.all([
      this.prisma.discount.findMany({ where: { startsAt: { lte: now }, startSeenAt: null }, select: { id: true, kind: true, target: true, store: { select: { workspaceId: true } } } }),
      this.prisma.discount.findMany({ where: { endSeenAt: null, OR: [{ endsAt: { lte: now } }, { endedAt: { not: null } }] }, select: { id: true, kind: true, target: true, store: { select: { workspaceId: true } } } }),
    ]);
    if (started.length > 0) await this.prisma.discount.updateMany({ where: { id: { in: started.map((row) => row.id) } }, data: { startSeenAt: now } });
    if (ended.length > 0) await this.prisma.discount.updateMany({ where: { id: { in: ended.map((row) => row.id) } }, data: { endSeenAt: now } });
    const workspaces = new Set([...started, ...ended].map((row) => row.store.workspaceId));
    for (const workspaceId of workspaces) await this.storeCatalog.changed(workspaceId);
    if (started.length + ended.length > 0) this.logger.info({ event: CommerceEvent.discountsSwept, started: started.length, ended: ended.length, stores: workspaces.size }, "Discounts that started or ended were told to their stores");
    return workspaces.size;
  }

  /** What an order keeps of the discount it used. */
  copyOf(rule: DiscountRule & { row: Row }): DiscountCopy {
    return { id: rule.id, kind: rule.kind, code: rule.row.code, name: textOf(rule.row.name), valueKind: rule.valueKind, value: rule.value, target: rule.target, productIds: [...rule.productIds] };
  }

  /** The discount as the cart shows it. */
  cartDiscountOf(best: NonNullable<CartPricing["best"]>): CartDiscountDto {
    return { kind: best.rule.kind, code: best.rule.row.code, name: textOf(best.rule.row.name), amount: best.amount };
  }

  /** The person's input, checked and turned into what is stored. */
  private async read(store: { id: string }, input: DiscountInputDto, zone: string, now: Date, before: Row | null) {
    const problems: { field: string; rule: string }[] = [];
    const code = input.kind === "code" ? normalCode(input.code ?? "") : null;
    if (code !== null && !isCode(code)) problems.push({ field: "code", rule: code === "" ? "required" : "invalid" });
    const name = { en: (input.name.en ?? "").trim(), ar: (input.name.ar ?? "").trim() };
    if (input.kind === "automatic" && !name.en && !name.ar) problems.push({ field: "name", rule: "required" });
    if (input.valueKind === "percent" && input.value > DISCOUNT_BOUNDS.percentMax) problems.push({ field: "value", rule: "too_large" });
    const productIds = input.target === "products" ? [...new Set(input.productIds ?? [])] : [];
    if (input.target === "products") {
      if (productIds.length === 0) problems.push({ field: "productIds", rule: "required" });
      else if ((await this.prisma.product.count({ where: { storeId: store.id, id: { in: productIds }, archivedAt: null } })) !== productIds.length) problems.push({ field: "productIds", rule: "unknown" });
    }
    if (input.oncePerShopper && input.kind !== "code") problems.push({ field: "oncePerShopper", rule: "codes_only" });

    // A start that has passed is kept on an edit; the days then count from its day.
    const startsOn = input.startsOn ?? null;
    const days = input.days ?? null;
    let window: { startsAt: Date; endsAt: Date | null } | null;
    if (before && startsOn === null && before.startsAt <= now) window = { startsAt: before.startsAt, endsAt: days === null ? null : startOf(addDays(dayOf(before.startsAt, zone), days), zone) };
    else window = windowOf(now, zone, startsOn, days);
    if (!window) problems.push({ field: "startsOn", rule: "past" });
    else if (window.endsAt !== null && window.endsAt <= now) problems.push({ field: "days", rule: "past" });
    if (problems.length > 0 || !window) throw refused(problems);

    return {
      productIds,
      data: {
        kind: input.kind,
        code,
        name,
        valueKind: input.valueKind,
        value: input.value,
        target: input.target,
        minimumSubtotal: input.minimumSubtotal ?? null,
        usageLimit: input.usageLimit ?? null,
        oncePerShopper: input.kind === "code" && (input.oncePerShopper ?? false),
        startsAt: window.startsAt,
        endsAt: window.endsAt,
      },
    };
  }

  /** A code another discount of the store has is refused under its field. */
  private async saving<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AppException(ErrorCode.discount_code_taken, HttpStatus.CONFLICT, "Another discount of the store has this code", [{ field: "code", rule: "taken" }]);
      throw error;
    }
  }

  /** The store's pages are drawn again, at once: a product's price may show the discount, and a custom page's banner any of them. */
  private async pagesFollow(workspaceId: string): Promise<void> {
    await this.storeCatalog.changed(workspaceId);
  }

  private toDto(row: Row, zone: string, now: Date): DiscountDto {
    const startsOn = dayOf(row.startsAt, zone);
    return {
      id: row.id,
      kind: row.kind,
      code: row.code,
      name: textOf(row.name),
      valueKind: row.valueKind,
      value: row.value,
      target: row.target,
      products: row.products.map((item) => ({ id: item.product.id, title: textOf(item.product.title) })),
      minimumSubtotal: row.minimumSubtotal,
      usageLimit: row.usageLimit,
      used: row.used,
      oncePerShopper: row.oncePerShopper,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt?.toISOString() ?? null,
      endedAt: row.endedAt?.toISOString() ?? null,
      startsOn,
      days: row.endsAt ? daysBetween(startsOn, dayOf(row.endsAt, zone)) : null,
      state: stateOf(row, now),
    };
  }
}

export const usedUp = () => new AppException(ErrorCode.discount_used_up, HttpStatus.CONFLICT, "The discount has no uses left", [{ field: "code", rule: "used_up" }]);
export const alreadyUsed = () => new AppException(ErrorCode.discount_already_used, HttpStatus.CONFLICT, "This shopper used the code before", [{ field: "code", rule: "already_used" }]);
const auditOf = (row: Row) => ({ kind: row.kind, code: row.code, valueKind: row.valueKind, value: row.value, target: row.target, products: row.products.length, minimumSubtotal: row.minimumSubtotal, usageLimit: row.usageLimit, oncePerShopper: row.oncePerShopper, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt?.toISOString() ?? null });
