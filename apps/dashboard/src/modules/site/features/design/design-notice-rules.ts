/**
 * What to tell the owner or an admin about a custom design request as our designers move it
 * (sites/custom-designs.md, Notices): accepted with its price, accepted and started (a free
 * design), ready, or declined. Worked out by comparing the requests with how they stood the last
 * time they were read. Pure.
 */
import type { DesignRequest, DesignRequestStatus } from "../../shared/designs.service";

export type DesignNoticeKind = "price" | "started" | "ready" | "declined";
export interface DesignNotice {
  kind: DesignNoticeKind;
  request: DesignRequest;
}

/** How the requests stood when they were last read, by id. */
export type SeenDesigns = ReadonlyMap<string, DesignRequestStatus>;
export const seenDesigns = (requests: readonly DesignRequest[]): SeenDesigns => new Map(requests.map((request) => [request.id, request.status]));

/** Still with our designers or waiting for the person: it can move with no action here. */
export const isDesignOpen = (request: Pick<DesignRequest, "endedAt">): boolean => request.endedAt === null;

function kindOf(before: DesignRequestStatus, now: DesignRequestStatus): DesignNoticeKind | null {
  if (before === now) return null;
  if (now === "awaiting_payment") return "price";
  // After paying it starts too, and that is the person's own doing.
  if (now === "in_progress") return before === "submitted" || before === "in_review" ? "started" : null;
  if (now === "ready") return "ready";
  if (now === "declined") return "declined";
  // Cancelled and delivered: theirs, or a deadline the page already said.
  return null;
}

/** The notices for the requests as they are `now`. Nothing the first time (`before` null), and nothing for a request not seen before: sending one is the person's own doing. */
export function designNotices(before: SeenDesigns | null, now: readonly DesignRequest[]): DesignNotice[] {
  if (!before) return [];
  return now.flatMap((request) => {
    const was = before.get(request.id);
    const kind = was === undefined ? null : kindOf(was, request.status);
    return kind ? [{ kind, request }] : [];
  });
}
