import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { AddVariantDto, ProductDto, SaveOptionsDto, UpdateVariantDto } from "./catalog.dto";
import { isWritten, type LocalText, MAX_VARIANTS, textOf, tidy, tidyText } from "./catalog-rules";
import { Catalogs } from "./catalogs";
import { CommerceEvent } from "./commerce.events";
import { neededWhilePublished, productArchived, refused, variantNotFound } from "./errors";
import { combinationOf, planOptions } from "./product-rules";
import { Products } from "./products";

const json = (text: LocalText): Prisma.InputJsonObject => ({ ...text });
const UNIQUE = "P2002";
const liveVariants = { archivedAt: null } as const;

/**
 * A product's options and its variants (docs/features/commerce/catalog.md): the combinations
 * that exist, each with its own price, cost, stock and SKU. A variant is known by its id for
 * good; its option values are rows, never a text to read back. Stock is a stored total, and every
 * change of it is a movement written in the same transaction, under the variant's lock.
 */
@Injectable()
export class ProductVariants {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly products: Products,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProductVariants.name);
  }

  /**
   * The product's whole set of options. What it does to the variants is `planOptions`' to say:
   * a new option keeps every variant, a removed value takes its variants unless one has stock.
   */
  async saveOptions(workspaceId: string, productId: string, input: SaveOptionsDto, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const texts: Array<{ field: string; rule: string }> = [];
    input.options.forEach((option, at) => {
      if (!isWritten(tidyText(option.name)) && !option.id) texts.push({ field: `options.${String(at)}.name`, rule: "required" });
      option.values.forEach((value, valueAt) => {
        if (!isWritten(tidyText(value.label)) && !value.id) texts.push({ field: `options.${String(at)}.values.${String(valueAt)}.label`, rule: "required" });
      });
    });
    if (texts.length > 0) throw refused(texts);

    const now = this.clock.now();
    const done = await this.prisma.$transaction(async (tx) => {
      const product = await this.products.locked(tx, store, productId);
      if (product.archivedAt) throw productArchived();
      const options = await tx.productOption.findMany({ where: { productId }, orderBy: { position: "asc" }, select: { id: true, name: true, values: { select: { id: true, label: true } } } });
      const variants = await tx.productVariant.findMany({ where: { productId, ...liveVariants }, orderBy: { position: "asc" }, select: { id: true, stock: true, price: true, salePrice: true, cost: true, position: true, values: { select: { optionId: true, valueId: true } } } });
      const plan = planOptions(
        { options, variants: variants.map((variant) => ({ id: variant.id, stock: variant.stock, values: Object.fromEntries(variant.values.map((value) => [value.optionId, value.valueId])) })) },
        input.options.map((option) => ({ id: option.id, values: option.values.map((value) => ({ id: value.id })) })),
        randomUUID,
        input.allCombinations === true,
      );
      if ("problems" in plan) throw refused(plan.problems);

      const nameBefore = new Map(options.map((option) => [option.id, textOf(option.name)]));
      const labelBefore = new Map(options.flatMap((option) => option.values.map((value) => [value.id, textOf(value.label)] as const)));
      const keptOptions = new Set(plan.options.map((option) => option.id));
      const keptValues = new Set(plan.options.flatMap((option) => option.values.map((value) => value.id)));

      // In an order the database allows: variants that go, then what they pointed at, then what is new.
      await tx.productVariant.deleteMany({ where: { id: { in: plan.removed } } });
      await tx.productVariantValue.deleteMany({ where: { variant: { productId }, optionId: { notIn: [...keptOptions] } } });
      await tx.productOption.deleteMany({ where: { productId, id: { notIn: [...keptOptions] } } });
      await tx.productOptionValue.deleteMany({ where: { option: { productId }, id: { notIn: [...keptValues] } } });
      for (const [position, option] of plan.options.entries()) {
        const asked = input.options[position]!;
        const name = json(tidyText(asked.name, nameBefore.get(option.id)));
        if (option.isNew) await tx.productOption.create({ data: { id: option.id, productId, position, name } });
        else await tx.productOption.update({ where: { id: option.id }, data: { position, name } });
        for (const [at, value] of option.values.entries()) {
          const label = json(tidyText(asked.values[at]!.label, labelBefore.get(value.id)));
          if (value.isNew) await tx.productOptionValue.create({ data: { id: value.id, optionId: option.id, position: at, label } });
          else await tx.productOptionValue.update({ where: { id: value.id }, data: { position: at, label } });
        }
      }
      const newOptions = plan.options.filter((option) => option.isNew).map((option) => option.id);
      for (const variant of plan.kept) {
        await tx.productVariant.update({ where: { id: variant.id }, data: { combination: variant.combination, updatedAt: now } });
        await tx.productVariantValue.createMany({ data: newOptions.map((optionId) => ({ variantId: variant.id, optionId, valueId: variant.values[optionId]! })) });
      }
      // A made combination starts from the first variant's prices. Its stock was never counted:
      // no number on a draft, which keeps it from "ready"; none to sell on a product already on the store.
      const first = variants.find((variant) => !plan.removed.includes(variant.id)) ?? variants[0];
      let position = Math.max(-1, ...variants.map((variant) => variant.position));
      for (const made of plan.made) {
        position += 1;
        await tx.productVariant.create({
          data: {
            productId,
            storeId: store.id,
            combination: made.combination,
            price: first?.price ?? null,
            salePrice: first?.salePrice ?? null,
            cost: first?.cost ?? null,
            stock: product.publishedAt ? 0 : null,
            position,
            createdAt: now,
            updatedAt: now,
            values: { create: Object.entries(made.values).map(([optionId, valueId]) => ({ optionId, valueId })) },
          },
        });
      }
      await tx.product.update({ where: { id: productId }, data: { updatedAt: now } });
      return { removed: plan.removed.length, made: plan.made.length };
    });
    this.logger.info({ event: CommerceEvent.productOptionsSaved, workspaceId, storeId: store.id, productId, actorId, ...done }, "Product options saved");
    return this.products.read(store, productId);
  }

  /** One more combination that exists: a value of each option, not one the product already has. */
  async add(workspaceId: string, productId: string, input: AddVariantDto, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const now = this.clock.now();
    try {
      await this.prisma.$transaction(async (tx) => {
        const product = await this.products.locked(tx, store, productId);
        if (product.archivedAt) throw productArchived();
        const options = await tx.productOption.findMany({ where: { productId }, select: { id: true, values: { select: { id: true } } } });
        const optionOf = new Map(options.flatMap((option) => option.values.map((value) => [value.id, option.id] as const)));
        const chosen = new Map(input.valueIds.flatMap((valueId) => (optionOf.has(valueId) ? [[optionOf.get(valueId)!, valueId] as const] : [])));
        // One value of each option, each the product's own; a product with no options has its one variant already.
        if (options.length === 0 || chosen.size !== options.length || input.valueIds.length !== options.length) throw refused([{ field: "valueIds", rule: "one_of_each_option" }]);
        const variants = await tx.productVariant.findMany({ where: { productId, ...liveVariants }, orderBy: { position: "asc" }, select: { price: true, salePrice: true, cost: true, position: true } });
        if (variants.length >= MAX_VARIANTS) throw refused([{ field: "valueIds", rule: "too_many_variants" }]);
        await tx.productVariant.create({
          data: {
            productId,
            storeId: store.id,
            combination: combinationOf(input.valueIds),
            price: variants[0]?.price ?? null,
            salePrice: variants[0]?.salePrice ?? null,
            cost: variants[0]?.cost ?? null,
            stock: product.publishedAt ? 0 : null,
            position: Math.max(-1, ...variants.map((variant) => variant.position)) + 1,
            createdAt: now,
            updatedAt: now,
            values: { create: [...chosen].map(([optionId, valueId]) => ({ optionId, valueId })) },
          },
        });
        await tx.product.update({ where: { id: productId }, data: { updatedAt: now } });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE) throw refused([{ field: "valueIds", rule: "exists" }]);
      throw error;
    }
    this.logger.info({ event: CommerceEvent.variantAdded, workspaceId, storeId: store.id, productId, actorId }, "Variant added");
    return this.products.read(store, productId);
  }

  /**
   * A variant's SKU, price, sale price, cost, stock and picture. A field left out stays. The
   * stock number is what was counted now: the difference is written as a movement. A change of
   * money is in the audit trail.
   */
  async update(workspaceId: string, productId: string, variantId: string, input: UpdateVariantDto, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const now = this.clock.now();
    try {
      await this.prisma.$transaction(async (tx) => {
        const product = await this.products.locked(tx, store, productId);
        if (product.archivedAt) throw productArchived();
        const [held] = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM product_variants WHERE id = ${variantId}::uuid AND product_id = ${productId}::uuid AND archived_at IS NULL FOR UPDATE`;
        if (!held) throw variantNotFound();
        const before = await tx.productVariant.findUniqueOrThrow({ where: { id: variantId }, select: { sku: true, price: true, salePrice: true, cost: true, stock: true, pictureFileId: true } });
        const after = {
          sku: input.sku === undefined ? before.sku : input.sku === null || tidy(input.sku) === "" ? null : tidy(input.sku),
          price: input.price === undefined ? before.price : input.price,
          salePrice: input.salePrice === undefined ? before.salePrice : input.salePrice,
          cost: input.cost === undefined ? before.cost : input.cost,
          stock: input.stock ?? before.stock,
          pictureFileId: input.pictureFileId === undefined ? before.pictureFileId : input.pictureFileId,
        };
        // A price taken away takes its sale price with it; a sale price is under the price it replaces.
        if (after.price === null) after.salePrice = null;
        if (after.salePrice !== null && after.price !== null && after.salePrice >= after.price) throw refused([{ field: "salePrice", rule: "under_price" }]);
        if (product.publishedAt && after.price === null) throw neededWhilePublished(["price"]);
        if (after.pictureFileId && after.pictureFileId !== before.pictureFileId && !(await tx.productPicture.findUnique({ where: { productId_fileId: { productId, fileId: after.pictureFileId } }, select: { id: true } })))
          throw refused([{ field: "pictureFileId", rule: "not_a_picture" }]);

        await tx.productVariant.update({ where: { id: variantId }, data: { ...after, updatedAt: now } });
        if (after.stock !== null && after.stock !== before.stock) {
          await tx.stockMovement.create({ data: { storeId: store.id, variantId, reason: "set", delta: after.stock - (before.stock ?? 0), balance: after.stock, createdAt: now, createdById: actorId } });
          this.logger.info({ event: CommerceEvent.stockSet, workspaceId, storeId: store.id, productId, variantId, actorId }, "Stock set");
        }
        const money = (row: typeof before | typeof after) => ({ price: row.price, salePrice: row.salePrice, cost: row.cost });
        if (JSON.stringify(money(before)) !== JSON.stringify(money(after)))
          await this.audit.record({ actor: userActor(actorId), action: AuditAction.productPriceChanged, target: { type: AuditTarget.product, id: productId }, before: money(before), after: { ...money(after), variantId, workspaceId, storeId: store.id } }, tx);
        await tx.product.update({ where: { id: productId }, data: { updatedAt: now } });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE) throw refused([{ field: "sku", rule: "taken" }]);
      throw error;
    }
    this.logger.info({ event: CommerceEvent.variantSaved, workspaceId, storeId: store.id, productId, variantId, actorId }, "Variant saved");
    return this.products.read(store, productId);
  }

  /**
   * A combination the merchant no longer keeps. Refused while it has stock, and for the last one:
   * a product always has something to buy. Removed for good today; once orders name variants
   * (plan 10, stage 14), one an order names is archived here instead.
   */
  async remove(workspaceId: string, productId: string, variantId: string, actorId: string): Promise<ProductDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    await this.prisma.$transaction(async (tx) => {
      const product = await this.products.locked(tx, store, productId);
      if (product.archivedAt) throw productArchived();
      const variants = await tx.productVariant.findMany({ where: { productId, ...liveVariants }, select: { id: true, stock: true } });
      const variant = variants.find((one) => one.id === variantId);
      if (!variant) throw variantNotFound();
      if (variants.length === 1) throw refused([{ field: "variant", rule: "last" }]);
      if ((variant.stock ?? 0) > 0) throw refused([{ field: "variant", rule: "in_stock" }]);
      await tx.productVariant.delete({ where: { id: variantId } });
      await tx.product.update({ where: { id: productId }, data: { updatedAt: this.clock.now() } });
    });
    this.logger.info({ event: CommerceEvent.variantRemoved, workspaceId, storeId: store.id, productId, variantId, actorId }, "Variant removed");
    return this.products.read(store, productId);
  }
}
