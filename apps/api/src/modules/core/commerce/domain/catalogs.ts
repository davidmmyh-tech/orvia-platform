import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { CatalogDto, CatalogNumbersDto, SaveCatalogDto } from "./catalog.dto";
import { CATALOG_LANGUAGES, type CatalogLanguage, isCurrency, minorUnits, suggestCurrency } from "./catalog-rules";
import { CommerceEvent } from "./commerce.events";
import { refused } from "./errors";
import type { StoreCatalogFacts } from "./product-rules";

/** The store a catalog request works in, with what the catalog's rules read from it. */
export interface CatalogStore extends StoreCatalogFacts {
  id: string;
  workspaceId: string;
  country: string | null;
  lowStock: number | null;
  /** The language a text with no language of its own is written in (a copy from the brief). */
  defaultLanguage: CatalogLanguage;
}

const FIELDS = { id: true, workspaceId: true, slug: true, country: true, languages: true, defaultLanguage: true, currency: true, lowStock: true, productTextInAll: true } as const;
type Db = PrismaService | Prisma.TransactionClient;

/**
 * A store's catalog as a whole (docs/features/commerce/catalog.md): which store a workspace's
 * catalog is, and the three settings every product reads: the one currency, the low-stock number
 * and whether a product is written in every language of the store.
 */
@Injectable()
export class Catalogs {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Catalogs.name);
  }

  /** The workspace's store, for every catalog read and change. A store with no address yet has no catalog: `store_not_set_up`. */
  async storeOf(workspaceId: string, db: Db = this.prisma): Promise<CatalogStore> {
    const store = await db.store.findUnique({ where: { workspaceId }, select: FIELDS });
    if (!store?.slug) throw new AppException(ErrorCode.store_not_set_up, HttpStatus.CONFLICT, "The store is not set up");
    const defaultLanguage: CatalogLanguage = store.defaultLanguage === "ar" ? "ar" : "en";
    const languages = [defaultLanguage, ...CATALOG_LANGUAGES.filter((language) => language !== defaultLanguage && store.languages.includes(language))];
    return { id: store.id, workspaceId, country: store.country, currency: store.currency, lowStock: store.lowStock, textInAll: store.productTextInAll, languages, defaultLanguage };
  }

  async get(workspaceId: string): Promise<Omit<CatalogDto, "canManage">> {
    const store = await this.storeOf(workspaceId);
    const [products, priced] = await Promise.all([this.prisma.product.count({ where: { storeId: store.id, archivedAt: null } }), this.priced(store.id)]);
    return {
      currency: store.currency,
      minorUnits: store.currency ? minorUnits(store.currency) : 2,
      suggestedCurrency: suggestCurrency(store.country),
      currencyOpen: !priced,
      lowStock: store.lowStock,
      textInAll: store.textInAll,
      languages: [...store.languages],
      products,
    };
  }

  /** A field left out stays. The currency is fixed once any product has a price: the numbers would mean something else. */
  async save(workspaceId: string, input: SaveCatalogDto, actorId: string): Promise<Omit<CatalogDto, "canManage">> {
    const store = await this.storeOf(workspaceId);
    const currency = input.currency?.toUpperCase();
    if (currency !== undefined && !isCurrency(currency)) throw refused([{ field: "currency", rule: "unknown" }]);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM stores WHERE id = ${store.id}::uuid FOR UPDATE`;
      if (currency !== undefined && currency !== store.currency && (await this.priced(store.id, tx))) throw refused([{ field: "currency", rule: "fixed" }]);
      const after = { currency: currency ?? store.currency, lowStock: input.lowStock === undefined ? store.lowStock : input.lowStock, textInAll: input.textInAll ?? store.textInAll };
      await tx.store.update({ where: { id: store.id }, data: { currency: after.currency, lowStock: after.lowStock, productTextInAll: after.textInAll, updatedAt: this.clock.now() } });
      await this.audit.record(
        { actor: userActor(actorId), action: AuditAction.catalogSettingsChanged, target: { type: AuditTarget.store, id: store.id }, before: { currency: store.currency, lowStock: store.lowStock, textInAll: store.textInAll }, after: { ...after, workspaceId } },
        tx,
      );
    });
    this.logger.info({ event: CommerceEvent.catalogSaved, workspaceId, storeId: store.id, actorId }, "Catalog settings saved");
    return this.get(workspaceId);
  }

  /** For staff: the catalog across every store. Counts only. */
  async numbers(): Promise<CatalogNumbersDto> {
    const since = new Date(this.clock.now().getTime() - 7 * 24 * 60 * 60 * 1000);
    const live = { archivedAt: null } as const;
    const [stores, products, published, archived, variants, outOfStock, addedLast7Days] = await Promise.all([
      this.prisma.store.count({ where: { products: { some: live } } }),
      this.prisma.product.count({ where: live }),
      this.prisma.product.count({ where: { ...live, publishedAt: { not: null } } }),
      this.prisma.product.count({ where: { archivedAt: { not: null } } }),
      this.prisma.productVariant.count({ where: { ...live, product: live } }),
      this.prisma.productVariant.count({ where: { ...live, stock: 0, product: { ...live, publishedAt: { not: null } } } }),
      this.prisma.product.count({ where: { createdAt: { gte: since } } }),
    ]);
    return { storesWithProducts: stores, products, published, archived, variants, outOfStock, addedLast7Days };
  }

  private async priced(storeId: string, db: Db = this.prisma): Promise<boolean> {
    return (await db.productVariant.findFirst({ where: { storeId, price: { not: null } }, select: { id: true } })) !== null;
  }
}
