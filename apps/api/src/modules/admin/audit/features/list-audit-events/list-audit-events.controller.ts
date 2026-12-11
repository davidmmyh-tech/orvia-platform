import { Controller, Get, HttpStatus, Query } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import type { Prisma } from "../../../../../generated/prisma/client";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { StaffOnly } from "../../../auth/auth.module";
import { AuditEventPageDto, ListAuditEventsQueryDto, toAuditEvent } from "../../domain/audit-event.dto";

/** Cursor: `<occurredAt ISO>|<id>` of the last item, base64url. Opaque to clients. */
const encodeCursor = (at: Date, id: string) => Buffer.from(`${at.toISOString()}|${id}`).toString("base64url");

function decodeCursor(cursor: string): { at: Date; id: string } {
  const [iso, id] = Buffer.from(cursor, "base64url").toString().split("|");
  const at = new Date(iso ?? "");
  if (!id || Number.isNaN(at.getTime())) throw new AppException(ErrorCode.bad_request, HttpStatus.BAD_REQUEST, "Invalid cursor");
  return { at, id };
}

@ApiTags("audit", "admin")
@ApiCookieAuth("orvia_staff_session")
@StaffOnly("admin")
@Controller("audit-events")
export class ListAuditEventsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    operationId: "audit_list",
    summary: "Audit events, newest first",
    description: "Admin role only. Who changed what, with optional filters by target and actor. Pass nextCursor as cursor for older events.",
  })
  @ApiDataResponse(AuditEventPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (bad filter or limit) or `bad_request` (invalid cursor)." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin." })
  async list(@Query() query: ListAuditEventsQueryDto): Promise<AuditEventPageDto> {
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
