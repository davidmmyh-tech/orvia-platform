import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { PostChannel } from "@/generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Catalogs } from "./catalogs";
import { STORE_COUNTRY, STORE_CURRENCY, STORE_MINOR_UNITS } from "./catalog-rules";
import { refused } from "./errors";
import type { RevenueDto, RevenueLineDto } from "./revenue.dto";
import { groupRevenue, type Line, NO_SUMS, numbersOf, returnOf, type RevenueOrigin, type RevenuePart, type Sums } from "./revenue-rules";
import { ORDER_SOURCES, type SalesQueryDto } from "./sales.dto";
import { periodOf, type Span, storeTimeZone } from "./sales-rules";
import { inAnySpan, isSold, moneyIn } from "./sales-sql";
import { StoreVisits } from "./store-visits";

/** How much of a post's caption the report shows. */
const CAPTION_MAX = 80;

type Row = Record<string, unknown>;
const text = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));

const sumsOf = (row: Row): Sums => ({
  orders: Number(row.orders),
  sold: Number(row.sold),
  received: Number(row.received),
  delivered: Number(row.delivered),
  paid: Number(row.paid),
  refused: Number(row.refused),
  handedOver: Number(row.handed_over),
  visits: 0,
});

/**
 * The revenue report (docs/features/commerce/revenue.md): a store's money per campaign and channel,
 * worked out on each read from the orders and the counts per source. The same orders, periods and
 * sums as the sales page (`sales-sql.ts`), so the two agree.
 */
@Injectable()
export class Revenue {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly visits: StoreVisits,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
  ) {}

  async read(workspaceId: string, query: SalesQueryDto): Promise<RevenueDto> {
    const { id: storeId } = await this.catalogs.storeOf(workspaceId);
    const zone = storeTimeZone(STORE_COUNTRY);
    const period = periodOf(query.period, this.clock.now(), zone, { first: query.first, last: query.last });
    if (!period) throw refused([{ field: "last", rule: "invalid_range" }]);
    const { current, previous } = period;

    const [orders, visited, bySource, before, costs] = await Promise.all([
      this.orderParts(storeId, current),
      this.visitParts(storeId, current),
      this.prisma.$queryRaw<Row[]>`SELECT o.channel::text AS source, ${moneyIn(current)} FROM orders o WHERE ${inAnySpan(storeId, current)} GROUP BY 1`,
      this.prisma.$queryRaw<Row[]>`SELECT ${moneyIn(previous)} FROM orders o WHERE ${inAnySpan(storeId, previous)}`,
      this.prisma.campaignCost.findMany({ where: { campaign: { workspaceId } }, select: { campaignId: true, amount: true, campaign: { select: { title: true } } } }),
    ]);
    const parts = [...orders, ...visited];
    const { campaigns, others } = groupRevenue(parts, costs.map((row) => ({ campaignId: row.campaignId, campaignTitle: row.campaign.title })));
    const [posts, sinceStart] = await Promise.all([this.posts(parts), this.sinceStart(storeId, costs.map((row) => row.campaignId))]);
    const costOf = new Map(costs.map((row) => [row.campaignId, row.amount]));

    const line = ({ origin, channel, sums, posts: own }: Line): RevenueLineDto => ({
      origin,
      channel,
      numbers: numbersOf(sums, origin !== "typed"),
      posts: own.map((each) => {
        const post = each.postId ? posts.get(each.postId) : undefined;
        return { postId: each.postId, caption: post?.caption ?? null, url: post?.url ?? null, numbers: numbersOf(each.sums) };
      }),
    });
    const total = (key: "received" | "delivered" | "paid") => ({ now: bySource.reduce((sum, row) => sum + Number(row[key]), 0), before: Number(before[0]?.[key] ?? 0) });
    return {
      period: { first: current.first, last: current.last, previousFirst: previous.first, previousLast: previous.last, timeZone: zone },
      currency: STORE_CURRENCY,
      minorUnits: STORE_MINOR_UNITS,
      totals: { received: total("received"), delivered: total("delivered"), paid: total("paid") },
      sources: ORDER_SOURCES.map((source) => {
        const row = bySource.find((each) => each.source === source);
        return { source, numbers: numbersOf(row ? sumsOf(row) : NO_SUMS, false) };
      }),
      campaigns: campaigns.map((group) => {
        const cost = group.campaignId ? (costOf.get(group.campaignId) ?? null) : null;
        const receivedSinceStart = cost === null || !group.campaignId ? null : (sinceStart.get(group.campaignId) ?? 0);
        return { campaignId: group.campaignId, title: group.campaignTitle, measured: numbersOf(group.measured), lines: group.lines.map(line), cost, receivedSinceStart, returned: returnOf(receivedSinceStart ?? 0, cost) };
      }),
      others: others.map(line),
    };
  }

  /** What a campaign cost, typed by the owner or an admin; null takes it away. */
  async setCost(workspaceId: string, campaignId: string, amount: number | null, actorId: string): Promise<void> {
    await this.catalogs.storeOf(workspaceId);
    await this.prisma.$transaction(async (tx) => {
      const campaign = await tx.campaign.findFirst({ where: { id: campaignId, workspaceId }, select: { cost: { select: { amount: true } } } });
      if (!campaign) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such campaign");
      const was = campaign.cost?.amount ?? null;
      if (was === amount) return;
      const updatedAt = this.clock.now();
      if (amount === null) await tx.campaignCost.deleteMany({ where: { campaignId } });
      else await tx.campaignCost.upsert({ where: { campaignId }, create: { campaignId, amount, updatedAt }, update: { amount, updatedAt } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.campaignCostSet, target: { type: AuditTarget.campaign, id: campaignId }, before: { cost: was }, after: { cost: amount } }, tx);
    });
  }

  /** The period's orders, summed by what their link or the merchant says. An order from before sources were kept is direct. */
  private async orderParts(storeId: string, span: Span): Promise<RevenuePart[]> {
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT
        CASE WHEN o.channel = 'typed' THEN 'typed' WHEN l.id IS NOT NULL THEN 'link' WHEN o.source_kind = 'search' THEN 'search' ELSE 'direct' END AS origin,
        coalesce(l.campaign_id, o.typed_campaign_id) AS campaign_id,
        coalesce(c.title, l.campaign_title, o.typed_campaign_title) AS campaign_title,
        coalesce(l.channel, o.typed_channel)::text AS channel,
        l.post_id,
        ${moneyIn(span)}
      FROM orders o LEFT JOIN tracked_links l ON l.id = o.link_id LEFT JOIN campaigns c ON c.id = coalesce(l.campaign_id, o.typed_campaign_id)
      WHERE ${inAnySpan(storeId, span)}
      GROUP BY 1, 2, 3, 4, 5`;
    return rows.map((row) => ({ ...sumsOf(row), origin: row.origin as RevenueOrigin, campaignId: text(row.campaign_id), campaignTitle: text(row.campaign_title), channel: text(row.channel) as PostChannel | null, postId: text(row.post_id) }));
  }

  /** The period's visits, by the same. */
  private async visitParts(storeId: string, span: Span): Promise<RevenuePart[]> {
    const counts = [...(await this.visits.bySource(storeId, span))].filter(([, each]) => each.visits > 0);
    const ids = counts.map(([source]) => source).filter((source) => source !== "direct" && source !== "search");
    const rows = await this.prisma.trackedLink.findMany({ where: { id: { in: ids }, storeId }, select: { id: true, channel: true, campaignId: true, campaignTitle: true, postId: true, campaign: { select: { title: true } } } });
    const links = new Map(rows.map((link) => [link.id, link]));
    return counts.map(([source, { visits }]): RevenuePart => {
      const link = links.get(source);
      if (link) return { ...NO_SUMS, visits, origin: "link", campaignId: link.campaignId, campaignTitle: link.campaign?.title ?? link.campaignTitle, channel: link.channel, postId: link.postId };
      return { ...NO_SUMS, visits, origin: source === "search" ? "search" : "direct", campaignId: null, campaignTitle: null, channel: null, postId: null };
    });
  }

  private async posts(parts: readonly RevenuePart[]): Promise<Map<string, { caption: string; url: string | null }>> {
    const ids = [...new Set(parts.flatMap((part) => part.postId ?? []))];
    const posts = await this.prisma.post.findMany({ where: { id: { in: ids } }, select: { id: true, caption: true, publishUrl: true } });
    return new Map(posts.map((post) => [post.id, { caption: post.caption.length > CAPTION_MAX ? `${post.caption.slice(0, CAPTION_MAX).trimEnd()}…` : post.caption, url: post.publishUrl }]));
  }

  /** What each campaign's links brought since it started: its cost is for all of it, not for the period picked. */
  private async sinceStart(storeId: string, campaignIds: string[]): Promise<Map<string, number>> {
    if (campaignIds.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT l.campaign_id, coalesce(sum(o.total) FILTER (WHERE ${isSold}), 0)::bigint AS received
      FROM orders o JOIN tracked_links l ON l.id = o.link_id
      WHERE o.store_id = ${storeId}::uuid AND l.campaign_id = ANY(${campaignIds}::uuid[]) GROUP BY 1`;
    return new Map(rows.map((row) => [String(row.campaign_id), Number(row.received)]));
  }
}
