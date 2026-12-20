import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { type StoreScope, StoreSites, Stores } from "@/modules/core/sites/sites.module";
import { CHECKOUT_BOUNDS } from "@orvistra/templates";
import { minorUnits, textOf } from "./catalog-rules";
import type { AddToCartDto, CartDto, CartLineDto, CartQueryDto, CheckoutBlock } from "./checkout.dto";
import { canAdd, lineNow, readAnswers, sameAnswers, waysFor } from "./checkout-rules";
import { CommerceEvent } from "./commerce.events";
import type { DiscountLine } from "./discount-rules";
import { Discounts } from "./discounts";
import { refused } from "./errors";
import { hashSecret, isSecret, newSecret } from "./secrets";
import { productKey } from "./store-catalog-rules";
import { toWay } from "./shipping";

type Db = PrismaService | Prisma.TransactionClient;

export const LINE_SELECT = {
  id: true,
  quantity: true,
  answers: true,
  variant: {
    select: {
      id: true,
      sku: true,
      price: true,
      salePrice: true,
      cost: true,
      stock: true,
      archivedAt: true,
      pictureFileId: true,
      values: { select: { option: { select: { name: true, position: true } }, value: { select: { label: true } } } },
      product: {
        select: {
          id: true,
          slug: true,
          title: true,
          publishedAt: true,
          archivedAt: true,
          pictures: { orderBy: { position: "asc" }, take: 1, select: { fileId: true } },
          buyerFields: { orderBy: { position: "asc" }, select: { id: true, label: true, required: true, maxLength: true } },
        },
      },
    },
  },
} as const satisfies Prisma.CartLineSelect;
export type LineRow = Prisma.CartLineGetPayload<{ select: typeof LINE_SELECT }>;

const optionsOf = (row: LineRow) =>
  [...row.variant.values].sort((a, b) => a.option.position - b.option.position).map((chosen) => ({ name: textOf(chosen.option.name), value: textOf(chosen.value.label) }));

/** The answers in the product's order, with its questions as they read now. An answer whose question is gone is left out. */
const answersOf = (row: LineRow) => {
  const given = (row.answers ?? {}) as Record<string, string>;
  return row.variant.product.buyerFields.flatMap((field) => (given[field.id] ? [{ label: textOf(field.label), answer: given[field.id]! }] : []));
};

/** A line as the cart shows it, priced now. */
export function priceLine(row: LineRow): CartLineDto {
  const now = lineNow({ quantity: row.quantity, variant: row.variant, product: row.variant.product });
  return {
    id: row.id,
    productKey: productKey(row.variant.product.id),
    productSlug: row.variant.product.slug,
    variantId: row.variant.id,
    title: textOf(row.variant.product.title),
    options: optionsOf(row),
    answers: answersOf(row),
    picture: row.variant.pictureFileId ?? row.variant.product.pictures[0]?.fileId ?? null,
    quantity: row.quantity,
    state: now.state,
    counted: now.counted,
    unitPrice: now.unitPrice,
    lineTotal: now.unitPrice === null ? 0 : now.unitPrice * now.counted,
  };
}

const cartNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Cart line not found");
const notOpen = () => new AppException(ErrorCode.store_not_open, HttpStatus.CONFLICT, "The store takes no orders now");

/**
 * A shopper's cart in one store (docs/features/commerce/checkout.md), kept on the server and found
 * by the token in their cookie. The API prices it every time it is read: the store's pages show
 * what it answers and compute nothing. A cart reserves no stock.
 */
@Injectable()
export class Carts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stores: Stores,
    private readonly sites: StoreSites,
    private readonly discounts: Discounts,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Carts.name);
  }

  /** The cart a token opens in this store, or null: a token of another store's cart opens nothing here. */
  async find(scope: StoreScope, token: string | null | undefined, db: Db = this.prisma): Promise<{ id: string; discountCode: string | null } | null> {
    if (!isSecret(token)) return null;
    return db.cart.findFirst({ where: { tokenHash: hashSecret(token), storeId: scope.storeId }, select: { id: true, discountCode: true } });
  }

  /** The cart priced now, with the ways that reach `zone` and the total for the chosen one. No cart is the empty cart. */
  async view(scope: StoreScope, token: string | null | undefined, query: CartQueryDto = {}, given: string | null = null): Promise<CartDto> {
    const cart = await this.find(scope, given ?? token);
    const [store, rows, ways] = await Promise.all([
      this.prisma.store.findUniqueOrThrow({ where: { id: scope.storeId }, select: { currency: true, orderChatPhone: true } }),
      cart ? this.prisma.cartLine.findMany({ where: { cartId: cart.id }, orderBy: { createdAt: "asc" }, select: LINE_SELECT }) : Promise.resolve([]),
      this.prisma.shippingWay.findMany({ where: { storeId: scope.storeId }, orderBy: { position: "asc" }, select: { id: true, kind: true, name: true, price: true, freeOver: true, zones: true, deliveryTime: true, pickupAddress: true } }),
    ]);
    const lines = rows.map(priceLine);
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    const count = lines.reduce((sum, line) => sum + line.counted, 0);
    const pricing = await this.discounts.price(scope.storeId, discountLines(rows), subtotal, cart?.discountCode ?? null);
    const discount = pricing.best?.amount ?? 0;
    // Free shipping over an amount is measured after the discount.
    const { fitting, chosen } = waysFor(ways, query.zone ?? null, subtotal - discount, query.way ?? null);
    const shipping = chosen?.cost ?? 0;
    const blocked: CheckoutBlock | null = lines.length === 0 ? "empty" : count === 0 || !store.currency ? "nothing_available" : chosen === null ? "no_way" : null;
    const pictures = await this.sites.pictureFacts(scope, lines.flatMap((line) => (line.picture ? [line.picture] : [])));
    return {
      token: given,
      currency: store.currency,
      minorUnits: store.currency ? minorUnits(store.currency) : 2,
      lines: lines.map((line) => ({ ...line, picture: line.picture && pictures[line.picture] ? line.picture : null })),
      count,
      subtotal,
      discount: pricing.best ? this.discounts.cartDiscountOf(pricing.best) : null,
      code: pricing.code,
      ways: fitting.map((way) => {
        const shown = toWay(way);
        return { id: shown.id, kind: shown.kind, name: shown.name, cost: way.cost, freeOver: shown.freeOver, deliveryTime: shown.deliveryTime, pickupAddress: shown.pickupAddress };
      }),
      way: chosen?.id ?? null,
      shipping,
      total: subtotal - discount + shipping,
      blocked,
      chatOffered: store.orderChatPhone !== null,
      pictureFacts: pictures,
    };
  }

  /** Adds a variant, made on the first add. The same variant with the same answers adds to its line. Answers the cart, with its token when this made it. */
  async add(scope: StoreScope, token: string | null | undefined, input: AddToCartDto): Promise<CartDto> {
    if (!(await this.stores.isPublic(scope))) throw notOpen();
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: input.variantId, storeId: scope.storeId },
      select: { id: true, price: true, salePrice: true, stock: true, archivedAt: true, product: { select: { publishedAt: true, archivedAt: true, buyerFields: { select: { id: true, required: true, maxLength: true } } } } },
    });
    if (!variant) throw new AppException(ErrorCode.product_unavailable, HttpStatus.CONFLICT, "The variant is not on the store");
    const read = readAnswers(variant.product.buyerFields, input.answers ?? {});
    if ("missing" in read) throw refused(read.missing.map((id) => ({ field: `answers.${id}`, rule: "required" })));
    if ("tooLong" in read) throw refused(read.tooLong.map((id) => ({ field: `answers.${id}`, rule: "too_long" })));

    const now = this.clock.now();
    const made = await this.prisma.$transaction(async (tx) => {
      let cart = await this.find(scope, token, tx);
      let fresh: string | null = null;
      if (!cart) {
        fresh = newSecret();
        cart = await tx.cart.create({ data: { storeId: scope.storeId, tokenHash: hashSecret(fresh), createdAt: now, touchedAt: now }, select: { id: true, discountCode: true } });
      } else await tx.$queryRaw`SELECT id FROM carts WHERE id = ${cart.id}::uuid FOR UPDATE`;
      const lines = await tx.cartLine.findMany({ where: { cartId: cart.id }, select: { id: true, variantId: true, quantity: true, answers: true } });
      const same = lines.find((line) => line.variantId === variant.id && sameAnswers(line.answers as Record<string, string>, read.answers));
      const quantity = (same?.quantity ?? 0) + input.quantity;
      if (quantity > CHECKOUT_BOUNDS.quantity) throw refused([{ field: "quantity", rule: "too_many" }]);
      const room = canAdd(variant, variant.product, quantity);
      if (room === "unavailable") throw new AppException(ErrorCode.product_unavailable, HttpStatus.CONFLICT, "The variant cannot be bought now");
      if (room === "not_enough_stock") throw new AppException(ErrorCode.not_enough_stock, HttpStatus.CONFLICT, "Not that many are left");
      if (same) await tx.cartLine.update({ where: { id: same.id }, data: { quantity } });
      else {
        if (lines.length >= CHECKOUT_BOUNDS.lines) throw refused([{ field: "lines", rule: "too_many" }]);
        await tx.cartLine.create({ data: { cartId: cart.id, variantId: variant.id, quantity, answers: read.answers, createdAt: now } });
      }
      await tx.cart.update({ where: { id: cart.id }, data: { touchedAt: now } });
      return fresh;
    });
    if (made) this.logger.info({ event: CommerceEvent.cartCreated, storeId: scope.storeId }, "Cart made");
    return this.view(scope, token, {}, made);
  }

  /** Puts a code in the cart, checked first: one a running discount has, with uses left. It replaces the one there. */
  async applyCode(scope: StoreScope, token: string | null | undefined, typed: string, query: CartQueryDto = {}): Promise<CartDto> {
    if (!(await this.stores.isPublic(scope))) throw notOpen();
    const cart = await this.find(scope, token);
    if (!cart) throw cartNotFound();
    const code = await this.discounts.checkCode(scope.storeId, typed);
    await this.prisma.cart.update({ where: { id: cart.id }, data: { discountCode: code, touchedAt: this.clock.now() } });
    return this.view(scope, token, query);
  }

  /** Takes the code out of the cart. A cart with none is answered as it is. */
  async removeCode(scope: StoreScope, token: string | null | undefined, query: CartQueryDto = {}): Promise<CartDto> {
    const cart = await this.find(scope, token);
    if (!cart) throw cartNotFound();
    await this.prisma.cart.update({ where: { id: cart.id }, data: { discountCode: null, touchedAt: this.clock.now() } });
    return this.view(scope, token, query);
  }

  /** Sets a line's number; 0 removes it. A smaller number is always taken; a larger one only as far as the stock goes. */
  async change(scope: StoreScope, token: string | null | undefined, lineId: string, quantity: number, query: CartQueryDto = {}): Promise<CartDto> {
    if (!(await this.stores.isPublic(scope))) throw notOpen();
    const cart = await this.find(scope, token);
    if (!cart) throw cartNotFound();
    const line = await this.prisma.cartLine.findFirst({ where: { id: lineId, cartId: cart.id }, select: { id: true, quantity: true, variant: { select: { price: true, salePrice: true, stock: true, archivedAt: true, product: { select: { publishedAt: true, archivedAt: true } } } } } });
    if (!line) throw cartNotFound();
    const now = this.clock.now();
    if (quantity === 0) await this.prisma.cartLine.delete({ where: { id: line.id } });
    else {
      if (quantity > line.quantity) {
        const room = canAdd(line.variant, line.variant.product, quantity);
        if (room === "unavailable") throw new AppException(ErrorCode.product_unavailable, HttpStatus.CONFLICT, "The variant cannot be bought now");
        if (room === "not_enough_stock") throw new AppException(ErrorCode.not_enough_stock, HttpStatus.CONFLICT, "Not that many are left");
      }
      await this.prisma.cartLine.update({ where: { id: line.id }, data: { quantity } });
    }
    await this.prisma.cart.update({ where: { id: cart.id }, data: { touchedAt: now } });
    return this.view(scope, token, query);
  }
}

/** A cart's lines as a discount sees them: what each counts for now. */
export const discountLines = (rows: readonly LineRow[]): DiscountLine[] =>
  rows.flatMap((row) => {
    const line = priceLine(row);
    return line.unitPrice !== null && line.counted > 0 ? [{ productId: row.variant.product.id, unitPrice: line.unitPrice, quantity: line.counted }] : [];
  });
