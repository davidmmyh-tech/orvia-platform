/**
 * The revenue report's rules (docs/features/commerce/revenue.md): what the orders and visits of a
 * period add up to, per campaign and channel. Each order is in exactly one line, so the lines add
 * up to the store's total. Pure: no database, no clock.
 */
import type { PostChannel } from "@/generated/prisma/enums";
import { shareOf } from "./sales-rules";

/** Where a line's orders came from. `typed` is the merchant's word, and is never added to what was measured. */
export const REVENUE_ORIGINS = ["link", "search", "direct", "typed"] as const;
export type RevenueOrigin = (typeof REVENUE_ORIGINS)[number];

/** What is summed. Shares and averages are worked out from it once everything is added. */
export interface Sums {
  /** Every order placed in the period, however it ended. */
  orders: number;
  /** Of those, the ones that did not end badly. */
  sold: number;
  received: number;
  delivered: number;
  paid: number;
  /** Refused at delivery, and handed over (delivered, also when returned later). */
  refused: number;
  handedOver: number;
  visits: number;
}

/** One source's part: what a tracked link stands for, or what the merchant said. */
export interface RevenuePart extends Sums {
  origin: RevenueOrigin;
  campaignId: string | null;
  /** The campaign's name: kept on its links and orders once it is deleted. */
  campaignTitle: string | null;
  channel: PostChannel | null;
  postId: string | null;
}

export const NO_SUMS: Sums = { orders: 0, sold: 0, received: 0, delivered: 0, paid: 0, refused: 0, handedOver: 0, visits: 0 };
export const addSums = (a: Sums, b: Sums): Sums => ({
  orders: a.orders + b.orders,
  sold: a.sold + b.sold,
  received: a.received + b.received,
  delivered: a.delivered + b.delivered,
  paid: a.paid + b.paid,
  refused: a.refused + b.refused,
  handedOver: a.handedOver + b.handedOver,
  visits: a.visits + b.visits,
});

export interface Numbers {
  orders: number;
  received: number;
  delivered: number;
  paid: number;
  averageOrder: number | null;
  /** Null for typed sales: nobody visited. */
  visits: number | null;
  conversion: number | null;
  refused: number;
  refusedShare: number | null;
}

export const numbersOf = (sums: Sums, visited = true): Numbers => ({
  orders: sums.orders,
  received: sums.received,
  delivered: sums.delivered,
  paid: sums.paid,
  averageOrder: sums.sold > 0 ? Math.round(sums.received / sums.sold) : null,
  visits: visited ? sums.visits : null,
  conversion: visited ? shareOf(sums.orders, sums.visits) : null,
  refused: sums.refused,
  refusedShare: shareOf(sums.refused, sums.refused + sums.handedOver),
});

export interface Line {
  origin: RevenueOrigin;
  channel: PostChannel | null;
  sums: Sums;
  /** For links: by post, the part of no known post included. Null `postId`: not known, never guessed. */
  posts: Array<{ postId: string | null; sums: Sums }>;
}

export interface Group {
  campaignId: string | null;
  campaignTitle: string;
  lines: Line[];
  /** What was measured: its links' lines, without typed sales. */
  measured: Sums;
}

const most = (a: Sums, b: Sums): number => b.received - a.received || b.orders - a.orders || b.visits - a.visits;

function linesOf(parts: readonly RevenuePart[]): Line[] {
  const lines = new Map<string, Line>();
  for (const part of parts) {
    const key = `${part.origin}:${part.channel ?? "-"}`;
    const line = lines.get(key) ?? { origin: part.origin, channel: part.channel, sums: NO_SUMS, posts: [] };
    line.sums = addSums(line.sums, part);
    if (part.origin === "link") {
      const post = line.posts.find((each) => each.postId === part.postId);
      if (post) post.sums = addSums(post.sums, part);
      else line.posts.push({ postId: part.postId, sums: addSums(NO_SUMS, part) });
    }
    lines.set(key, line);
  }
  return [...lines.values()].map((line) => ({ ...line, posts: line.posts.sort((a, b) => most(a.sums, b.sums)) })).sort((a, b) => most(a.sums, b.sums));
}

/**
 * The parts as the report shows them: campaigns with their channels, then what belongs to no
 * campaign. A campaign of `costed` is listed also when nothing came of it: that is the news.
 */
export function groupRevenue(parts: readonly RevenuePart[], costed: ReadonlyArray<{ campaignId: string; campaignTitle: string }> = []): { campaigns: Group[]; others: Line[] } {
  const groups = new Map<string, RevenuePart[]>();
  const others: RevenuePart[] = [];
  for (const part of parts) {
    if (part.campaignId === null && part.campaignTitle === null) {
      others.push(part);
      continue;
    }
    // A deleted campaign has only its name left.
    const key = part.campaignId ?? `deleted:${part.campaignTitle}`;
    groups.set(key, [...(groups.get(key) ?? []), part]);
  }
  const campaigns: Group[] = [...groups.values()].map((own) => ({
    campaignId: own[0]!.campaignId,
    campaignTitle: own[0]!.campaignTitle ?? "",
    lines: linesOf(own),
    measured: own.filter((part) => part.origin !== "typed").reduce<Sums>(addSums, NO_SUMS),
  }));
  for (const { campaignId, campaignTitle } of costed) if (!groups.has(campaignId)) campaigns.push({ campaignId, campaignTitle, lines: [], measured: NO_SUMS });
  return { campaigns: campaigns.sort((a, b) => most(a.measured, b.measured)), others: linesOf(others) };
}

/** What came in for each unit spent. Null: no cost was typed, so there is no return to show. */
export const returnOf = (received: number, cost: number | null): number | null => (cost !== null && cost > 0 ? received / cost : null);
