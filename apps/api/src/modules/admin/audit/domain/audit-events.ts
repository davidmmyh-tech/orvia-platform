import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { PrismaService } from "@/infra/database/prisma.service";
import { type AuditEventPageDto, type ListAuditEventsQueryDto, toAuditEvent } from "./audit-event.dto";

/** Cursor: `<occurredAt ISO>|<id>` of the last item, base64url. Opaque to clients. */
const encodeCursor = (at: Date, id: string) => Buffer.from(`${at.toISOString()}|${id}`).toString("base64url");

function decodeCursor(cursor: string): { at: Date; id: string } {
  const [iso, id] = Buffer.from(cursor, "base64url").toString().split("|");
  const at = new Date(iso ?? "");
  if (!id || Number.isNaN(at.getTime())) throw new AppException(ErrorCode.bad_request, HttpStatus.BAD_REQUEST, "Invalid cursor");
  return { at, id };
}

/** Reading the audit trail (feature-flags-and-audit.md): newest first, a page at a time. Writing is AuditLog's job. */
@Injectable()
export class AuditEvents {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListAuditEventsQueryDto): Promise<AuditEventPageDto> {
    const limit = query.limit ?? 50;
    const after = query.cursor ? decodeCursor(query.cursor) : null;
    const where: Prisma.AuditEventWhereInput = {
      targetType: query.targetType,
      targetId: query.targetId,
      actorId: query.actorId,
      ...(after ? { OR: [{ occurredAt: { lt: after.at } }, { occurredAt: after.at, id: { lt: after.id } }] } : {}),
    };

    const rows = await this.prisma.auditEvent.findMany({ where, orderBy: [{ occurredAt: "desc" }, { id: "desc" }], take: limit + 1 });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return { items: page.map(toAuditEvent), nextCursor: rows.length > limit && last ? encodeCursor(last.occurredAt, last.id) : null };
  }
}
