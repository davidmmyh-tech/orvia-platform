import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Briefs } from "@/modules/core/brief/brief.module";
import { Files } from "@/modules/core/files/files.module";
import { decodeCursor, encodeCursor } from "@/modules/core/sites/sites.module";
import type { CreateProductDto, ListProductsDto, ProductDto, ProductsPageDto, UpdateProductDto } from "./catalog.dto";
import { CATALOG_LANGUAGES, freeSlug, inLanguage, isCatalogSlug, isWritten, LIST_PAGE, type LocalText, slugFrom, textOf, tidy, tidyText } from "./catalog-rules";
import { type CatalogStore, Catalogs } from "./catalogs";
import { CommerceEvent } from "./commerce.events";
import { neededWhilePublished, productArchived, productNotFound, productNotReady, refused } from "./errors";
import { combinationOf, missingOf } from "./product-rules";
import { productSelect, type ProductRow, summarySelect, toProduct, toSummary } from "./product-view";
import { specsOf } from "./specs";

type Db = PrismaService | Prisma.TransactionClient;
const json = (text: LocalText): Prisma.InputJsonObject => ({ ...text });
const UNIQUE = "P2002";

/**
 * A store's products (docs/features/commerce/catalog.md): making one, its texts, pictures and
 * categories, and the states it moves through. Its options, variants, prices and stock are
 * `ProductVariants`'. Every query names the workspace's store: one store never reads another's.
 */
@Injectable()
export class Products {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly files: Files,
    private readonly briefs: Briefs,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Products.name);
  }

  async list(workspaceId: string, query: ListProductsDto): Promise<ProductsPageDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const cursor = decodeCursor(query.cursor);
    const q = query.q ? tidy(query.q) : "";
    const and: Prisma.ProductWhereInput[] = [];
    if (query.filter === "published") and.push({ publishedAt: { not: null } });
    if (query.filter === "ready") and.push({ publishedAt: null }, readyWhere(store));
    if (query.filter === "draft") and.push({ publishedAt: null }, { NOT: readyWhere(store) });
    if (query.categoryId) and.push({ categories: { some: { categoryId: query.categoryId } } });
    // With no low-stock number set, nothing is low.
    if (query.low === "true") and.push({ variants: { some: { archivedAt: null, stock: { lte: store.lowStock ?? -1 } } } });
    if (q) {
      and.push({
        OR: [
          ...CATALOG_LANGUAGES.map((language) => ({ title: { path: [language], string_contains: q, mode: "insensitive" as const } })),
          { variants: { some: { archivedAt: null, sku: { contains: q, mode: "insensitive" as const } } } },
        ],
      });
    }
    if (cursor) and.push({ OR: [{ createdAt: { lt: cursor.at } }, { createdAt: cursor.at, id: { lt: cursor.id } }] });
    const rows = await this.prisma.product.findMany({
      where: { storeId: store.id, archivedAt: query.filter === "archived" ? { not: null } : null, AND: and },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: LIST_PAGE + 1,
      select: summarySelect,
    });
    const page = rows.slice(0, LIST_PAGE);
    const pictures = await this.files.picturesAmong(workspaceId, [...new Set(page.flatMap((row) => row.pictures.map((picture) => picture.fileId)))]);
    const last = page[page.length - 1];
    return { items: page.map((row) => toSummary(row, store, pictures)), nextCursor: rows.length > LIST_PAGE && last ? encodeCursor(last.createdAt, last.id) : null };
  }

  async get(workspaceId: string, productId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    return this.read(store, productId);
  }

  /**
   * A new product: a draft with its one variant (no price, no stock number yet), so price and
   * stock have their home from the first moment. From a product of the brief: its name and
   * description are copied once into the store's default language; after that each is its own.
   */
  async create(workspaceId: string, input: CreateProductDto, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    let title = tidyText(input.title);
    let description: LocalText = { en: "", ar: "" };
    if (input.fromBriefProductId) {
      const from = (await this.briefs.get(workspaceId)).products.find((product) => product.id === input.fromBriefProductId);
      if (!from) throw refused([{ field: "fromBriefProductId", rule: "unknown" }]);
      if (!isWritten(title)) title = { ...title, [store.defaultLanguage]: tidy(from.name).slice(0, 120) };
      description = { ...description, [store.defaultLanguage]: from.description.trim().slice(0, 2000) };
    }
    if (!isWritten(title)) throw refused([{ field: "title", rule: "required" }]);
    const now = this.clock.now();
    const id = await this.insert(store, async (tx, slug) => {
      const product = await tx.product.create({
        data: { storeId: store.id, slug, title: json(title), description: json(description), createdAt: now, updatedAt: now, createdById: actorId },
        select: { id: true },
      });
      await tx.productVariant.create({ data: { productId: product.id, storeId: store.id, combination: "", position: 0, createdAt: now, updatedAt: now } });
      return product.id;
    }, slugFrom(inLanguage(title, "en"), "product"));
    this.logger.info({ event: CommerceEvent.productCreated, workspaceId, storeId: store.id, productId: id, actorId, fromBrief: Boolean(input.fromBriefProductId) }, "Product created");
    return this.read(store, id);
  }

  /** A field left out stays. `pictures` and `categoryIds` are the whole list each time. */
  async update(workspaceId: string, productId: string, input: UpdateProductDto, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const slug = input.slug === undefined ? undefined : input.slug.trim().toLowerCase();
    if (slug !== undefined && !isCatalogSlug(slug)) throw refused([{ field: "slug", rule: "invalid" }]);
    if (input.pictures) {
      const ids = input.pictures.map((picture) => picture.fileId);
      if (new Set(ids).size !== ids.length) throw refused([{ field: "pictures", rule: "repeated" }]);
      const ready = await this.files.picturesAmong(workspaceId, ids);
      const bad = ids.flatMap((id, at) => (ready.has(id) ? [] : [{ field: `pictures.${String(at)}`, rule: "not_a_picture" }]));
      if (bad.length > 0) throw refused(bad);
      await this.files.keepAmong(workspaceId, ids, actorId);
    }
    const now = this.clock.now();
    try {
      await this.prisma.$transaction(async (tx) => {
        const row = await this.locked(tx, store, productId);
        if (row.archivedAt) throw productArchived();
        const title = input.title ? tidyText(input.title, textOf(row.title)) : textOf(row.title);
        // A product on the store keeps its title: what a shopper sees is never left without one.
        if (row.publishedAt && missingOf({ title, variants: [] }, store).includes("title")) throw neededWhilePublished(["title"]);
        if (input.categoryIds) {
          const own = await tx.category.count({ where: { storeId: store.id, id: { in: input.categoryIds } } });
          if (own !== input.categoryIds.length) throw refused([{ field: "categoryIds", rule: "unknown" }]);
          await tx.productCategory.deleteMany({ where: { productId } });
          await tx.productCategory.createMany({ data: input.categoryIds.map((categoryId) => ({ productId, categoryId })) });
        }
        if (input.pictures) {
          const before = new Map((await tx.productPicture.findMany({ where: { productId }, select: { fileId: true, alt: true } })).map((picture) => [picture.fileId, textOf(picture.alt)]));
          await tx.productPicture.deleteMany({ where: { productId } });
          await tx.productPicture.createMany({ data: input.pictures.map((picture, position) => ({ productId, fileId: picture.fileId, position, alt: json(tidyText(picture.alt, before.get(picture.fileId))) })) });
          // A variant's own picture is one of the product's: taken off the product, it is no variant's.
          await tx.productVariant.updateMany({ where: { productId, pictureFileId: { notIn: input.pictures.map((picture) => picture.fileId) } }, data: { pictureFileId: null } });
        }
        await tx.product.update({
          where: { id: productId },
          data: {
            title: json(title),
            ...(input.description ? { description: json({ en: input.description.en?.trim() ?? textOf(row.description).en, ar: input.description.ar?.trim() ?? textOf(row.description).ar }) } : {}),
            ...(slug !== undefined ? { slug } : {}),
            ...(input.featured !== undefined ? { featured: input.featured } : {}),
            updatedAt: now,
          },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE) throw refused([{ field: "slug", rule: "taken" }]);
      throw error;
    }
    this.logger.info({ event: CommerceEvent.productSaved, workspaceId, storeId: store.id, productId, actorId }, "Product saved");
    return this.read(store, productId);
  }

  /** Onto the store. Refused with what is missing (`product_not_ready`) while anything is. */
  async publish(workspaceId: string, productId: string, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const changed = await this.prisma.$transaction(async (tx) => {
      const row = await this.locked(tx, store, productId);
      if (row.archivedAt) throw productArchived();
      if (row.publishedAt) return false;
      const variants = await tx.productVariant.findMany({ where: { productId, archivedAt: null }, select: { price: true, stock: true } });
      const missing = missingOf({ title: textOf(row.title), variants }, store);
      if (missing.length > 0) throw productNotReady(missing);
      const now = this.clock.now();
      await tx.product.update({ where: { id: productId }, data: { publishedAt: now, updatedAt: now } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.productPublished, target: { type: AuditTarget.product, id: productId }, before: { published: false }, after: { published: true, workspaceId, storeId: store.id } }, tx);
      return true;
    });
    if (changed) this.logger.info({ event: CommerceEvent.productPublished, workspaceId, storeId: store.id, productId, actorId }, "Product published");
    return this.read(store, productId);
  }

  async unpublish(workspaceId: string, productId: string, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const changed = await this.prisma.$transaction(async (tx) => {
      const row = await this.locked(tx, store, productId);
      if (!row.publishedAt) return false;
      await tx.product.update({ where: { id: productId }, data: { publishedAt: null, updatedAt: this.clock.now() } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.productUnpublished, target: { type: AuditTarget.product, id: productId }, before: { published: true }, after: { published: false, workspaceId, storeId: store.id } }, tx);
      return true;
    });
    if (changed) this.logger.info({ event: CommerceEvent.productUnpublished, workspaceId, storeId: store.id, productId, actorId }, "Product unpublished");
    return this.read(store, productId);
  }

  /** Out of the store and the lists, with everything kept. Restoring brings it back as it was, off the store. */
  async archive(workspaceId: string, productId: string, on: boolean, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const changed = await this.prisma.$transaction(async (tx) => {
      const row = await this.locked(tx, store, productId);
      if ((row.archivedAt !== null) === on) return false;
      const now = this.clock.now();
      await tx.product.update({ where: { id: productId }, data: { archivedAt: on ? now : null, publishedAt: null, updatedAt: now } });
      await this.audit.record(
        { actor: userActor(actorId), action: on ? AuditAction.productArchived : AuditAction.productRestored, target: { type: AuditTarget.product, id: productId }, before: { archived: !on, published: row.publishedAt !== null }, after: { archived: on, published: false, workspaceId, storeId: store.id } },
        tx,
      );
      return true;
    });
    if (changed) this.logger.info({ event: on ? CommerceEvent.productArchived : CommerceEvent.productRestored, workspaceId, storeId: store.id, productId, actorId }, on ? "Product archived" : "Product restored");
    return this.read(store, productId);
  }

  /**
   * Gone for good, with its variants and their stock record. Nothing names a product yet; once
   * orders do (plan 10, stage 14), one that an order names is archived here instead.
   */
  async remove(workspaceId: string, productId: string, actorId: string): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    await this.prisma.$transaction(async (tx) => {
      const row = await this.locked(tx, store, productId);
      await tx.product.delete({ where: { id: productId } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.productDeleted, target: { type: AuditTarget.product, id: productId }, before: { published: row.publishedAt !== null, archived: row.archivedAt !== null }, after: { workspaceId, storeId: store.id } }, tx);
    });
    this.logger.info({ event: CommerceEvent.productDeleted, workspaceId, storeId: store.id, productId, actorId }, "Product deleted");
  }

  /**
   * A copy to start the next product from: its texts, options, variants with their prices and
   * cost, pictures and categories. A draft on its own address, with no SKU (one belongs to one
   * variant in the store) and no stock number (the copy's stock was never counted).
   */
  async duplicate(workspaceId: string, productId: string, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const from = await this.prisma.product.findFirst({ where: { id: productId, storeId: store.id }, select: productSelect });
    if (!from) throw productNotFound();
    const now = this.clock.now();
    const optionIds = new Map(from.options.map((option) => [option.id, randomUUID()]));
    const valueIds = new Map(from.options.flatMap((option) => option.values.map((value) => [value.id, randomUUID()] as const)));
    const id = await this.insert(store, async (tx, slug) => {
      const product = await tx.product.create({
        data: { storeId: store.id, slug, title: from.title as Prisma.InputJsonValue, description: from.description as Prisma.InputJsonValue, specs: from.specs as Prisma.InputJsonValue, featured: false, createdAt: now, updatedAt: now, createdById: actorId },
        select: { id: true },
      });
      for (const [position, option] of from.options.entries()) {
        await tx.productOption.create({
          data: { id: optionIds.get(option.id)!, productId: product.id, position, name: option.name as Prisma.InputJsonValue, values: { create: option.values.map((value, at) => ({ id: valueIds.get(value.id)!, position: at, label: value.label as Prisma.InputJsonValue })) } },
        });
      }
      for (const [position, variant] of from.variants.entries()) {
        const values = variant.values.map((value) => ({ optionId: optionIds.get(value.optionId)!, valueId: valueIds.get(value.valueId)! }));
        await tx.productVariant.create({
          data: {
            productId: product.id,
            storeId: store.id,
            combination: combinationOf(values.map((value) => value.valueId)),
            price: variant.price,
            salePrice: variant.salePrice,
            cost: variant.cost,
            pictureFileId: variant.pictureFileId,
            position,
            createdAt: now,
            updatedAt: now,
            values: { create: values },
          },
        });
      }
      await tx.productPicture.createMany({ data: from.pictures.map((picture, position) => ({ productId: product.id, fileId: picture.fileId, position, alt: picture.alt as Prisma.InputJsonValue })) });
      await tx.productCategory.createMany({ data: from.categories.map((category) => ({ productId: product.id, categoryId: category.categoryId })) });
      await tx.productBuyerField.createMany({ data: from.buyerFields.map((field, position) => ({ productId: product.id, position, label: field.label as Prisma.InputJsonValue, required: field.required, maxLength: field.maxLength })) });
      await tx.productSection.createMany({ data: from.sections.map((section, position) => ({ productId: product.id, position, title: section.title as Prisma.InputJsonValue, content: section.content as Prisma.InputJsonValue })) });
      return product.id;
    }, from.slug);
    this.logger.info({ event: CommerceEvent.productDuplicated, workspaceId, storeId: store.id, productId: id, fromProductId: productId, actorId }, "Product duplicated");
    return this.read(store, id);
  }

  /** A product of this store as it is now, with only the pictures that are still the workspace's. For `ProductVariants` too. */
  async read(store: CatalogStore, productId: string): Promise<ProductDto> {
    const row: ProductRow | null = await this.prisma.product.findFirst({ where: { id: productId, storeId: store.id }, select: productSelect });
    if (!row) throw productNotFound();
    const pictures = await this.files.picturesAmong(store.workspaceId, row.pictures.map((picture) => picture.fileId));
    return toProduct(row, store, pictures, await specsOf(this.prisma, store.id));
  }

  /** The product's row, held until the transaction ends, so two changes to one product never cross. `product not found` for another store's. */
  async locked(tx: Prisma.TransactionClient, store: CatalogStore, productId: string): Promise<{ id: string; title: unknown; description: unknown; publishedAt: Date | null; archivedAt: Date | null }> {
    const [held] = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM products WHERE id = ${productId}::uuid AND store_id = ${store.id}::uuid FOR UPDATE`;
    if (!held) throw productNotFound();
    return tx.product.findUniqueOrThrow({ where: { id: productId }, select: { id: true, title: true, description: true, publishedAt: true, archivedAt: true } });
  }

  /** Writes a new product on an address of its own: the first free one from `base`, tried again when another request took it meanwhile. For `ProductImport` too. */
  async insert(store: CatalogStore, write: (tx: Prisma.TransactionClient, slug: string) => Promise<string>, base: string, db: Db = this.prisma): Promise<string> {
    for (let attempt = 0; ; attempt += 1) {
      const taken = new Set((await db.product.findMany({ where: { storeId: store.id, slug: { startsWith: base } }, select: { slug: true } })).map((product) => product.slug));
      try {
        return await this.prisma.$transaction((tx) => write(tx, freeSlug(base, taken)));
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE) || attempt >= 3) throw error;
      }
    }
  }
}

/** The products with nothing missing, as a query: the same rule as `missingOf`, for a list's filter. */
function readyWhere(store: CatalogStore): Prisma.ProductWhereInput {
  const written = (language: string): Prisma.ProductWhereInput => ({ NOT: { title: { path: [language], equals: "" } } });
  const titled: Prisma.ProductWhereInput = store.textInAll ? { AND: store.languages.map(written) } : { OR: CATALOG_LANGUAGES.map(written) };
  return { AND: [titled, { variants: { none: { archivedAt: null, OR: [{ price: null }, { stock: null }] } } }] };
}
