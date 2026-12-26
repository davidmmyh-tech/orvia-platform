import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { StoreOrderNumbers, type StoreScope, StoreSites, Stores } from "@/modules/core/sites/sites.module";
import { CHECKOUT_BOUNDS, readTouch } from "@orvistra/templates";
import { STORE_CURRENCY, STORE_MINOR_UNITS, textOf } from "./catalog-rules";
import type { AddToCartDto, CartDto, CartLineDto, CartQueryDto, CheckoutBlock } from "./checkout.dto";
import { canAdd, lineNow, readAnswers, sameAnswers, waysFor } from "./checkout-rules";
import { CommerceEvent } from "./commerce.events";
import type { DiscountLine } from "./discount-rules";
import { Discounts } from "./discounts";
import { refused } from "./errors";
import { GatewayAccounts } from "./gateway-accounts";
import { hashSecret, isSecret, newSecret } from "./secrets";
import { productKey } from "./store-catalog-rules";
import { toWay } from "./shipping";
import { StoreVisits } from "./store-visits";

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
    private readonly orderNumbers: StoreOrderNumbers,
    private readonly stores: Stores,
    private readonly sites: StoreSites,
    private readonly discounts: Discounts,
    private readonly gateways: GatewayAccounts,
    private readonly visits: StoreVisits,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Carts.name);
  }

  /**
   * The cart a token opens in this store, or a signed-in shopper's, or null: a token of another
   * store's cart opens nothing here.
   */
  async find(scope: StoreScope, key: CartKey, db: Db = this.prisma): Promise<{ id: string; discountCode: string | null } | null> {
    if (typeof key === "object" && key !== null) return db.cart.findFirst({ where: { shopperId: key.shopperId, storeId: scope.storeId }, select: { id: true, discountCode: true } });
    if (!isSecret(key)) return null;
    return db.cart.findFirst({ where: { tokenHash: hashSecret(key), storeId: scope.storeId }, select: { id: true, discountCode: true } });
  }

  /**
   * A guest cart joined to a shopper's account as they sign in (shopper-accounts.md): its lines go
   * into the account's cart, the same variant and answers adding up as far as the stock and the
   * line's bound go, and the guest cart is gone. With no cart of the account's yet, the guest cart
   * becomes it. Its code is kept when the account's cart has none.
   */
  async join(scope: StoreScope, guestToken: string | null | undefined, shopperId: string): Promise<void> {
    const now = this.clock.now();
    const joined = await this.prisma.$transaction(async (tx) => {
      const guest = await this.find(scope, guestToken, tx);
      if (!guest) return false;
      await tx.$queryRaw`SELECT id FROM carts WHERE id = ${guest.id}::uuid FOR UPDATE`;
      const { touch } = await tx.cart.findUniqueOrThrow({ where: { id: guest.id }, select: { touch: true } });
      const own = await this.find(scope, { shopperId }, tx);
      if (!own) {
        await tx.cart.update({ where: { id: guest.id }, data: { shopperId, touchedAt: now } });
        return true;
      }
      await tx.$queryRaw`SELECT id FROM carts WHERE id = ${own.id}::uuid FOR UPDATE`;
      const [moving, staying] = await Promise.all([
        tx.cartLine.findMany({ where: { cartId: guest.id }, orderBy: { createdAt: "asc" }, select: { variantId: true, quantity: true, answers: true, createdAt: true, variant: { select: { stock: true } } } }),
        tx.cartLine.findMany({ where: { cartId: own.id }, select: { id: true, variantId: true, quantity: true, answers: true } }),
      ]);
      let count = staying.length;
      for (const line of moving) {
        const same = staying.find((each) => each.variantId === line.variantId && sameAnswers(each.answers as Record<string, string>, line.answers as Record<string, string>));
        if (same) {
          const quantity = Math.min(same.quantity + line.quantity, Math.max(line.variant.stock ?? 0, same.quantity), CHECKOUT_BOUNDS.quantity);
          await tx.cartLine.update({ where: { id: same.id }, data: { quantity } });
        } else if (count < CHECKOUT_BOUNDS.lines) {
          await tx.cartLine.create({ data: { cartId: own.id, variantId: line.variantId, quantity: line.quantity, answers: line.answers as Record<string, string>, createdAt: line.createdAt } });
          count += 1;
        }
      }
      await tx.cart.update({ where: { id: own.id }, data: { touchedAt: now, ...(own.discountCode === null && guest.discountCode !== null ? { discountCode: guest.discountCode } : {}), ...(touch ? { touch } : {}) } });
      await tx.cart.delete({ where: { id: guest.id } });
      return true;
    });
    if (joined) this.logger.info({ event: CommerceEvent.shopperCartJoined, storeId: scope.storeId }, "A guest cart joined a shopper's account");
  }

  /** The cart priced now, with the ways that reach `zone` and the total for the chosen one. No cart is the empty cart. */
  async view(scope: StoreScope, token: CartKey, query: CartQueryDto = {}, given: string | null = null): Promise<CartDto> {
    const cart = await this.find(scope, given ?? token);
    const [orderNumber, rows, ways, online] = await Promise.all([
      this.orderNumbers.of({ storeId: scope.storeId }),
      cart ? this.prisma.cartLine.findMany({ where: { cartId: cart.id }, orderBy: { createdAt: "asc" }, select: LINE_SELECT }) : Promise.resolve([]),
      this.prisma.shippingWay.findMany({ where: { storeId: scope.storeId }, orderBy: { position: "asc" }, select: { id: true, kind: true, name: true, price: true, freeOver: true, zones: true, deliveryTime: true, pickupAddress: true } }),
      this.gateways.live(scope.storeId),
    ]);
    const lines = rows.map(priceLine);
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    const count = lines.reduce((sum, line) => sum + line.counted, 0);
    const pricing = await this.discounts.price(scope.storeId, discountLines(rows), subtotal, cart?.discountCode ?? null);
    const discount = pricing.best?.amount ?? 0;
    // Free shipping over an amount is measured after the discount.
    const { fitting, chosen } = waysFor(ways, query.zone ?? null, subtotal - discount, query.way ?? null);
    const shipping = chosen?.cost ?? 0;
    const blocked: CheckoutBlock | null = lines.length === 0 ? "empty" : count === 0 ? "nothing_available" : chosen === null ? "no_way" : null;
    const pictures = await this.sites.pictureFacts(scope, lines.flatMap((line) => (line.picture ? [line.picture] : [])));
    return {
      token: given,
      currency: STORE_CURRENCY,
      minorUnits: STORE_MINOR_UNITS,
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
      chatOffered: orderNumber !== null,
      onlinePayment: online ? { simulated: online.simulated } : null,
      pictureFacts: pictures,
    };
  }

  /** Adds a variant, made on the first add. The same variant with the same answers adds to its line. Answers the cart, with its token when this made it. */
  async add(scope: StoreScope, token: CartKey, input: AddToCartDto, touch?: string): Promise<CartDto> {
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
        // A signed-in shopper's cart is found by their account: its token is never handed out.
        const shopperId = typeof token === "object" && token !== null ? token.shopperId : null;
        const secret = newSecret();
        if (!shopperId) fresh = secret;
        cart = await tx.cart.create({ data: { storeId: scope.storeId, tokenHash: hashSecret(secret), shopperId, createdAt: now, touchedAt: now }, select: { id: true, discountCode: true } });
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
      // Where the shopper came from goes with the cart: an app's browser may lose its cookie before the order.
      await tx.cart.update({ where: { id: cart.id }, data: { touchedAt: now, ...(readTouch(touch, now) ? { touch } : {}) } });
      return fresh;
    });
    await this.visits.countCartAdd(scope.storeId, touch);
    if (made) this.logger.info({ event: CommerceEvent.cartCreated, storeId: scope.storeId }, "Cart made");
    return this.view(scope, token, {}, made);
  }

  /** Puts a code in the cart, checked first: one a running discount has, with uses left. It replaces the one there. */
  async applyCode(scope: StoreScope, token: CartKey, typed: string, query: CartQueryDto = {}): Promise<CartDto> {
    if (!(await this.stores.isPublic(scope))) throw notOpen();
    const cart = await this.find(scope, token);
    if (!cart) throw cartNotFound();
    const code = await this.discounts.checkCode(scope.storeId, typed);
    await this.prisma.cart.update({ where: { id: cart.id }, data: { discountCode: code, touchedAt: this.clock.now() } });
    return this.view(scope, token, query);
  }

  /** Takes the code out of the cart. A cart with none is answered as it is. */
  async removeCode(scope: StoreScope, token: CartKey, query: CartQueryDto = {}): Promise<CartDto> {
    const cart = await this.find(scope, token);
    if (!cart) throw cartNotFound();
    await this.prisma.cart.update({ where: { id: cart.id }, data: { discountCode: null, touchedAt: this.clock.now() } });
    return this.view(scope, token, query);
  }

  /** Sets a line's number; 0 removes it. A smaller number is always taken; a larger one only as far as the stock goes. */
  async change(scope: StoreScope, token: CartKey, lineId: string, quantity: number, query: CartQueryDto = {}): Promise<CartDto> {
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

/** What opens a cart: the token in the shopper's cookie, or a signed-in shopper's account. */
export type CartKey = string | null | undefined | { shopperId: string };

/** A cart's lines as a discount sees them: what each counts for now. */
export const discountLines = (rows: readonly LineRow[]): DiscountLine[] =>
  rows.flatMap((row) => {
    const line = priceLine(row);
    return line.unitPrice !== null && line.counted > 0 ? [{ productId: row.variant.product.id, unitPrice: line.unitPrice, quantity: line.counted }] : [];
  });
