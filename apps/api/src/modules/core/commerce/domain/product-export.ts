import { Readable } from "node:stream";
import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { PrismaService } from "@/infra/database/prisma.service";
import { Files } from "@/modules/core/files/files.module";
import { textOf } from "./catalog-rules";
import { type CatalogStore, Catalogs } from "./catalogs";
import { CommerceEvent } from "./commerce.events";
import { CSV_START, type ExportFacts, headerLine, productLines } from "./product-export-rules";
import { productSelect, toProduct } from "./product-view";
import { specsOf } from "./specs";

/** Products read from the database at a time while the file is written. */
const EXPORT_PAGE = 100;

/**
 * A store's products as a CSV file (docs/features/commerce/catalog.md, Exporting products): every
 * product, the archived ones too, with everything the merchant typed about it. Written as it is
 * read, so a large catalog is never held whole. For the dashboard's download and for the
 * account's export.
 */
@Injectable()
export class ProductExport {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly files: Files,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProductExport.name);
  }

  /** The file for whoever asked. What can be refused is refused before its first byte. */
  async open(workspaceId: string, actorId: string): Promise<Readable> {
    const store = await this.catalogs.storeOf(workspaceId);
    const facts = await this.factsOf(store);
    this.logger.info({ event: CommerceEvent.productsExported, workspaceId, storeId: store.id, actorId }, "Products exported");
    return Readable.from(this.lines(store, facts));
  }

  /** For an account's export: a file for each of its workspaces whose store has products. */
  async *forAccount(workspaceIds: readonly string[]): AsyncGenerator<{ workspaceId: string; body: Readable }> {
    const stores = await this.prisma.store.findMany({
      where: { workspaceId: { in: [...workspaceIds] }, slug: { not: null }, products: { some: {} } },
      orderBy: { createdAt: "asc" },
      select: { workspaceId: true },
    });
    for (const { workspaceId } of stores) {
      const store = await this.catalogs.storeOf(workspaceId);
      yield { workspaceId, body: Readable.from(this.lines(store, await this.factsOf(store)), { objectMode: false }) };
    }
  }

  private async factsOf(store: CatalogStore): Promise<ExportFacts> {
    const [specs, categories] = await Promise.all([specsOf(this.prisma, store.id), this.prisma.category.findMany({ where: { storeId: store.id }, select: { id: true, name: true } })]);
    return { language: store.defaultLanguage, specs, categories: new Map(categories.map((category) => [category.id, textOf(category.name)])) };
  }

  private async *lines(store: CatalogStore, facts: ExportFacts): AsyncGenerator<Buffer> {
    yield Buffer.from(CSV_START + headerLine(facts));
    let after: string | undefined;
    for (;;) {
      const page = await this.prisma.product.findMany({
        where: { storeId: store.id },
        orderBy: { id: "asc" },
        take: EXPORT_PAGE,
        ...(after ? { cursor: { id: after }, skip: 1 } : {}),
        select: productSelect,
      });
      if (page.length === 0) return;
      after = page.at(-1)!.id;
      const pictures = await this.files.picturesAmong(store.workspaceId, [...new Set(page.flatMap((row) => row.pictures.map((picture) => picture.fileId)))]);
      yield Buffer.from(page.map((row) => productLines(toProduct(row, store, pictures, facts.specs), facts)).join(""));
    }
  }
}
