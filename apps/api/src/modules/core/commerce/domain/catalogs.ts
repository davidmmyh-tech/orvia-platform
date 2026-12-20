import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { CatalogDto, CatalogNumbersDto, SaveCatalogDto } from "./catalog.dto";
import { CATALOG_LANGUAGES, type CatalogLanguage, STORE_CURRENCY, STORE_MINOR_UNITS } from "./catalog-rules";
import { CommerceEvent } from "./commerce.events";
import type { StoreCatalogFacts } from "./product-rules";

/** The store a catalog request works in, with what the catalog's rules read from it. */
export interface CatalogStore extends StoreCatalogFacts {
  id: string;
  workspaceId: string;
  lowStock: number | null;
  /** The language a text with no language of its own is written in (a copy from the brief). */
  defaultLanguage: CatalogLanguage;
}

const FIELDS = { id: true, workspaceId: true, slug: true, languages: true, defaultLanguage: true, lowStock: true, productTextInAll: true } as const;
type Db = PrismaService | Prisma.TransactionClient;

/**
 * A store's catalog as a whole (docs/features/commerce/catalog.md): which store a workspace's
 * catalog is, and the two settings every product reads: the low-stock number and whether a product
 * is written in every language of the store. Prices are in EGP in every store (STORE_CURRENCY).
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
    return { id: store.id, workspaceId, lowStock: store.lowStock, textInAll: store.productTextInAll, languages, defaultLanguage };
  }

  async get(workspaceId: string): Promise<Omit<CatalogDto, "canManage">> {
    const store = await this.storeOf(workspaceId);
    const products = await this.prisma.product.count({ where: { storeId: store.id, archivedAt: null } });
    return {
      currency: STORE_CURRENCY,
      minorUnits: STORE_MINOR_UNITS,
      lowStock: store.lowStock,
      textInAll: store.textInAll,
      languages: [...store.languages],
      products,
    };
  }

  /** A field left out stays. */
  async save(workspaceId: string, input: SaveCatalogDto, actorId: string): Promise<Omit<CatalogDto, "canManage">> {
    const store = await this.storeOf(workspaceId);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM stores WHERE id = ${store.id}::uuid FOR UPDATE`;
      const after = { lowStock: input.lowStock === undefined ? store.lowStock : input.lowStock, textInAll: input.textInAll ?? store.textInAll };
      await tx.store.update({ where: { id: store.id }, data: { lowStock: after.lowStock, productTextInAll: after.textInAll, updatedAt: this.clock.now() } });
      await this.audit.record(
        { actor: userActor(actorId), action: AuditAction.catalogSettingsChanged, target: { type: AuditTarget.store, id: store.id }, before: { lowStock: store.lowStock, textInAll: store.textInAll }, after: { ...after, workspaceId } },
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
}
