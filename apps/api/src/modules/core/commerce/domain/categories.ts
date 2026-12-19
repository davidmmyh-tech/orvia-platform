import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { CategoryDto, OrderCategoriesDto, SaveCategoryDto } from "./catalog.dto";
import { freeSlug, inLanguage, isCatalogSlug, isWritten, type LocalText, MAX_CATEGORIES, slugFrom, textOf, tidyText } from "./catalog-rules";
import { Catalogs } from "./catalogs";
import { CommerceEvent } from "./commerce.events";
import { categoryNotFound, refused } from "./errors";

const json = (text: LocalText): Prisma.InputJsonObject => ({ ...text });
const UNIQUE = "P2002";
const select = { id: true, slug: true, name: true, _count: { select: { products: { where: { product: { archivedAt: null } } } } } } satisfies Prisma.CategorySelect;
const toDto = (row: Prisma.CategoryGetPayload<{ select: typeof select }>): CategoryDto => ({ id: row.id, slug: row.slug, name: textOf(row.name), products: row._count.products });

/**
 * A store's categories (docs/features/commerce/catalog.md): one flat list in the merchant's
 * order (owner, 2026-12-19). A product can be in several; deleting one takes no product with it.
 */
@Injectable()
export class Categories {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Categories.name);
  }

  async list(workspaceId: string): Promise<CategoryDto[]> {
    const store = await this.catalogs.storeOf(workspaceId);
    return (await this.prisma.category.findMany({ where: { storeId: store.id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select })).map(toDto);
  }

  async create(workspaceId: string, input: SaveCategoryDto, actorId: string): Promise<CategoryDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const name = tidyText(input.name);
    if (!isWritten(name)) throw refused([{ field: "name", rule: "required" }]);
    const asked = input.slug?.trim().toLowerCase();
    if (asked !== undefined && !isCatalogSlug(asked)) throw refused([{ field: "slug", rule: "invalid" }]);
    const existing = await this.prisma.category.findMany({ where: { storeId: store.id }, select: { slug: true, position: true } });
    if (existing.length >= MAX_CATEGORIES) throw refused([{ field: "name", rule: "too_many" }]);
    const now = this.clock.now();
    const slug = asked ?? freeSlug(slugFrom(inLanguage(name, "en"), "category"), new Set(existing.map((category) => category.slug)));
    try {
      const row = await this.prisma.category.create({ data: { storeId: store.id, slug, name: json(name), position: Math.max(-1, ...existing.map((category) => category.position)) + 1, createdAt: now, updatedAt: now }, select });
      this.logger.info({ event: CommerceEvent.categorySaved, workspaceId, storeId: store.id, categoryId: row.id, actorId }, "Category created");
      return toDto(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE) throw refused([{ field: "slug", rule: "taken" }]);
      throw error;
    }
  }

  async update(workspaceId: string, categoryId: string, input: SaveCategoryDto, actorId: string): Promise<CategoryDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const before = await this.prisma.category.findFirst({ where: { id: categoryId, storeId: store.id }, select: { name: true } });
    if (!before) throw categoryNotFound();
    const name = tidyText(input.name, textOf(before.name));
    if (!isWritten(name)) throw refused([{ field: "name", rule: "required" }]);
    const slug = input.slug?.trim().toLowerCase();
    if (slug !== undefined && !isCatalogSlug(slug)) throw refused([{ field: "slug", rule: "invalid" }]);
    try {
      const row = await this.prisma.category.update({ where: { id: categoryId }, data: { name: json(name), ...(slug !== undefined ? { slug } : {}), updatedAt: this.clock.now() }, select });
      this.logger.info({ event: CommerceEvent.categorySaved, workspaceId, storeId: store.id, categoryId, actorId }, "Category saved");
      return toDto(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE) throw refused([{ field: "slug", rule: "taken" }]);
      throw error;
    }
  }

  /** The whole list in a new order: every category of the store, once. */
  async order(workspaceId: string, input: OrderCategoriesDto): Promise<CategoryDto[]> {
    const store = await this.catalogs.storeOf(workspaceId);
    await this.prisma.$transaction(async (tx) => {
      const ids = new Set((await tx.category.findMany({ where: { storeId: store.id }, select: { id: true } })).map((category) => category.id));
      if (ids.size !== input.ids.length || !input.ids.every((id) => ids.has(id))) throw refused([{ field: "ids", rule: "every_category_once" }]);
      for (const [position, id] of input.ids.entries()) await tx.category.update({ where: { id }, data: { position } });
    });
    return this.list(workspaceId);
  }

  async remove(workspaceId: string, categoryId: string, actorId: string): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    const { count } = await this.prisma.category.deleteMany({ where: { id: categoryId, storeId: store.id } });
    if (count === 0) throw categoryNotFound();
    this.logger.info({ event: CommerceEvent.categoryDeleted, workspaceId, storeId: store.id, categoryId, actorId }, "Category deleted");
  }
}
