import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { reportNotFound } from "./errors";
import { decodeCursor, encodeCursor } from "./list-cursor";
import type { CreateStoreReportDto, ListStoreReportsQuery, StoreReportDto, StoreReportsPageDto } from "./moderation.dto";
import { SitesEvent } from "./sites.events";
import { inStore, type StoreScope } from "./store-scope";

const PAGE = 25;

const LISTED = { id: true, storeId: true, reason: true, note: true, contactEmail: true, createdAt: true, closedAt: true, store: { select: { slug: true, suspendedAt: true } } } satisfies Prisma.StoreReportSelect;

/**
 * Visitors' reports about a store (docs/features/sites/abuse-controls.md): written from the
 * store's own pages, read and closed by staff. The store never sees them. What a visitor wrote
 * is content: logs keep ids and the reason only.
 */
@Injectable()
export class StoreReports {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StoreReports.name);
  }

  /** A visitor reports the store their request is for. */
  async create(scope: StoreScope, input: CreateStoreReportDto): Promise<void> {
    const report = await this.prisma.storeReport.create({
      data: { ...inStore(scope), reason: input.reason, note: input.note?.trim() ?? "", contactEmail: input.contactEmail?.trim().toLowerCase() || null, createdAt: this.clock.now() },
      select: { id: true },
    });
    this.logger.info({ event: SitesEvent.reported, storeId: scope.storeId, reportId: report.id, reason: input.reason }, "Store reported");
  }

  /** Open reports the oldest first (what waited longest), closed ones the last closed first. */
  async list({ status = "open", cursor }: ListStoreReportsQuery): Promise<StoreReportsPageDto> {
    const after = decodeCursor(cursor);
    const open = status === "open";
    const where: Prisma.StoreReportWhereInput = open
      ? { closedAt: null, ...(after ? { OR: [{ createdAt: { gt: after.at } }, { createdAt: after.at, id: { gt: after.id } }] } : {}) }
      : { closedAt: { not: null }, ...(after ? { OR: [{ closedAt: { lt: after.at } }, { closedAt: after.at, id: { lt: after.id } }] } : {}) };
    const rows = await this.prisma.storeReport.findMany({ where, orderBy: open ? [{ createdAt: "asc" }, { id: "asc" }] : [{ closedAt: "desc" }, { id: "desc" }], take: PAGE + 1, select: LISTED });
    const page = rows.slice(0, PAGE);
    const last = page.at(-1);
    return { items: page.map(view), nextCursor: rows.length > PAGE && last ? encodeCursor(open ? last.createdAt : last.closedAt!, last.id) : null };
  }

  /** Staff are done with a report. Closing a closed one changes nothing. */
  async close(reportId: string, staffId: string): Promise<StoreReportDto> {
    const now = this.clock.now();
    const closed = await this.prisma.$transaction(async (tx) => {
      const report = await tx.storeReport.findUnique({ where: { id: reportId }, select: { storeId: true, closedAt: true } });
      if (!report) throw reportNotFound();
      if (report.closedAt) return null;
      await tx.storeReport.update({ where: { id: reportId }, data: { closedAt: now, closedById: staffId } });
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.storeReportClosed, target: { type: AuditTarget.storeReport, id: reportId }, before: { closed: false }, after: { closed: true, storeId: report.storeId } }, tx);
      return report.storeId;
    });
    if (closed) this.logger.info({ event: SitesEvent.reportClosed, reportId, storeId: closed, staffId }, "Store report closed");
    return view(await this.prisma.storeReport.findUniqueOrThrow({ where: { id: reportId }, select: LISTED }));
  }
}

const view = (row: Prisma.StoreReportGetPayload<{ select: typeof LISTED }>): StoreReportDto => ({
  id: row.id,
  storeId: row.storeId,
  storeSlug: row.store.slug,
  storeSuspended: row.store.suspendedAt !== null,
  reason: row.reason,
  note: row.note,
  contactEmail: row.contactEmail,
  createdAt: row.createdAt.toISOString(),
  closedAt: row.closedAt?.toISOString() ?? null,
});
