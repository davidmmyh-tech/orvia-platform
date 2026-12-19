/** Staff admins read the history of retention runs, newest first, a page at a time (data-retention.md). */
import { Controller, Get, HttpStatus, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { ListRetentionRunsQueryDto, Retention, RetentionRunPageDto, toRun } from "@/modules/core/retention/retention.module";

/** Cursor: `<startedAt ISO>|<id>` of the last item, base64url. Opaque to clients. */
const encodeCursor = (at: Date, id: string) => Buffer.from(`${at.toISOString()}|${id}`).toString("base64url");

function decodeCursor(cursor: string): { at: Date; id: string } {
  const [iso, id] = Buffer.from(cursor, "base64url").toString().split("|");
  const at = new Date(iso ?? "");
  if (!id || Number.isNaN(at.getTime())) throw new AppException(ErrorCode.bad_request, HttpStatus.BAD_REQUEST, "Invalid cursor");
  return { at, id };
}

@ApiTags("retention", "admin")
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@Controller("retention/runs")
export class ListRetentionRunsController {
  constructor(private readonly retention: Retention) {}

  @Get()
  @ApiOperation({
    operationId: "retention_listRuns",
    summary: "Retention runs, newest first",
    description: "Admin role only. Live and dry runs of every rule, or of one rule. Counts and times only. Pass nextCursor as cursor for older runs.",
  })
  @ApiDataResponse(RetentionRunPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (bad filter or limit) or `bad_request` (invalid cursor)." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin." })
  async list(@Query() query: ListRetentionRunsQueryDto): Promise<RetentionRunPageDto> {
    const limit = query.limit ?? 50;
    const rows = await this.retention.runs({ ruleId: query.ruleId, after: query.cursor ? decodeCursor(query.cursor) : undefined, limit: limit + 1 });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return { items: page.map(toRun), nextCursor: rows.length > limit && last ? encodeCursor(last.startedAt, last.id) : null };
  }
}
