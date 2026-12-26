import { CACHE_MANAGER } from "@nestjs/cache-manager";
import { Inject, Injectable } from "@nestjs/common";
import { CURRENCY, type Limit, localPackages, type PackageCard, type PricingText } from "@orvistra/content";
import type { Cache } from "cache-manager";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import type { PackageStatus } from "@/generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { PAYMENT_ADAPTERS, type PaymentAdapters } from "@/infra/providers/payments/payment-provider.port";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { LandingRefreshes } from "@/modules/core/content/content.module";
import { DEFAULT_BASE_STORAGE_MB, FREE_ACCOUNT_SETTING_ID, FREE_USERS, NO_PLAN_WORKSPACES, STORAGE_SETTING_ID } from "@/modules/core/entitlements/entitlements.module";
import { ADD_ON_SETTING_ID, betterDeal, type DealContents, firstLineRefusal, LINE_TERMS_SELECT, lineTerms, lineTotal, lineUnavailable, MAX_CREDIT_BLOCKS, MAX_FIRST_SLOTS, packageUnavailable, renewalTotal, toBetterDealDto, withExtras } from "@/modules/core/billing/billing.module";
import { invalidFields, keyTaken, notPublishable, orderChanged, packageNotFound, versionConflict, wrongStatus } from "./errors";
import type { ArchivePackageDto, CreatePackageDto, LimitsDto, PackageDto, PackageQuoteDto, PackageQuoteQueryDto, PricingTextDto, PublicExtrasDto, PublicLimitDto, PublicPackagesDto, SetCardDto, SetPricesDto, SetPricingTextDto, UpdatePackageDto, VatNoteDto } from "./package.dto";
import {
  changedPrices,
  contentProblems,
  emptyCard,
  VAT_NOTE_ID,
  emptyLimits,
  flatten,
  LIMIT_KEYS,
  type LocalizedText,
  missingForPublish,
  newlyMissing,
  type PackageContent,
  packageKind,
  pricingTextProblems,
  sortPrices,
  storedLimits,
  type StoredLimit,
  type StoredLimits,
  toStoredLimit,
} from "./package-rules";
import { PackagesEvent } from "./packages.events";

/** Cache of GET /v1/packages. Cleared on every change the public can see. */
// The number changes with the answer's shape, so a copy cached before a deploy is never answered after it.
export const PUBLIC_PACKAGES_CACHE_KEY = "packages:public:4";
const PUBLIC_CACHE_TTL_MS = 60_000;
/** What of the public list is cached: everything a package change clears. */
type PublicSection = Omit<PublicPackagesDto, "subscriptionsOpen">;

const include = {
  replacement: { select: { id: true, key: true } },
  versions: { orderBy: { version: "desc" }, include: { prices: true } },
} satisfies Prisma.PackageInclude;

type PackageRow = Prisma.PackageGetPayload<{ include: typeof include }>;
type VersionRow = PackageRow["versions"][number];
type Tx = Prisma.TransactionClient;

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/** What a package sells (its version) and shows (its card, kept on the package). */
function contentOf(version: VersionRow, card: unknown): PackageContent {
  return {
    name: version.name as LocalizedText,
    description: version.description as LocalizedText,
    limits: storedLimits(version.limits),
    rollover: { enabled: version.rolloverEnabled, cap: version.rolloverCap },
    websitesCovered: version.websitesCovered,
    includesMarketing: version.includesMarketing,
    includesOwnDomain: version.includesOwnDomain,
    customDesigns: version.customDesigns,
    prices: sortPrices(version.prices.map(({ period, amount }) => ({ period, amount }))),
    card: card as PackageCard,
  };
}

const versionData = (content: PackageContent) => ({
  name: content.name,
  description: content.description,
  limits: content.limits as Prisma.InputJsonValue,
  rolloverEnabled: content.rollover.enabled,
  rolloverCap: content.rollover.enabled ? content.rollover.cap : null,
  websitesCovered: content.websitesCovered,
  includesMarketing: content.includesMarketing,
  includesOwnDomain: content.includesOwnDomain,
  customDesigns: content.customDesigns,
});

const priceRows = (content: PackageContent) => content.prices.map((p) => ({ ...p, currency: CURRENCY }));

const limitDto = (limit: StoredLimit | null) => (limit === null ? null : { unlimited: limit.unlimited, max: limit.unlimited ? null : limit.max });
const publicLimit = (limit: StoredLimit | null): PublicLimitDto => (limit?.unlimited ? { unlimited: true } : { unlimited: false, max: limit?.max ?? 0 });

/** A public limit as the rules read it. */
const limitOf = ({ unlimited, max }: PublicLimitDto): Limit => (unlimited ? { unlimited: true } : { unlimited: false, max: max ?? 0 });

/** What a listed package gives, for the better-deal hint. */
const contentsOf = (pkg: PublicPackagesDto["packages"][number]): DealContents => ({
  includesMarketing: pkg.includesMarketing,
  includesOwnDomain: pkg.includesOwnDomain,
  websites: pkg.websitesCovered,
  customDesigns: pkg.customDesigns,
  users: limitOf(pkg.limits.users),
  workspaces: limitOf(pkg.limits.workspaces),
  aiCredits: limitOf(pkg.limits.aiCredits),
  storageMb: limitOf(pkg.limits.storageMb),
  rollover: pkg.rollover,
});

/**
 * Packages, their prices and landing cards, and the pricing section's text
 * (docs/features/billing/packages-and-prices.md): everything the landing's pricing shows.
 */
@Injectable()
export class Packages {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
    private readonly refreshes: LandingRefreshes,
    private readonly logger: PinoLogger,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly flags: FeatureFlags,
    @Inject(PAYMENT_ADAPTERS) private readonly adapters: PaymentAdapters,
  ) {
    this.logger.setContext(Packages.name);
  }

  async list(): Promise<PackageDto[]> {
    const rows = await this.prisma.package.findMany({ include, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    return this.toDtos(rows);
  }

  async get(packageId: string): Promise<PackageDto> {
    const row = await this.prisma.package.findUnique({ where: { id: packageId }, include });
    if (!row) throw packageNotFound();
    return (await this.toDtos([row]))[0]!;
  }

  async create(body: CreatePackageDto, actorId: string): Promise<PackageDto> {
    if (!body.name.en.trim() || !body.name.ar.trim()) {
      throw invalidFields([!body.name.en.trim() && "name.en", !body.name.ar.trim() && "name.ar"].filter(Boolean).map((field) => ({ field: field as string, rule: "required" })));
    }
    const now = this.clock.now();
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const last = await tx.package.aggregate({ _max: { sortOrder: true } });
        const row = await tx.package.create({
          data: {
            key: body.key,
            sortOrder: (last._max.sortOrder ?? -1) + 1,
            card: emptyCard(),
            createdAt: now,
            versions: {
              create: {
                version: 1,
                ...versionData({ name: body.name, description: { en: "", ar: "" }, limits: emptyLimits(), rollover: { enabled: false, cap: null }, websitesCovered: 0, includesMarketing: true, includesOwnDomain: false, customDesigns: 0, prices: [], card: emptyCard() }),
                createdAt: now,
                createdById: actorId,
              },
            },
          },
        });
        await this.audit.record(
          { actor: staffActor(actorId), action: AuditAction.packageCreated, target: { type: AuditTarget.package, id: row.id }, after: { key: row.key, status: "draft" } },
          tx,
        );
        return row;
      });
      this.logger.info({ event: PackagesEvent.created, actorId, packageId: created.id }, "Package created");
      return this.get(created.id);
    } catch (error) {
      if (isUniqueViolation(error)) throw keyTaken();
      throw error;
    }
  }

  /** Details, limits, rollover and the websites covered. */
  update(packageId: string, body: UpdatePackageDto, actorId: string): Promise<PackageDto> {
    return this.save(packageId, body.revision, actorId, (before) => {
      const limits = body.limits
        ? (Object.fromEntries(LIMIT_KEYS.map((key) => [key, toStoredLimit((body.limits as LimitsDto)[key])])) as StoredLimits)
        : before.limits;
      const after: PackageContent = {
        ...before,
        name: body.name ? { en: body.name.en, ar: body.name.ar } : before.name,
        description: body.description ? { en: body.description.en, ar: body.description.ar } : before.description,
        limits,
        rollover: body.rollover ? { enabled: body.rollover.enabled, cap: body.rollover.enabled ? body.rollover.cap : null } : before.rollover,
        websitesCovered: body.websitesCovered ?? before.websitesCovered,
        includesMarketing: body.includesMarketing ?? before.includesMarketing,
        includesOwnDomain: body.includesOwnDomain ?? before.includesOwnDomain,
        customDesigns: body.customDesigns ?? before.customDesigns,
      };
      const changed = (["name", "description", "limits", "rollover", "websitesCovered", "includesMarketing", "includesOwnDomain", "customDesigns"] as const).filter((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]));
      return {
        after,
        action: AuditAction.packageUpdated,
        before: Object.fromEntries(changed.map((field) => [field, before[field]])),
        changes: Object.fromEntries(changed.map((field) => [field, after[field]])),
      };
    });
  }

  /** Every price of the package. */
  setPrices(packageId: string, body: SetPricesDto, actorId: string): Promise<PackageDto> {
    return this.save(packageId, body.revision, actorId, (before) => {
      const after: PackageContent = { ...before, prices: sortPrices(body.prices.map(({ period, amount }) => ({ period, amount }))) };
      const changed = changedPrices(before.prices, after.prices);
      return { after, action: AuditAction.packagePricesChanged, before: { prices: changed.before }, changes: { prices: changed.after } };
    });
  }

  /**
   * The landing card. Display copy, not what is sold: saved in place, never a new version.
   * An active package cannot lose what publishing needs (a feature, the button text).
   */
  async setCard(packageId: string, body: SetCardDto, actorId: string): Promise<PackageDto> {
    const card: PackageCard = { features: body.card.features.map(({ en, ar }) => ({ en, ar })), cta: { en: body.card.cta.en, ar: body.card.cta.ar }, highlighted: body.card.highlighted };
    const status = await this.prisma.$transaction(async (tx) => {
      const { row, current } = await this.load(tx, packageId);
      if (row.revision !== body.revision) throw versionConflict();
      if (row.status === "archived") throw wrongStatus(row.status);
      const before = contentOf(current, row.card);
      if (row.status === "active") {
        const missing = newlyMissing(before, { ...before, card });
        if (missing.length) throw notPublishable(missing);
      }
      const { count } = await tx.package.updateMany({ where: { id: packageId, revision: body.revision }, data: { card, revision: { increment: 1 } } });
      if (count === 0) throw versionConflict();
      const flatBefore = flatten({ card: before.card });
      const flatAfter = flatten({ card });
      const changed = [...new Set([...Object.keys(flatBefore), ...Object.keys(flatAfter)])].filter((key) => flatBefore[key] !== flatAfter[key]);
      await this.audit.record(
        {
          actor: staffActor(actorId),
          action: AuditAction.packageCardUpdated,
          target: { type: AuditTarget.package, id: packageId },
          before: Object.fromEntries(changed.map((key) => [key, flatBefore[key] ?? null])),
          after: Object.fromEntries(changed.map((key) => [key, flatAfter[key] ?? null])),
        },
        tx,
      );
      return row.status;
    });
    this.logger.info({ event: PackagesEvent.cardSaved, actorId, packageId }, "Package card saved");
    if (status === "active") await this.afterPublicChange(actorId, packageId);
    return this.get(packageId);
  }

  async publish(packageId: string, actorId: string): Promise<PackageDto> {
    await this.prisma.$transaction(async (tx) => {
      const { row, current } = await this.load(tx, packageId);
      if (row.status !== "draft") throw wrongStatus(row.status);
      const missing = missingForPublish(contentOf(current, row.card));
      if (missing.length) throw notPublishable(missing);
      await this.setStatus(tx, row, "active", { publishedAt: this.clock.now() });
      await this.recordStatus(tx, actorId, packageId, AuditAction.packagePublished, row.status, "active");
    });
    await this.afterPublicChange(actorId, packageId);
    return this.get(packageId);
  }

  async archive(packageId: string, body: ArchivePackageDto, actorId: string): Promise<PackageDto> {
    await this.prisma.$transaction(async (tx) => {
      const { row } = await this.load(tx, packageId);
      if (row.status !== "active") throw wrongStatus(row.status);
      if (body.replacementId !== null) {
        const replacement = await tx.package.findUnique({ where: { id: body.replacementId }, select: { status: true } });
        if (body.replacementId === packageId || replacement?.status !== "active") throw invalidFields([{ field: "replacementId", rule: "invalid" }]);
      }
      await this.setStatus(tx, row, "archived", { archivedAt: this.clock.now(), replacementId: body.replacementId });
      await this.recordStatus(tx, actorId, packageId, AuditAction.packageArchived, row.status, "archived", { replacementId: body.replacementId });
    });
    await this.afterPublicChange(actorId, packageId);
    return this.get(packageId);
  }

  async restore(packageId: string, actorId: string): Promise<PackageDto> {
    await this.prisma.$transaction(async (tx) => {
      const { row } = await this.load(tx, packageId);
      if (row.status !== "archived") throw wrongStatus(row.status);
      await this.setStatus(tx, row, "active", { archivedAt: null, replacementId: null });
      await this.recordStatus(tx, actorId, packageId, AuditAction.packageRestored, row.status, "active");
    });
    await this.afterPublicChange(actorId, packageId);
    return this.get(packageId);
  }

  /** Drafts only: nothing refers to a package that was never published. */
  async remove(packageId: string, actorId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { row } = await this.load(tx, packageId);
      if (row.status !== "draft") throw wrongStatus(row.status);
      await tx.package.delete({ where: { id: packageId } });
      await this.audit.record({ actor: staffActor(actorId), action: AuditAction.packageDeleted, target: { type: AuditTarget.package, id: packageId }, before: { key: row.key, status: "draft" } }, tx);
    });
    this.logger.info({ event: PackagesEvent.deleted, actorId, packageId }, "Package deleted");
  }

  async reorder(packageIds: string[], actorId: string): Promise<PackageDto[]> {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.package.findMany({ select: { id: true, key: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
      const ids = new Set(packageIds);
      if (ids.size !== packageIds.length || rows.length !== packageIds.length || rows.some((row) => !ids.has(row.id))) throw orderChanged();
      for (const [index, id] of packageIds.entries()) await tx.package.update({ where: { id }, data: { sortOrder: index } });
      const keyOf = new Map(rows.map((row) => [row.id, row.key]));
      await this.audit.record(
        {
          actor: staffActor(actorId),
          action: AuditAction.packagesReordered,
          target: { type: AuditTarget.packageOrder, id: "packages" },
          before: { order: rows.map((row) => row.key).join(",") },
          after: { order: packageIds.map((id) => keyOf.get(id) ?? id).join(",") },
        },
        tx,
      );
    });
    this.logger.info({ event: PackagesEvent.reordered, actorId }, "Packages reordered");
    await this.afterPublicChange(actorId, null);
    return this.list();
  }

  /** What prices include: one note, the one row (VAT_NOTE_ID). */
  async vatNote(): Promise<VatNoteDto> {
    const row = await this.prisma.vatNote.findUnique({ where: { id: VAT_NOTE_ID } });
    return { note: (row?.note as LocalizedText | undefined) ?? null };
  }

  async setVatNote(body: VatNoteDto, actorId: string): Promise<VatNoteDto> {
    const before = (await this.vatNote()).note;
    const next = body.note ? { en: body.note.en, ar: body.note.ar } : null;
    if (JSON.stringify(before) === JSON.stringify(next)) return { note: before };
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      if (next) await tx.vatNote.upsert({ where: { id: VAT_NOTE_ID }, create: { id: VAT_NOTE_ID, note: next, updatedAt: now, updatedById: actorId }, update: { note: next, updatedAt: now, updatedById: actorId } });
      else await tx.vatNote.deleteMany({ where: { id: VAT_NOTE_ID } });
      await this.audit.record(
        { actor: staffActor(actorId), action: AuditAction.vatNoteUpdated, target: { type: AuditTarget.vatNote, id: VAT_NOTE_ID }, before: flatten({ note: before }), after: flatten({ note: next }) },
        tx,
      );
    });
    this.logger.info({ event: PackagesEvent.vatNoteSaved, actorId }, "VAT note saved");
    await this.afterPublicChange(actorId, null);
    return this.vatNote();
  }

  async pricingText(): Promise<PricingTextDto> {
    const row = await this.prisma.pricingText.findUnique({ where: { id: "landing" } });
    if (!row) return { text: null, updatedAt: null, updatedBy: null };
    const staff = row.updatedById ? await this.prisma.staffUser.findUnique({ where: { id: row.updatedById }, select: { displayName: true } }) : null;
    return { text: row.text as Record<string, unknown>, updatedAt: row.updatedAt.toISOString(), updatedBy: staff?.displayName ?? null };
  }

  /** The pricing section's own text, live at once. */
  async setPricingText(body: SetPricingTextDto, actorId: string): Promise<PricingTextDto> {
    const { text, problems } = pricingTextProblems(body.text);
    if (!text) throw invalidFields(problems.map((p) => ({ ...p, field: `text.${p.field}` })));
    const before = (await this.prisma.pricingText.findUnique({ where: { id: "landing" } }))?.text as PricingText | undefined;
    const flatBefore = before ? flatten(before) : {};
    const flatAfter = flatten(text);
    const changed = Object.keys(flatAfter).filter((key) => flatBefore[key] !== flatAfter[key]);
    if (changed.length === 0) return this.pricingText();

    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      await tx.pricingText.upsert({ where: { id: "landing" }, create: { id: "landing", text, updatedAt: now, updatedById: actorId }, update: { text, updatedAt: now, updatedById: actorId } });
      await this.audit.record(
        {
          actor: staffActor(actorId),
          action: AuditAction.pricingTextUpdated,
          target: { type: AuditTarget.pricingText, id: "landing" },
          before: Object.fromEntries(changed.map((key) => [key, flatBefore[key] ?? null])),
          after: Object.fromEntries(changed.map((key) => [key, flatAfter[key] ?? null])),
        },
        tx,
      );
    });
    this.logger.info({ event: PackagesEvent.pricingTextSaved, actorId }, "Pricing text saved");
    await this.afterPublicChange(actorId, null);
    return this.pricingText();
  }

  /**
   * The repo's section text (@orvistra/content), when none exists yet: `content:seed`, like the CMS
   * entries. Never touches a saved text. No landing refresh: it shows the same words.
   */
  async seedPricingText(): Promise<boolean> {
    const { text } = pricingTextProblems(localPackages.text);
    if (!text) throw new Error("The repo's pricing text is incomplete");
    const { count } = await this.prisma.pricingText.createMany({ data: { id: "landing", text, updatedAt: this.clock.now() }, skipDuplicates: true });
    await this.cache.del(PUBLIC_PACKAGES_CACHE_KEY);
    return count > 0;
  }

  /** The section's text and active packages at their current version, for the landing and (part C) the dashboard. */
  async publicList(): Promise<PublicPackagesDto> {
    // Asked each time, never cached with the list: the flag changes with no package change.
    const subscriptionsOpen = this.adapters.active !== null && (await this.flags.isEnabled("customer_subscriptions"));
    const [section, linesOpen, sitesOpen] = await Promise.all([this.publicSection(), this.flags.isEnabled("add_ons"), this.flags.isEnabled("sites")]);
    const packages = section.packages.map((pkg) => ({ ...pkg, extras: linesOpen ? { ...pkg.extras, websites: sitesOpen ? pkg.extras.websites : null } : { workspaces: null, websites: null, aiCredits: null } }));
    return { ...section, packages, subscriptionsOpen };
  }

  /**
   * What a package and the extras chosen on its card cost for one period (renewing-lines.md): the
   * landing shows it as the visitor picks. The same prices and sums a first purchase is charged by;
   * that purchase is quoted again for its account before anything is paid.
   */
  async publicQuote(key: string, { period, workspaces = 0, websites = 0, creditBlocks = 0 }: PackageQuoteQueryDto): Promise<PackageQuoteDto> {
    const { packages } = await this.publicList();
    const pkg = packages.find((each) => each.key === key);
    const price = pkg?.prices.find((each) => each.period === period);
    if (!pkg || !price) throw packageUnavailable();
    const { extras } = pkg;
    if ((workspaces > 0 && !extras.workspaces) || (websites > 0 && !extras.websites) || (creditBlocks > 0 && !extras.aiCredits)) throw lineUnavailable("not_sold");
    const each = { workspaces: extras.workspaces?.monthlyPrice ?? 0, websites: extras.websites?.monthlyPrice ?? 0, aiCredits: extras.aiCredits?.monthlyPrice ?? 0 };
    const credits = creditBlocks * (extras.aiCredits?.credits ?? 0);
    const total = renewalTotal(price.amount, [...Array<number>(workspaces).fill(each.workspaces), ...Array<number>(websites).fill(each.websites), ...Array<number>(creditBlocks).fill(each.aiCredits)], period);
    const offers = packages.flatMap((other) => {
      const cost = other.prices.find((cell) => cell.period === period);
      return cost ? [{ packageId: other.id, key: other.key, name: other.name, contents: contentsOf(other), amount: cost.amount }] : [];
    });
    return {
      packageId: pkg.id,
      packageKey: pkg.key,
      name: pkg.name,
      period,
      currency: price.currency,
      planAmount: price.amount,
      workspaces: { count: workspaces, amount: workspaces * lineTotal(each.workspaces, period) },
      websites: { count: websites, amount: websites * lineTotal(each.websites, period) },
      aiCredits: { blocks: creditBlocks, credits, amount: creditBlocks * lineTotal(each.aiCredits, period) },
      total,
      betterDeal: toBetterDealDto(betterDeal({ packageId: pkg.id, contents: withExtras(contentsOf(pkg), { workspaces, websites, credits }), total }, offers)),
    };
  }

  private async publicSection(): Promise<PublicSection> {
    const cached = await this.cache.get<PublicSection>(PUBLIC_PACKAGES_CACHE_KEY);
    if (cached) return cached;
    const rows = await this.prisma.package.findMany({ where: { status: "active" }, include, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    const text = await this.prisma.pricingText.findUnique({ where: { id: "landing" } });
    const [free, storage, lines] = await Promise.all([
      this.prisma.freeAccountSetting.findUnique({ where: { id: FREE_ACCOUNT_SETTING_ID }, select: { aiCredits: true } }),
      this.prisma.storageSetting.findUnique({ where: { id: STORAGE_SETTING_ID }, select: { baseStorageMb: true } }),
      this.prisma.addOnSetting.findUnique({ where: { id: ADD_ON_SETTING_ID }, select: LINE_TERMS_SELECT }),
    ]);
    const { prices: linePrices, creditBlockSize } = lineTerms(lines);
    /** What the package's card can add: what has a price, and adds to something the package has a bound on. */
    const extrasOf = (limits: StoredLimits): PublicExtrasDto => ({
      workspaces: linePrices.workspaces !== null && !firstLineRefusal(linePrices.workspaces, limits.workspaces?.unlimited ?? false) ? { monthlyPrice: linePrices.workspaces, max: MAX_FIRST_SLOTS } : null,
      websites: linePrices.websites !== null ? { monthlyPrice: linePrices.websites, max: MAX_FIRST_SLOTS } : null,
      aiCredits:
        linePrices.aiCredits !== null && creditBlockSize !== null && !firstLineRefusal(linePrices.aiCredits, limits.aiCredits?.unlimited ?? false) ? { monthlyPrice: linePrices.aiCredits, credits: creditBlockSize, max: MAX_CREDIT_BLOCKS } : null,
    });
    const result: PublicSection = {
      text: (text?.text as Record<string, unknown> | undefined) ?? null,
      packages: rows.map((row) => {
        const content = contentOf(this.currentOf(row), row.card);
        return {
          id: row.id,
          key: row.key,
          name: content.name,
          description: content.description,
          limits: { users: publicLimit(content.limits.users), workspaces: publicLimit(content.limits.workspaces), aiCredits: publicLimit(content.limits.aiCredits), storageMb: publicLimit(content.limits.storageMb) },
          rollover: content.rollover,
          websitesCovered: content.websitesCovered,
          includesMarketing: content.includesMarketing,
          includesOwnDomain: content.includesOwnDomain,
          customDesigns: content.customDesigns,
          kind: packageKind(content),
          prices: priceRows(content),
          extras: extrasOf(content.limits),
          card: content.card,
        };
      }),
      // What every account starts with, before any plan (free-account.md): the numbers only, the landing writes the words.
      free: { users: FREE_USERS, workspaces: NO_PLAN_WORKSPACES, aiCredits: free?.aiCredits ?? 0, storageMb: storage?.baseStorageMb ?? DEFAULT_BASE_STORAGE_MB },
      vatNote: (await this.vatNote()).note,
    };
    await this.cache.set(PUBLIC_PACKAGES_CACHE_KEY, result, PUBLIC_CACHE_TTL_MS);
    return result;
  }

  /**
   * One save of what a package sells. A draft's single version is changed in place; an active
   * package gets the next version, live at once. Archived packages are read-only until restored.
   */
  private async save(
    packageId: string,
    revision: number,
    actorId: string,
    change: (before: PackageContent) => { after: PackageContent; action: AuditAction; before: Record<string, unknown>; changes: Record<string, unknown> },
  ): Promise<PackageDto> {
    let status: PackageStatus;
    let version: number;
    try {
      ({ status, version } = await this.prisma.$transaction(async (tx) => {
        const { row, current } = await this.load(tx, packageId);
        if (row.revision !== revision) throw versionConflict();
        if (row.status === "archived") throw wrongStatus(row.status);
        const beforeContent = contentOf(current, row.card);
        const { after, action, before, changes } = change(beforeContent);
        const problems = contentProblems(after);
        if (problems.length) throw invalidFields(problems);
        // An active package stays sellable: a save cannot take away what publishing needs.
        if (row.status === "active") {
          const missing = newlyMissing(beforeContent, after);
          if (missing.length) throw notPublishable(missing);
        }

        const now = this.clock.now();
        let next = row.currentVersion;
        if (row.status === "draft") {
          await tx.packageVersion.update({ where: { id: current.id }, data: { ...versionData(after), createdAt: now, createdById: actorId } });
          await tx.packagePrice.deleteMany({ where: { versionId: current.id } });
          await tx.packagePrice.createMany({ data: priceRows(after).map((p) => ({ ...p, versionId: current.id })) });
        } else {
          next = row.currentVersion + 1;
          await tx.packageVersion.create({
            data: { packageId, version: next, ...versionData(after), createdAt: now, createdById: actorId, prices: { create: priceRows(after) } },
          });
        }
        const { count } = await tx.package.updateMany({ where: { id: packageId, revision }, data: { revision: { increment: 1 }, currentVersion: next } });
        if (count === 0) throw versionConflict();
        await this.audit.record(
          {
            actor: staffActor(actorId),
            action,
            target: { type: AuditTarget.package, id: packageId },
            before: { version: row.currentVersion, ...flatten(before) },
            after: { version: next, ...flatten(changes) },
          },
          tx,
        );
        return { status: row.status, version: next };
      }));
    } catch (error) {
      // Two saves at once: the second one's version number is taken.
      if (isUniqueViolation(error)) throw versionConflict();
      throw error;
    }

    this.logger.info({ event: status === "active" ? PackagesEvent.versionCreated : PackagesEvent.saved, actorId, packageId, version }, "Package saved");
    if (status === "active") await this.afterPublicChange(actorId, packageId);
    return this.get(packageId);
  }

  private async load(tx: Tx, packageId: string) {
    const row = await tx.package.findUnique({ where: { id: packageId } });
    if (!row) throw packageNotFound();
    const current = await tx.packageVersion.findUniqueOrThrow({ where: { packageId_version: { packageId, version: row.currentVersion } }, include: { prices: true } });
    return { row, current };
  }

  private async setStatus(tx: Tx, row: { id: string; status: PackageStatus }, status: PackageStatus, data: Prisma.PackageUncheckedUpdateManyInput) {
    const { count } = await tx.package.updateMany({ where: { id: row.id, status: row.status }, data: { ...data, status, revision: { increment: 1 } } });
    if (count === 0) throw versionConflict();
  }

  private async recordStatus(tx: Tx, actorId: string, packageId: string, action: AuditAction, from: PackageStatus, to: PackageStatus, extra: Record<string, unknown> = {}) {
    await this.audit.record({ actor: staffActor(actorId), action, target: { type: AuditTarget.package, id: packageId }, before: { status: from }, after: { status: to, ...flatten(extra) } }, tx);
    this.logger.info({ event: PackagesEvent.statusChanged, actorId, packageId, status: to }, "Package status changed");
  }

  /** Something the landing's pricing shows changed outside packages (the free start: its credits, the base storage): clear the cache, refresh the landing. */
  async refreshPublic(actorId: string): Promise<void> {
    await this.afterPublicChange(actorId, null);
  }

  /** The public read shows it at once, and the landing refreshes. */
  private async afterPublicChange(actorId: string, packageId: string | null): Promise<void> {
    await this.cache.del(PUBLIC_PACKAGES_CACHE_KEY);
    const refresh = await this.refreshes.request(actorId);
    this.logger.info({ event: PackagesEvent.landingRefreshQueued, actorId, packageId, refreshId: refresh.id }, "Landing refresh queued for packages");
  }

  private currentOf(row: PackageRow): VersionRow {
    const current = row.versions.find((v) => v.version === row.currentVersion);
    if (!current) throw new Error(`Package ${row.id} has no version ${String(row.currentVersion)}`);
    return current;
  }

  private async toDtos(rows: PackageRow[]): Promise<PackageDto[]> {
    const staffIds = [...new Set(rows.flatMap((row) => row.versions.map((v) => v.createdById).filter((id): id is string => id !== null)))];
    const staff = staffIds.length ? await this.prisma.staffUser.findMany({ where: { id: { in: staffIds } }, select: { id: true, displayName: true } }) : [];
    const nameOf = new Map(staff.map((s) => [s.id, s.displayName]));
    return rows.map((row) => {
      const content = contentOf(this.currentOf(row), row.card);
      return {
        id: row.id,
        key: row.key,
        status: row.status,
        sortOrder: row.sortOrder,
        revision: row.revision,
        currentVersion: row.currentVersion,
        createdAt: row.createdAt.toISOString(),
        publishedAt: row.publishedAt?.toISOString() ?? null,
        archivedAt: row.archivedAt?.toISOString() ?? null,
        replacement: row.replacement,
        name: content.name,
        description: content.description,
        limits: { users: limitDto(content.limits.users), workspaces: limitDto(content.limits.workspaces), aiCredits: limitDto(content.limits.aiCredits), storageMb: limitDto(content.limits.storageMb) },
        rollover: content.rollover,
        websitesCovered: content.websitesCovered,
        includesMarketing: content.includesMarketing,
        includesOwnDomain: content.includesOwnDomain,
        customDesigns: content.customDesigns,
        kind: packageKind(content),
        prices: priceRows(content),
        card: content.card,
        missing: missingForPublish(content),
        versions: row.versions.map((v) => ({ version: v.version, savedAt: v.createdAt.toISOString(), savedBy: v.createdById ? (nameOf.get(v.createdById) ?? null) : null })),
      };
    });
  }
}
