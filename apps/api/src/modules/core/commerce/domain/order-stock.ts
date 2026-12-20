import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Moving stock for an order (docs/features/commerce/orders.md), inside the order's transaction.
 * `deltas` is per variant: positive takes from stock, negative gives back. The variants are locked
 * in one order (by id), so two approvals of the last item wait for each other and the second finds
 * none left: it is refused with `not_enough_stock`, naming each variant short, and nothing moves.
 * Every change is a movement row. Returns whether a variant went out of stock or came back, which
 * is when the store's pages have to follow.
 */
export async function moveStock(tx: Prisma.TransactionClient, storeId: string, deltas: ReadonlyMap<string, number>, at: Date, actorId: string | null): Promise<{ crossed: boolean }> {
  const ids = [...deltas.keys()].sort();
  if (ids.length === 0) return { crossed: false };
  const rows = await tx.$queryRaw<{ id: string; stock: number | null }[]>`SELECT id, stock FROM product_variants WHERE id = ANY(${ids}::uuid[]) AND store_id = ${storeId}::uuid ORDER BY id FOR UPDATE`;
  const stockOf = new Map(rows.map((row) => [row.id, row.stock]));
  const short = ids.filter((id) => {
    const take = deltas.get(id)!;
    const stock = stockOf.get(id);
    // A variant gone from the store, or never counted, has nothing to give.
    return take > 0 && (stock === undefined || stock === null || stock < take);
  });
  if (short.length > 0) {
    throw new AppException(ErrorCode.not_enough_stock, HttpStatus.CONFLICT, "Not enough stock for the order", short.map((id) => ({ field: `variants.${id}`, rule: "not_enough_stock" })));
  }
  let crossed = false;
  for (const id of ids) {
    const delta = -deltas.get(id)!;
    const before = stockOf.get(id);
    // A variant deleted since the order keeps nothing to give back to.
    if (before === undefined) continue;
    const balance = (before ?? 0) + delta;
    if ((before ?? 0) > 0 !== balance > 0) crossed = true;
    await tx.productVariant.update({ where: { id }, data: { stock: balance } });
    await tx.stockMovement.create({ data: { storeId, variantId: id, reason: delta < 0 ? "order_reserved" : "order_released", delta, balance, createdAt: at, createdById: actorId } });
  }
  return { crossed };
}

/** The pieces of each variant in an order's lines. */
export const piecesByVariant = (lines: readonly { variantId: string; quantity: number }[]): Map<string, number> => {
  const pieces = new Map<string, number>();
  for (const line of lines) pieces.set(line.variantId, (pieces.get(line.variantId) ?? 0) + line.quantity);
  return pieces;
};

/** The same pieces, the other way: giving back what was taken. */
export const negate = (pieces: ReadonlyMap<string, number>): Map<string, number> => new Map([...pieces].map(([id, n]) => [id, -n]));
