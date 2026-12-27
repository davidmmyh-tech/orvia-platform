import { createHash, randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { inLanguage, type LocalText, slugFrom, textOf, tidy } from "./catalog-rules";
import { type CatalogStore, Catalogs } from "./catalogs";
import { Categories } from "./categories";
import { CommerceEvent } from "./commerce.events";
import { refused } from "./errors";
import type { ImportCheckDto, ImportedDto, ImportProductsDto, RunImportDto } from "./product-import.dto";
import { batchesOf, fieldProblems, type ImportFacts, type ImportProblem, type ImportProduct, inItsLanguage, readProducts } from "./product-import-rules";
import { combinationOf } from "./product-rules";
import { Products } from "./products";
import { specsOf } from "./specs";

const json = (text: LocalText): Prisma.InputJsonObject => ({ ...text });
const UNIQUE = "P2002";
const PROBLEMS_SHOWN = 200;
const SAMPLE = 5;
const nameKey = (name: string): string => tidy(name).toLowerCase();

/**
 * Products from a merchant's own file (docs/features/commerce/catalog.md, Importing products).
 * The browser reads the file and sends its rows; here they are checked, writing nothing, and then
 * added a batch at a time. An import only adds: a product that is there is never changed. Each one
 * has an id worked out from what it is, so a batch sent again, or the file, adds nothing twice.
 */
@Injectable()
export class ProductImport {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly products: Products,
    private readonly categories: Categories,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProductImport.name);
  }

  /** What importing these rows would do. Writes nothing. */
  async check(workspaceId: string, input: ImportProductsDto): Promise<ImportCheckDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const { fresh, already, leftOut, problems } = await this.read(store, input);
    const names = new Map(fresh.flatMap(({ product }) => product.newCategories.map((name) => [nameKey(name), name] as const)));
    return {
      products: fresh.length,
      variants: fresh.reduce((total, { product }) => total + product.variants.length, 0),
      ready: fresh.filter(({ product }) => product.ready).length,
      already,
      leftOut,
      newCategories: [...names.values()],
      problems: problems.slice(0, PROBLEMS_SHOWN),
      problemCount: problems.length,
      sample: fresh.slice(0, SAMPLE).map(({ product }) => {
        const counted = product.variants.flatMap((variant) => variant.stock ?? []);
        return {
          title: product.title,
          variants: product.variants.length,
          price: product.variants[0]!.price,
          salePrice: product.variants[0]!.salePrice,
          stock: counted.length > 0 ? counted.reduce((total, stock) => total + stock, 0) : null,
          ready: product.ready,
        };
      }),
      batches: batchesOf(fresh.map(({ product }) => product)).map((batch) => ({ lines: batch.flatMap((product) => product.lines).sort((a, b) => a - b), products: batch.length, first: batch[0]!.title })),
    };
  }

  /** Adds what these rows say, one product at a time: one that cannot be added leaves the others. */
  async run(workspaceId: string, input: RunImportDto, actorId: string): Promise<ImportedDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const read = await this.read(store, input);
    const made = await this.makeCategories(workspaceId, read.facts, read.fresh.map(({ product }) => product), actorId);
    const done = { added: 0, already: read.already, leftOut: read.leftOut };
    const problems = [...read.problems];
    for (const { id, product } of read.fresh) {
      const written = await this.add(store, id, product, made, input.publish === true && product.ready, actorId);
      if (written === "added") done.added += 1;
      else if (written === "already") done.already += 1;
      else {
        done.leftOut += 1;
        problems.push(written);
      }
    }
    this.logger.info({ event: CommerceEvent.productsImported, workspaceId, storeId: store.id, actorId, publish: input.publish === true, ...done }, "Products imported");
    return { ...done, problems };
  }

  /** The rows as products, apart from those the store has and those whose SKU another variant has. */
  private async read(store: CatalogStore, input: ImportProductsDto) {
    const [specs, categories] = await Promise.all([
      specsOf(this.prisma, store.id),
      this.prisma.category.findMany({ where: { storeId: store.id }, select: { id: true, name: true } }),
    ]);
    const bad = fieldProblems(input.fields, specs);
    if (bad.length > 0) throw refused(bad);
    const facts: ImportFacts = { languages: store.languages, textInAll: store.textInAll, defaultLanguage: store.defaultLanguage, specs, categories: categories.map((category) => ({ id: category.id, name: textOf(category.name) })) };
    const { products, leftOut, problems } = readProducts(input.fields, input.rows, facts);

    const known = products.map((product) => ({ id: importedId(store.id, product.identity), product }));
    const there = new Set((await this.prisma.product.findMany({ where: { storeId: store.id, id: { in: known.map(({ id }) => id) } }, select: { id: true } })).map((product) => product.id));
    const wanted = known.filter(({ id }) => !there.has(id));
    const skus = wanted.flatMap(({ product }) => product.variants.flatMap((variant) => variant.sku ?? []));
    const taken = new Set((await this.prisma.productVariant.findMany({ where: { storeId: store.id, sku: { in: skus } }, select: { sku: true } })).map((variant) => variant.sku));
    const clashes = wanted.flatMap(({ product }) => product.variants.filter((variant) => taken.has(variant.sku)).map((variant): ImportProblem => ({ line: variant.line, field: "sku", rule: "taken", value: variant.sku! })));
    const fresh = wanted.filter(({ product }) => !product.variants.some((variant) => variant.sku !== null && taken.has(variant.sku)));
    return { facts, fresh, already: there.size, leftOut: leftOut + wanted.length - fresh.length, problems: [...problems, ...clashes].sort((a, b) => a.line - b.line) };
  }

  /** The categories the products name and the store does not have, by name. */
  private async makeCategories(workspaceId: string, facts: ImportFacts, products: readonly ImportProduct[], actorId: string): Promise<Map<string, string>> {
    const made = new Map<string, string>();
    for (const name of products.flatMap((product) => product.newCategories)) {
      if (made.has(nameKey(name))) continue;
      made.set(nameKey(name), (await this.categories.create(workspaceId, { name: inItsLanguage(name, facts) }, actorId)).id);
    }
    return made;
  }

  /** One product whole, in one transaction. A SKU or the product itself may have been added since it was read. */
  private async add(store: CatalogStore, id: string, product: ImportProduct, made: ReadonlyMap<string, string>, publish: boolean, actorId: string): Promise<"added" | "already" | ImportProblem> {
    const now = this.clock.now();
    const options = product.options.map((option) => ({ id: randomUUID(), name: option.name, values: option.values.map((label) => ({ id: randomUUID(), label })) }));
    const variants = product.variants.map((variant) => ({ ...variant, id: randomUUID(), values: variant.values.map((at, option) => ({ optionId: options[option]!.id, valueId: options[option]!.values[at]!.id })) }));
    const categoryIds = [...new Set([...product.categoryIds, ...product.newCategories.flatMap((name) => made.get(nameKey(name)) ?? [])])];
    try {
      await this.products.insert(
        store,
        async (tx, slug) => {
          await tx.product.create({ data: { id, storeId: store.id, slug, title: json(product.title), description: json(product.description), specs: product.specs as Prisma.InputJsonObject, featured: false, publishedAt: publish ? now : null, createdAt: now, updatedAt: now, createdById: actorId } });
          for (const [position, option] of options.entries())
            await tx.productOption.create({ data: { id: option.id, productId: id, position, name: json(option.name), values: { create: option.values.map((value, at) => ({ id: value.id, position: at, label: json(value.label) })) } } });
          await tx.productVariant.createMany({
            data: variants.map((variant, position) => ({ id: variant.id, productId: id, storeId: store.id, combination: combinationOf(variant.values.map((value) => value.valueId)), sku: variant.sku, price: variant.price, salePrice: variant.salePrice, cost: variant.cost, stock: variant.stock, position, createdAt: now, updatedAt: now })),
          });
          await tx.productVariantValue.createMany({ data: variants.flatMap((variant) => variant.values.map((value) => ({ variantId: variant.id, ...value }))) });
          await tx.stockMovement.createMany({
            data: variants.flatMap((variant) => (variant.stock === null ? [] : [{ storeId: store.id, variantId: variant.id, reason: "set" as const, delta: variant.stock, balance: variant.stock, createdAt: now, createdById: actorId }])),
          });
          await tx.productCategory.createMany({ data: categoryIds.map((categoryId) => ({ productId: id, categoryId })) });
          if (publish) await this.audit.record({ actor: userActor(actorId), action: AuditAction.productPublished, target: { type: AuditTarget.product, id }, before: { published: false }, after: { published: true, workspaceId: store.workspaceId, storeId: store.id } }, tx);
          return id;
        },
        slugFrom(product.slug || inLanguage(product.title, "en"), "product"),
      );
      return "added";
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE)) throw error;
      if (await this.prisma.product.findUnique({ where: { id }, select: { id: true } })) return "already";
      const clash = await this.prisma.productVariant.findFirst({ where: { storeId: store.id, sku: { in: product.variants.flatMap((variant) => variant.sku ?? []) } }, select: { sku: true } });
      if (!clash) throw error;
      return { line: product.variants.find((variant) => variant.sku === clash.sku)!.line, field: "sku", rule: "taken", value: clash.sku! };
    }
  }
}

/** The id an imported product has in this store, the same for the same product each time. */
export function importedId(storeId: string, identity: string): string {
  const hash = createHash("sha256").update(`${storeId}\n${identity}`).digest("hex");
  // Shaped as a version 8 UUID: one whose bits are the application's own.
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
