import type { Prisma } from "@/generated/prisma/client";
import { CANCELLABLE, DELIVER_DAYS, daysAfter, type DesignPage, isStuck, mayAskChanges, PAY_DAYS } from "./design-rules";
import type { DesignReferenceDto, DesignRequestDto } from "./designs.dto";

/** What a request is read with, for the merchant and staff alike. */
export const REQUEST_VIEW = {
  id: true,
  status: true,
  statusSince: true,
  pages: true,
  notes: true,
  price: true,
  paidWith: true,
  declineReason: true,
  templateKey: true,
  changes: true,
  changesAt: true,
  createdAt: true,
  endedAt: true,
  paymentId: true,
  payment: { select: { status: true, checkoutUrl: true } },
  references: { orderBy: [{ round: "asc" }, { position: "asc" }], select: { id: true, round: true, url: true, note: true, pictureRemovedAt: true, picture: { select: { id: true } } } },
} satisfies Prisma.DesignRequestSelect;

export type RequestRow = Prisma.DesignRequestGetPayload<{ select: typeof REQUEST_VIEW }>;

const referenceView = (row: RequestRow["references"][number]): DesignReferenceDto => ({
  id: row.id,
  round: row.round,
  url: row.url,
  note: row.note,
  pictureId: row.picture?.id ?? null,
  pictureRemoved: row.pictureRemovedAt !== null,
});

/** A request as its store and staff see it: dates as text, and what can be done with it now. */
export function requestView(row: RequestRow): DesignRequestDto {
  return {
    id: row.id,
    status: row.status,
    statusSince: row.statusSince.toISOString(),
    pages: row.pages as DesignPage[],
    notes: row.notes,
    price: row.paidWith === "free" ? null : row.price,
    paidWith: row.paidWith,
    declineReason: row.declineReason,
    templateKey: row.templateKey,
    changes: row.changes,
    changesAt: row.changesAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    payBy: row.status === "awaiting_payment" ? daysAfter(row.statusSince, PAY_DAYS).toISOString() : null,
    deliverBy: row.status === "ready" ? daysAfter(row.statusSince, DELIVER_DAYS).toISOString() : null,
    paymentId: row.paymentId,
    checkoutUrl: row.payment?.status === "pending" ? row.payment.checkoutUrl : null,
    canCancel: CANCELLABLE.includes(row.status) && row.payment?.status !== "pending",
    canAskChanges: mayAskChanges(row.status, row.changesAt),
    references: row.references.map(referenceView),
  };
}

export const stuckNow = (row: Pick<RequestRow, "status" | "statusSince">, now: Date): boolean => isStuck(row.status, row.statusSince, now);
